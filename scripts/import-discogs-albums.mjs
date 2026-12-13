import fs from "node:fs";
import path from "node:path";

const ARTIST_ID = 3460770;
const USER_AGENT = "NanahiraLyricsArchive/1.0";
const COVERS_DIR = path.resolve("public", "album-covers");
const SCRATCH_SQL =
  process.env.OUT_SQL ||
  path.resolve("tmp-upsert-albums.sql");

function readDiscogsToken() {
  const envPath = path.resolve(".env.local");
  if (!fs.existsSync(envPath)) {
    throw new Error(".env.local not found");
  }
  const line = fs
    .readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .find((entry) => entry.startsWith("DISCOGS_TOKEN="));
  if (!line) {
    throw new Error("DISCOGS_TOKEN not found in .env.local");
  }
  return line
    .slice("DISCOGS_TOKEN=".length)
    .trim()
    .replace(/^['"]|['"]$/g, "");
}

function toSlug(value) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function sqlLiteral(val) {
  if (val === null || val === undefined) {
    return "null";
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry(url, token) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Authorization: `Discogs token=${token}`,
      },
    });

    if (res.status === 429) {
      const waitMs = 62000;
      console.warn(`Rate-limited (429) on ${url}, waiting 62s...`);
      await sleep(waitMs);
      continue;
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${url}`);
    }

    const remaining = Number(
      res.headers.get("x-discogs-ratelimit-remaining") || "60"
    );
    const data = await res.json();
    return { data, remaining };
  }
  throw new Error(`Exceeded retries for ${url}`);
}

async function downloadCover(imageUrl, destPath) {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 1000) {
    return true;
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(imageUrl, {
      headers: { "User-Agent": USER_AGENT },
    });
    if (res.status === 429) {
      await sleep(5000);
      continue;
    }
    if (!res.ok) {
      return false;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 500) {
      return false;
    }
    fs.writeFileSync(destPath, buf);
    return true;
  }
  return false;
}

async function main() {
  const token = readDiscogsToken();
  fs.mkdirSync(COVERS_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(SCRATCH_SQL), { recursive: true });

  const mainReleases = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const url = `https://api.discogs.com/artists/${ARTIST_ID}/releases?per_page=100&sort=year&sort_order=desc&page=${page}`;
    const { data } = await fetchJsonWithRetry(url, token);
    totalPages = data.pagination?.pages ?? 1;
    for (const r of data.releases ?? []) {
      if (r.role === "Main") {
        mainReleases.push(r);
      }
    }
    page++;
  }

  console.log(`Found ${mainReleases.length} Main releases for artist ${ARTIST_ID}.`);

  const usedSlugs = new Set();
  const rows = [];
  let downloadedCount = 0;

  for (let idx = 0; idx < mainReleases.length; idx++) {
    const rel = mainReleases[idx];
    const { data: detail, remaining } = await fetchJsonWithRetry(
      rel.resource_url,
      token
    );

    const images = Array.isArray(detail.images) ? detail.images : [];
    const primary = images.find((img) => img.type === "primary") ?? images[0];
    const imageUrl =
      primary?.uri ||
      primary?.resource_url ||
      (rel.thumb && !rel.thumb.includes("spacer.gif") ? rel.thumb : null);

    let coverUrl = null;
    if (imageUrl) {
      const fileName = `discogs-${rel.id}.jpg`;
      const destPath = path.join(COVERS_DIR, fileName);
      const ok = await downloadCover(imageUrl, destPath);
      if (ok) {
        coverUrl = `/album-covers/${fileName}`;
        downloadedCount++;
      }
    }

    const baseSlug = toSlug(rel.title || "") || `album-${rel.id}`;
    let slug = baseSlug;
    if (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${rel.id}`;
    }
    usedSlugs.add(slug);

    const rawYear = Number(detail.year || rel.year);
    const releaseYear =
      Number.isInteger(rawYear) && rawYear >= 1990 && rawYear <= 2100
        ? rawYear
        : null;

    const labels = Array.isArray(detail.labels)
      ? Array.from(
          new Set(detail.labels.map((l) => l.name).filter(Boolean))
        ).join(", ")
      : rel.label || null;

    const discogsUrl =
      detail.uri ||
      `https://www.discogs.com/${rel.type === "master" ? "master" : "release"}/${rel.id}`;

    rows.push({
      discogs_id: rel.id,
      discogs_type: rel.type === "master" ? "master" : "release",
      slug,
      title: detail.title || rel.title,
      artist: rel.artist || "ななひら",
      label: labels || rel.label || null,
      format: rel.format || null,
      release_year: releaseYear,
      cover_url: coverUrl,
      discogs_url: discogsUrl,
    });

    if ((idx + 1) % 10 === 0 || idx === mainReleases.length - 1) {
      console.log(
        `Processed ${idx + 1}/${mainReleases.length} (rate remaining: ${remaining})`
      );
    }

    // Respect Discogs 60 req/min limit smoothly
    await sleep(remaining <= 3 ? 62000 : 1050);
  }

  const valuesSql = rows
    .map(
      (r) =>
        `(${r.discogs_id}, ${sqlLiteral(r.discogs_type)}, ${sqlLiteral(r.slug)}, ${sqlLiteral(r.title)}, ${sqlLiteral(r.artist)}, ${sqlLiteral(r.label)}, ${sqlLiteral(r.format)}, ${r.release_year === null ? "null" : r.release_year}, ${sqlLiteral(r.cover_url)}, ${sqlLiteral(r.discogs_url)})`
    )
    .join(",\n  ");

  const fullSql = `insert into public.albums (
  discogs_id,
  discogs_type,
  slug,
  title,
  artist,
  label,
  format,
  release_year,
  cover_url,
  discogs_url
)
values
  ${valuesSql}
on conflict (discogs_id) do update set
  discogs_type = excluded.discogs_type,
  slug = excluded.slug,
  title = excluded.title,
  artist = excluded.artist,
  label = excluded.label,
  format = excluded.format,
  release_year = excluded.release_year,
  cover_url = excluded.cover_url,
  discogs_url = excluded.discogs_url;
`;

  fs.writeFileSync(SCRATCH_SQL, fullSql, "utf8");

  let totalBytes = 0;
  for (const file of fs.readdirSync(COVERS_DIR)) {
    totalBytes += fs.statSync(path.join(COVERS_DIR, file)).size;
  }

  console.log(
    JSON.stringify({
      totalReleases: rows.length,
      coversDownloaded: downloadedCount,
      coversTotalMB: (totalBytes / (1024 * 1024)).toFixed(2),
      sqlPath: SCRATCH_SQL,
    })
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

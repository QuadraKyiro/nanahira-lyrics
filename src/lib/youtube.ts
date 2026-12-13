const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

/**
 * Extracts a validated 11-character YouTube video ID from common YouTube URL formats.
 */
export function getYouTubeVideoId(
  url: string | null | undefined
): string | null {
  if (!url) {
    return null;
  }

  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  let videoId: string | null = null;

  if (host === "youtu.be") {
    videoId = parsed.pathname.split("/").filter(Boolean)[0] ?? null;
  } else if (
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "music.youtube.com" ||
    host === "youtube-nocookie.com"
  ) {
    if (parsed.pathname === "/watch") {
      videoId = parsed.searchParams.get("v");
    } else {
      const segments = parsed.pathname.split("/").filter(Boolean);
      if (
        segments.length >= 2 &&
        (segments[0] === "embed" ||
          segments[0] === "shorts" ||
          segments[0] === "live")
      ) {
        videoId = segments[1];
      }
    }
  }

  if (!videoId || !YOUTUBE_ID_REGEX.test(videoId)) {
    return null;
  }

  return videoId;
}

/**
 * Returns a privacy-enhanced YouTube embed URL, or null if invalid.
 */
export function getYouTubeEmbedUrl(
  url: string | null | undefined
): string | null {
  const videoId = getYouTubeVideoId(url);
  return videoId ? `https://www.youtube-nocookie.com/embed/${videoId}` : null;
}

/**
 * Returns a YouTube thumbnail URL for a linked video, or null if invalid.
 */
export function getYouTubeThumbnailUrl(
  url: string | null | undefined
): string | null {
  const videoId = getYouTubeVideoId(url);
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
}

/**
 * Resolves the song banner URL: uses a valid custom http(s) bannerUrl if provided,
 * otherwise defaults to the linked YouTube video's thumbnail.
 */
export function getSongBannerUrl(
  bannerUrl: string | null | undefined,
  youtubeUrl: string | null | undefined
): string | null {
  if (bannerUrl) {
    const trimmed = bannerUrl.trim();
    if (trimmed) {
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
          return parsed.toString();
        }
      } catch {
        // Invalid custom banner URL -> fall back to YouTube thumbnail
      }
    }
  }

  return getYouTubeThumbnailUrl(youtubeUrl);
}

/**
 * Formats seconds into m:ss (e.g., 75.2 -> "1:15").
 */
export function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "0:00";
  }
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

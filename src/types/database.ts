export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export const SONG_VERSION_PRESETS = [
  "Full",
  "Game",
  "Long",
  "Short",
  "Acoustic",
  "Remix",
] as const;

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      albums: {
        Row: {
          artist: string | null;
          cover_url: string | null;
          created_at: string;
          discogs_id: number;
          discogs_type: string;
          discogs_url: string | null;
          format: string | null;
          id: string;
          label: string | null;
          release_year: number | null;
          slug: string;
          title: string;
        };
        Insert: {
          artist?: string | null;
          cover_url?: string | null;
          created_at?: string;
          discogs_id: number;
          discogs_type?: string;
          discogs_url?: string | null;
          format?: string | null;
          id?: string;
          label?: string | null;
          release_year?: number | null;
          slug: string;
          title: string;
        };
        Update: {
          artist?: string | null;
          cover_url?: string | null;
          created_at?: string;
          discogs_id?: number;
          discogs_type?: string;
          discogs_url?: string | null;
          format?: string | null;
          id?: string;
          label?: string | null;
          release_year?: number | null;
          slug?: string;
          title?: string;
        };
        Relationships: [];
      };
      songs: {
        Row: {
          album_id: string | null;
          banner_url: string | null;
          circle: string | null;
          created_at: string;
          id: string;
          producer: string | null;
          release_year: number | null;
          slug: string;
          status: string;
          title_en: string | null;
          title_jp: string;
          title_romaji: string | null;
          youtube_url: string | null;
        };
        Insert: {
          album_id?: string | null;
          banner_url?: string | null;
          circle?: string | null;
          created_at?: string;
          id?: string;
          producer?: string | null;
          release_year?: number | null;
          slug: string;
          status?: string;
          title_en?: string | null;
          title_jp: string;
          title_romaji?: string | null;
          youtube_url?: string | null;
        };
        Update: {
          album_id?: string | null;
          banner_url?: string | null;
          circle?: string | null;
          created_at?: string;
          id?: string;
          producer?: string | null;
          release_year?: number | null;
          slug?: string;
          status?: string;
          title_en?: string | null;
          title_jp?: string;
          title_romaji?: string | null;
          youtube_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "songs_album_id_fkey";
            columns: ["album_id"];
            isOneToOne: false;
            referencedRelation: "albums";
            referencedColumns: ["id"];
          },
        ];
      };
      translations: {
        Row: {
          created_at: string;
          id: string;
          lines: NonNullable<Json>;
          song_id: string;
          song_version: string;
          status: string;
          translator_name: string | null;
          version_label: string;
          youtube_url: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          lines?: NonNullable<Json>;
          song_id: string;
          song_version?: string;
          status?: string;
          translator_name?: string | null;
          version_label?: string;
          youtube_url?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          lines?: NonNullable<Json>;
          song_id?: string;
          song_version?: string;
          status?: string;
          translator_name?: string | null;
          version_label?: string;
          youtube_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "translations_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export type AlbumRow = Database["public"]["Tables"]["albums"]["Row"];
export type SongRow = Database["public"]["Tables"]["songs"]["Row"];
export type TranslationRow = Database["public"]["Tables"]["translations"]["Row"];

export interface LyricLine {
  line: number;
  jp: string;
  romaji: string;
  en: string;
  note?: string;
  time?: number;
}

/**
 * Splits a multi-line footnote string into individual non-empty footnote entries.
 */
export function parseFootnotes(note: string | undefined): string[] {
  if (!note) {
    return [];
  }
  return note
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/**
 * Safely parses a `translations.lines` JSONB value into an ordered array of LyricLine objects.
 */
export function parseLyricLines(raw: Json): LyricLine[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw
    .map((item, idx): LyricLine | null => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return null;
      }
      const record = item as Record<string, Json | undefined>;
      const lineNum =
        typeof record.line === "number" && Number.isFinite(record.line)
          ? record.line
          : idx + 1;
      const jp = typeof record.jp === "string" ? record.jp : "";
      const romaji = typeof record.romaji === "string" ? record.romaji : "";
      const en = typeof record.en === "string" ? record.en : "";
      const note =
        typeof record.note === "string" && record.note.trim().length > 0
          ? record.note
          : undefined;
      const time =
        typeof record.time === "number" &&
        Number.isFinite(record.time) &&
        record.time >= 0
          ? record.time
          : undefined;

      return { line: lineNum, jp, romaji, en, note, time };
    })
    .filter((entry): entry is LyricLine => entry !== null)
    .sort((a, b) => a.line - b.line);
}

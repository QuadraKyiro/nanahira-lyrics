import type { Metadata } from "next";
import Link from "next/link";
import {
  JetBrains_Mono,
  M_PLUS_Rounded_1c,
  Zen_Maru_Gothic,
} from "next/font/google";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

const zenMaru = Zen_Maru_Gothic({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-zen-maru",
  display: "swap",
});

const mPlusRounded = M_PLUS_Rounded_1c({
  subsets: ["latin"],
  weight: ["400", "500", "700", "800"],
  variable: "--font-m-plus-rounded",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Nanahira Lyrics Archive · ななひら歌詞アーカイブ",
    template: "%s | Nanahira Lyrics Archive",
  },
  description:
    "Confetto-mint inspired Japanese, Romaji, and English lyrics archive for Nanahira songs, with translator footnotes and YouTube lyric sync.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${zenMaru.variable} ${mPlusRounded.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-mint-grid flex min-h-screen flex-col text-[#1e292b]">
        <div className="bg-mint-stripe h-1.5 w-full" aria-hidden="true" />
        <Navbar />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
          {children}
        </main>
        <footer className="border-t border-[#bfeede] bg-white/85 backdrop-blur-xs">
          <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-3 px-4 py-6 text-xs text-[#4b635e] sm:flex-row sm:items-center sm:px-6">
            <p className="flex flex-wrap items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#aaf2dc] ring-1 ring-[#1e292b]/20" />
              <span className="font-jp font-bold text-[#1e292b]">
                ななひら歌詞アーカイブ
              </span>
              <span>· Fan-curated JP / Romaji / EN Liner Notes</span>
            </p>
            <div className="flex items-center gap-4 font-semibold">
              <Link href="/" className="hover:text-[#0d7a61]">
                Directory
              </Link>
              <Link href="/credits" className="hover:text-[#0d7a61]">
                Credits
              </Link>
              <Link href="/submit" className="hover:text-[#0d7a61]">
                Submit Lyrics
              </Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}

import Link from "next/link";
import { ArrowLeft, PlusCircle } from "lucide-react";

export default function SongNotFound() {
  return (
    <div className="mint-card mx-auto max-w-lg rounded-2xl p-8 text-center">
      <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#0d7a61]">
        404 · Not Found
      </p>
      <h1 className="mt-2 text-2xl font-bold text-[#1e292b]">Song not found</h1>
      <p className="mt-2 text-sm text-[#4b635e]">
        This track doesn&apos;t exist in the approved archive yet, or its
        submission is still awaiting review.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#9adcc7] bg-white px-4 py-2 text-sm font-bold text-[#0f3d33] hover:bg-[#daf9ef]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Directory</span>
        </Link>
        <Link
          href="/submit"
          className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1e292b] bg-[#aaf2dc] px-4 py-2 text-sm font-bold text-[#0f3d33] shadow-[3px_3px_0px_#1e292b] hover:bg-[#95ead0]"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Submit this Song</span>
        </Link>
      </div>
    </div>
  );
}

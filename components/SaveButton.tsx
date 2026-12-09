"use client";

import { Bookmark, BookmarkCheck } from "lucide-react";
import { useSyncExternalStore } from "react";
import { savedSpots, toggleSaved } from "@/lib/device";

function subscribe(cb: () => void) {
  window.addEventListener("sc:saved", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("sc:saved", cb);
    window.removeEventListener("storage", cb);
  };
}

/** Saved spots as a stable string so useSyncExternalStore doesn't loop. */
export function useSavedSpots(): string[] {
  const raw = useSyncExternalStore(subscribe, () => savedSpots().join(","), () => "");
  return raw ? raw.split(",") : [];
}

export function SaveButton({ slug, name }: { slug: string; name: string }) {
  const saved = useSavedSpots().includes(slug);
  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() => toggleSaved(slug)}
      className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm text-mist-200 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sun"
    >
      {saved ? <BookmarkCheck size={16} className="text-sun" aria-hidden /> : <Bookmark size={16} aria-hidden />}
      <span>{saved ? "Saved" : "Save"}</span>
      <span className="sr-only">{name}</span>
    </button>
  );
}

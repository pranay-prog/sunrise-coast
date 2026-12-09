"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";

export function ShareButton({ slug, name, score, label, time, className = "" }: { slug: string; name: string; score: number; label: string; time: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${location.origin}/spot/${slug}`;
    const text = `${name} · ${score} (${label}) · sunrise ${time}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `Sunrise at ${name}`, text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* user cancelled */
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      className={`inline-flex items-center gap-2 rounded-full bg-black/25 px-3 py-2 max-[400px]:px-2.5 text-sm text-snow/90 backdrop-blur-md transition hover:bg-black/40 focus-visible:outline-2 focus-visible:outline-sun ${className}`}
    >
      {copied ? <Check size={16} aria-hidden /> : <Share2 size={16} aria-hidden />}
      <span className="max-[400px]:sr-only">{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}

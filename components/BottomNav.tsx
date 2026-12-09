"use client";

import { Bell, Map, Navigation, Sunrise, Target } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemePicker } from "./ThemePicker";

const ITEMS = [
  { href: "/", label: "Sunrise", icon: Sunrise },
  { href: "/map", label: "Map", icon: Map },
  { href: "/near", label: "Near me", icon: Navigation },
  { href: "/alerts", label: "Alerts", icon: Bell },
  { href: "/accuracy", label: "Accuracy", icon: Target },
] as const;

export function BottomNav() {
  const path = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex items-end justify-center gap-2 px-3 pb-[max(env(safe-area-inset-bottom),12px)] pointer-events-none"
    >
      <ul className="pointer-events-auto flex gap-1 rounded-full border border-white/10 bg-ink-900/80 p-1.5 shadow-[0_10px_40px_-10px_#0008] backdrop-blur-xl">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-2.5 text-sm max-[389px]:px-2.5 transition-colors sm:px-4 ${
                  active ? "bg-white/10 text-mist-100" : "text-mist-400 hover:text-mist-200"
                }`}
              >
                <Icon size={18} strokeWidth={active ? 2.2 : 1.8} aria-hidden />
                <span className={active ? "max-[389px]:sr-only" : "sr-only sm:not-sr-only"}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <ThemePicker />
    </nav>
  );
}

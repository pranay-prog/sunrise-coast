"use client";

import { Check, Palette } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DEFAULT_THEME, THEME_KEY, THEMES, themeById, type ThemeId } from "@/lib/themes";

const EVENT = "sc:theme";

function read(): ThemeId {
  return themeById(document.documentElement.dataset.theme ?? DEFAULT_THEME).id;
}

export function setTheme(id: ThemeId) {
  const t = themeById(id);
  const root = document.documentElement;
  root.dataset.theme = t.id;
  root.style.colorScheme = t.dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t.themeColor);
  try {
    localStorage.setItem(THEME_KEY, t.id);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

export function useTheme(): ThemeId {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener(EVENT, cb);
      return () => window.removeEventListener(EVENT, cb);
    },
    read,
    () => DEFAULT_THEME,
  );
}

export function ThemePicker() {
  const current = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="pointer-events-auto relative">
      <button
        type="button"
        aria-label="Theme"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
        className={`grid size-[52px] shrink-0 place-items-center rounded-full border border-white/10 bg-ink-900/80 shadow-[0_10px_40px_-10px_#0008] backdrop-blur-xl transition ${open ? "text-mist-100" : "text-mist-400 hover:text-mist-200"}`}
      >
        <Palette size={19} aria-hidden />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Choose a theme"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className="absolute bottom-[calc(100%+10px)] right-0 w-[min(19rem,calc(100vw-2rem))] origin-bottom-right rounded-3xl border border-white/10 bg-ink-900/95 p-2 shadow-[0_20px_60px_-15px_#000a] backdrop-blur-xl"
          >
            <p className="px-3 pb-1 pt-2 text-xs uppercase tracking-wider text-mist-400">Theme</p>
            <ul className="flex flex-col gap-1">
              {THEMES.map((t) => {
                const on = t.id === current;
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setTheme(t.id)}
                      className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left transition ${on ? "bg-white/10" : "hover:bg-white/5"}`}
                    >
                      <span aria-hidden className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10" style={{ background: t.swatch[0] }}>
                        <span className="absolute inset-x-1.5 bottom-1.5 top-4 rounded-md" style={{ background: t.swatch[1] }} />
                        <span className="absolute left-2.5 top-1.5 size-2 rounded-full" style={{ background: t.swatch[2], boxShadow: `0 0 8px ${t.swatch[2]}` }} />
                        <span className="absolute bottom-3 left-3 h-1 w-5 rounded-full" style={{ background: t.swatch[3], opacity: 0.8 }} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-mist-100">{t.name}</span>
                        <span className="block truncate text-xs text-mist-400">{t.blurb}</span>
                      </span>
                      {on && <Check size={16} className="shrink-0 text-ember" aria-hidden />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

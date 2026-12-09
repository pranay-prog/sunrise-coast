/**
 * Recolours a free CARTO basemap to match the active theme.
 *
 * Every colour in the style is mapped through a "duotone": its lightness picks
 * a point between the theme's land colour and its label colour, so roads,
 * borders and labels keep their relative contrast but take on the theme's hue.
 * Water and country borders get explicit theme colours.
 */
import type { StyleSpecification } from "maplibre-gl";
import type { MapTint } from "./themes";

const BASE_URL = {
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  light: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
} as const;

type RGBA = [number, number, number, number];

export function parseColor(input: string): RGBA | null {
  const s = input.trim().toLowerCase();
  if (s === "transparent") return [0, 0, 0, 0];
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
    if (h.length !== 6 && h.length !== 8) return null;
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(s);
  if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]];
  m = /^hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(s);
  if (m) {
    const [h, sat, l] = [+m[1] / 360, +m[2] / 100, +m[3] / 100];
    const q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat;
    const p = 2 * l - q;
    const f = (t: number) => {
      t = (t + 1) % 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255, m[4] == null ? 1 : +m[4]];
  }
  return null;
}

const lum = ([r, g, b]: RGBA) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const mix = (a: RGBA, b: RGBA, t: number): RGBA => [0, 1, 2, 3].map((i) => a[i] + (b[i] - a[i]) * t) as RGBA;
const css = ([r, g, b, a]: RGBA) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${+a.toFixed(3)})`;

/** Deep-map every colour string inside a paint value (plain, stops or expression). */
function mapColors(value: unknown, fn: (c: RGBA) => RGBA): unknown {
  if (typeof value === "string") {
    const c = parseColor(value);
    return c ? css(fn(c)) : value;
  }
  if (Array.isArray(value)) return value.map((v) => mapColors(v, fn));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapColors(v, fn)]));
  return value;
}

export function tintStyle(style: StyleSpecification, tint: MapTint): StyleSpecification {
  const land = parseColor(tint.land)!;
  const ink = parseColor(tint.ink)!;
  const water = parseColor(tint.water)!;
  const boundary = parseColor(tint.boundary)!;
  // Lightness range of the source style: land ≈ lo, labels ≈ hi.
  const [lo, hi] = tint.base === "dark" ? [0.06, 0.8] : [0.97, 0.35];
  const duotone = (c: RGBA): RGBA => {
    const t = Math.min(1, Math.max(0, (lum(c) - lo) / (hi - lo)));
    const out = mix(land, ink, t);
    out[3] = c[3];
    return out;
  };
  const withAlpha = (base: RGBA) => (c: RGBA): RGBA => [base[0], base[1], base[2], c[3]];

  const layers = style.layers.map((layer) => {
    if (!("paint" in layer) || !layer.paint) return layer;
    const id = layer.id;
    let fn = duotone;
    if (/^water($|_shadow|way$)/.test(id)) fn = withAlpha(water);
    else if (/^boundary_country/.test(id)) fn = withAlpha(boundary);
    else if (/^watername/.test(id)) fn = (c) => (c[3] < 1 && lum(c) < 0.2 ? c : [...mix(water, ink, 0.55).slice(0, 3), c[3]] as RGBA);
    const paint = Object.fromEntries(
      Object.entries(layer.paint).map(([k, v]) => {
        if (!k.endsWith("color")) return [k, v];
        // Label halos should melt into the land, not glow.
        if (k === "text-halo-color") return [k, mapColors(v, withAlpha(land))];
        return [k, mapColors(v, fn)];
      }),
    );
    return { ...layer, paint } as typeof layer;
  });
  return { ...style, layers };
}

const cache = new Map<string, Promise<StyleSpecification>>();

export function themedStyle(tint: MapTint): Promise<StyleSpecification> {
  const key = JSON.stringify(tint);
  let p = cache.get(key);
  if (!p) {
    p = fetch(BASE_URL[tint.base])
      .then((r) => {
        if (!r.ok) throw new Error(`basemap ${r.status}`);
        return r.json() as Promise<StyleSpecification>;
      })
      .then((s) => tintStyle(s, tint));
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

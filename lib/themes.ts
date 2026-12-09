/**
 * UI themes. Page colours live in app/globals.css (`[data-theme=…]` blocks);
 * this file holds what JavaScript needs: names, preview swatches, the browser
 * theme-color and how to tint the basemap.
 */

export type ThemeId = "predawn" | "ocean" | "dusk" | "daybreak";

export interface MapTint {
  /** CARTO base style to recolour. */
  base: "dark" | "light";
  land: string;
  water: string;
  /** Label / brightest line colour. */
  ink: string;
  boundary: string;
}

export interface Theme {
  id: ThemeId;
  name: string;
  blurb: string;
  /** [page, card, accent, text] for the picker swatch. */
  swatch: [string, string, string, string];
  themeColor: string;
  dark: boolean;
  map: MapTint;
}

export const THEMES: Theme[] = [
  {
    id: "predawn",
    name: "Pre-dawn",
    blurb: "Deep indigo, the hour before light",
    swatch: ["#0c0f22", "#161a36", "#f6a96b", "#eceaf4"],
    themeColor: "#0c0f22",
    dark: true,
    map: { base: "dark", land: "#343a6e", water: "#0f2448", ink: "#c3c8ea", boundary: "#5d66a3" },
  },
  {
    id: "ocean",
    name: "Ocean",
    blurb: "Bay of Bengal blues and teal",
    swatch: ["#061a24", "#0d2a38", "#5fd4c4", "#e9f6f8"],
    themeColor: "#061a24",
    dark: true,
    map: { base: "dark", land: "#24525e", water: "#08304a", ink: "#b9e0ea", boundary: "#4f8a9b" },
  },
  {
    id: "dusk",
    name: "Dusk",
    blurb: "Warm plum and ember",
    swatch: ["#180c14", "#28141f", "#ff8f6b", "#f8ecec"],
    themeColor: "#180c14",
    dark: true,
    map: { base: "dark", land: "#4a2a3c", water: "#1f1834", ink: "#ecc9cf", boundary: "#87566d" },
  },
  {
    id: "daybreak",
    name: "Daybreak",
    blurb: "Light, warm paper and sky",
    swatch: ["#fbf5ec", "#ffffff", "#e0733a", "#1f1b2e"],
    themeColor: "#fbf5ec",
    dark: false,
    map: { base: "light", land: "#f6efe3", water: "#b9d9ea", ink: "#4a4560", boundary: "#b9a7c4" },
  },
];

export const DEFAULT_THEME: ThemeId = "predawn";
export const THEME_KEY = "sc:theme";
export const themeById = (id: string | null | undefined) => THEMES.find((t) => t.id === id) ?? THEMES[0];

/** Runs before first paint (inlined in <head>) so there is no flash of the wrong theme. */
export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t&&/^(predawn|ocean|dusk|daybreak)$/.test(t)){document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t==="daybreak"?"light":"dark"}}catch(e){}`;

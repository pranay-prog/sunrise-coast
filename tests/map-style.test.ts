import { describe, expect, it } from "vitest";
import type { StyleSpecification } from "maplibre-gl";
import { parseColor, tintStyle } from "../lib/map-style";
import { THEMES } from "../lib/themes";

describe("map recolouring", () => {
  it("parses hex, rgb(a), hsl and transparent", () => {
    expect(parseColor("#0e0e0e")).toEqual([14, 14, 14, 1]);
    expect(parseColor("#fff")).toEqual([255, 255, 255, 1]);
    expect(parseColor("rgba(63, 90, 109, 0.5)")).toEqual([63, 90, 109, 0.5]);
    expect(parseColor("hsl(0, 0%, 100%)")!.slice(0, 3).map(Math.round)).toEqual([255, 255, 255]);
    expect(parseColor("transparent")).toEqual([0, 0, 0, 0]);
    expect(parseColor("get")).toBeNull();
  });

  it("paints land, water and labels in the theme's colours, leaving expressions intact", () => {
    const base = {
      version: 8,
      sources: {},
      layers: [
        { id: "background", type: "background", paint: { "background-color": "#0e0e0e" } },
        { id: "water", type: "fill", source: "x", paint: { "fill-color": "#2C353C" } },
        { id: "place_town", type: "symbol", source: "x", paint: { "text-color": { stops: [[4, "rgba(204, 208, 228, 1)"]] }, "text-halo-color": "#000" } },
        { id: "road", type: "line", source: "x", paint: { "line-color": ["match", ["get", "class"], "motorway", "#444", "#222"] } },
      ],
    } as unknown as StyleSpecification;
    const tint = THEMES[0].map;
    const out = tintStyle(base, tint).layers as unknown as { paint: Record<string, unknown> }[];
    const rgb = (hex: string) => parseColor(hex)!.slice(0, 3).join(", ");
    expect(out[0].paint["background-color"]).toBe(`rgba(${rgb(tint.land)}, 1)`);
    expect(out[1].paint["fill-color"]).toBe(`rgba(${rgb(tint.water)}, 1)`);
    expect(JSON.stringify(out[2].paint["text-color"])).toContain("stops");
    expect(out[2].paint["text-halo-color"]).toBe(`rgba(${rgb(tint.land)}, 1)`);
    const road = out[3].paint["line-color"] as unknown[];
    expect(road.slice(0, 2)).toEqual(["match", ["get", "class"]]);
    expect(road[2]).toBe("motorway");
  });
});

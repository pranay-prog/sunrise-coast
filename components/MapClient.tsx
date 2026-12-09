"use client";

import dynamic from "next/dynamic";
import { SkySkeleton } from "./Skeletons";

/** MapLibre needs the browser; load it client-side only. */
export const MapClient = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <SkySkeleton className="fixed inset-0 !rounded-none" />,
});

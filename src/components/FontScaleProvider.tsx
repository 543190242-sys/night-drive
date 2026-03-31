"use client";

import { useEffect } from "react";
import { readFontScale } from "@/lib/fontScale";

export function FontScaleProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.dataset.fontScale = readFontScale();
  }, []);

  return children;
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { PageTransition } from "@/components/PageTransition";
import {
  applyFontScale,
  FONT_SCALE_LABELS,
  readFontScale,
  type FontScaleId,
} from "@/lib/fontScale";

const ORDER: FontScaleId[] = ["standard", "large", "extra"];

export default function ProfileFontPage() {
  const [current, setCurrent] = useState<FontScaleId>("standard");

  useEffect(() => {
    setCurrent(readFontScale());
  }, []);

  return (
    <PageTransition>
      <div className="page-container px-4 pt-2">
        <Link
          href="/profile"
          className="mb-5 inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-primary"
        >
          <ChevronLeft size={18} aria-hidden />
          返回
        </Link>

        <h1 className="font-display text-lg font-bold text-foreground">字体大小</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          调整应用内正文字号，标题与导航会随之缩放。
        </p>

        <div className="glass-card mt-6 overflow-hidden">
          {ORDER.map((id, i) => {
            const active = id === current;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setCurrent(id);
                  applyFontScale(id);
                }}
                className={`flex w-full items-center justify-between px-4 py-4 text-left transition-colors hover:bg-muted/30 ${
                  i > 0 ? "border-t border-glass-border" : ""
                }`}
              >
                <span className="text-sm text-foreground">{FONT_SCALE_LABELS[id]}</span>
                {active ? (
                  <span className="text-xs font-medium text-primary">当前</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </PageTransition>
  );
}

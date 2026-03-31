"use client";

import { useEffect, useRef, useState } from "react";
import type { AMapInstance, AMapMarker } from "@/lib/amap";
import { loadAMapScript, neonPoiMarkerHtml } from "@/lib/amap";

type Props = {
  latitude: number;
  longitude: number;
  name: string;
};

export function AMapDetailMap({ latitude, longitude, name }: Props) {
  const mapRef = useRef<AMapInstance | null>(null);
  const markerRef = useRef<AMapMarker | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "fallback">("loading");

  const apiKey = process.env.NEXT_PUBLIC_AMAP_JS_API_KEY?.trim();
  const securityCode = process.env.NEXT_PUBLIC_AMAP_SECURITY_CODE?.trim();

  useEffect(() => {
    let cancelled = false;

    async function init() {
      if (!apiKey) {
        if (!cancelled) setStatus("fallback");
        return;
      }
      if (!containerRef.current) return;

      try {
        const AMap = await loadAMapScript(apiKey, securityCode);
        if (cancelled || !containerRef.current) return;

        const map = new AMap.Map(containerRef.current, {
          zoom: 15,
          center: [longitude, latitude],
          mapStyle: "amap://styles/darkblue",
          resizeEnable: true,
          zooms: [3, 20],
          dragEnable: true,
          zoomEnable: true,
          touchZoom: true,
        });

        const marker = new AMap.Marker({
          position: [longitude, latitude],
          title: name,
          anchor: "bottom-center",
          offset: new AMap.Pixel(0, 28),
          content: neonPoiMarkerHtml(name, "favorite"),
        });

        map.add([marker]);
        mapRef.current = map;
        markerRef.current = marker;
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("fallback");
      }
    }

    void init();

    return () => {
      cancelled = true;
      markerRef.current = null;
      mapRef.current?.destroy();
      mapRef.current = null;
    };
  }, [apiKey, securityCode, latitude, longitude, name]);

  return (
    <div className="relative h-full w-full overflow-hidden [&_.amap-logo]:!hidden [&_.amap-copyright]:!hidden">
      {/* Map container */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Fallback: mock map (same style as before) */}
      {status !== "ready" && (
        <>
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
              backgroundSize: "48px 48px",
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-background/70 via-transparent to-background/90" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,transparent_30%,rgba(0,0,0,0.4)_100%)]" />

          {/* 与地图页一致的霓虹标记占位（圆盘 + pin + 下方胶囊名） */}
          <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-[calc(50%+28px)] flex-col items-center">
            <div className="relative flex h-7 w-7 items-center justify-center">
              <div
                className="absolute inset-0 rounded-full border-[1.5px] border-primary/60 bg-[hsl(230_25%_10%/0.88)]"
                style={{ boxShadow: "0 0 8px hsl(190 100% 50% / 0.6), 0 0 20px hsl(190 100% 50% / 0.25)" }}
              />
              <svg
                viewBox="0 0 24 24"
                className="relative h-5 w-5 text-primary"
                style={{ filter: "drop-shadow(0 0 6px hsl(190 100% 50% / 0.6))" }}
                fill="currentColor"
              >
                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
                <circle cx="12" cy="9" r="2.5" fill="hsl(230 25% 10%)" />
              </svg>
            </div>
            <div
              className="mt-1 max-w-[180px] truncate rounded-[10px] border border-primary/25 px-3 py-1.5 text-[11px] font-semibold text-zinc-200"
              style={{
                background: "hsl(230 20% 12% / 0.92)",
                boxShadow: "0 0 10px hsl(190 100% 50% / 0.25)",
              }}
            >
              {name}
            </div>
          </div>

          {status === "loading" && (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">
              地图加载中...
            </div>
          )}
        </>
      )}
    </div>
  );
}

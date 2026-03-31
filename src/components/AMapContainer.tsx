"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RecommendItem } from "@/app/api/recommend/types";
import type { AMapInstance, AMapMarker } from "@/lib/amap";
import { loadAMapScript, escapeHtml, neonPoiMarkerHtml } from "@/lib/amap";
import { GEO_LOCATION_CACHE_EVENT, recordGeolocationDenied } from "@/lib/geolocationPermission";
import { isLocationEnabled } from "@/lib/locationPref";

type Props = {
  items: RecommendItem[];
  /** 来自页面的真实 GPS（非默认城市）；有值时地图绘制「我的位置」并居中 */
  gpsPosition?: { lat: number; lng: number } | null;
  /** 收藏/打卡切换时重新以当前 GPS 为中心，避免仅 POI 套合盖住定位点 */
  mapRecenterKey?: string;
  onUserLocation?: (coords: { lat: number; lng: number }) => void;
};

type SearchHit = { name: string; address: string; lng: number; lat: number };

function searchResultMarkerHtml(name: string): string {
  const safe = escapeHtml(name);
  const neon = "hsl(50 100% 55%)";
  const glow = "hsl(50 100% 55% / 0.5)";
  return (
    `<div style="display:flex;flex-direction:column;align-items:center;width:max-content;">`
    + `<div style="width:12px;height:12px;border-radius:50%;background:${neon};border:2px solid #fff;box-shadow:0 0 10px ${glow};"></div>`
    + `<div style="margin-top:4px;max-width:160px;padding:4px 10px;border-radius:8px;background:hsl(230 20% 12% / 0.92);border:1px solid ${glow};color:#e4e4e7;font-size:10px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${safe}</div>`
    + `</div>`
  );
}

function userLocationMarkerHtml(): string {
  return `<div style="width:14px;height:14px;border-radius:50%;background:hsl(190 100% 50%);border:2px solid #fff;box-shadow:0 0 10px hsl(190 100% 50% / 0.7);"></div>`;
}

function readPoiLngLat(poi: {
  location?: { lng?: number; lat?: number; getLng?: () => number; getLat?: () => number };
}): { lng: number; lat: number } | null {
  const loc = poi.location;
  if (!loc) return null;
  if (typeof loc.getLng === "function" && typeof loc.getLat === "function") {
    return { lng: loc.getLng(), lat: loc.getLat() };
  }
  if (typeof loc.lng === "number" && typeof loc.lat === "number") {
    return { lng: loc.lng, lat: loc.lat };
  }
  return null;
}

export function AMapContainer({
  items,
  gpsPosition = null,
  mapRecenterKey = "",
  onUserLocation,
}: Props) {
  const mapRef = useRef<AMapInstance | null>(null);
  const poiMarkersRef = useRef<AMapMarker[]>([]);
  const userMarkerRef = useRef<AMapMarker | null>(null);
  const searchMarkerRef = useRef<AMapMarker | null>(null);
  const userPosRef = useRef<{ lng: number; lat: number } | null>(null);
  const searchHitRef = useRef<SearchHit | null>(null);
  const placeSearchRef = useRef<{ search: (kw: string, cb: (s: string, r: unknown) => void) => void } | null>(
    null,
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);

  const [status, setStatus] = useState<"loading" | "ready" | "fallback">("loading");
  const [fallbackMessage, setFallbackMessage] = useState<string | null>(null);
  const [mapReadyVersion, setMapReadyVersion] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [transientHint, setTransientHint] = useState<string | null>(null);

  const mapApiKey = process.env.NEXT_PUBLIC_AMAP_JS_API_KEY?.trim();
  const securityCode = process.env.NEXT_PUBLIC_AMAP_SECURITY_CODE?.trim();

  const sanitizedItems = useMemo(
    () =>
      items.filter(
        (item) => Number.isFinite(item.latitude) && Number.isFinite(item.longitude),
      ),
    [items],
  );

  const removeAuxMarkers = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    if (userMarkerRef.current) {
      map.remove(userMarkerRef.current);
      userMarkerRef.current = null;
    }
    if (searchMarkerRef.current) {
      map.remove(searchMarkerRef.current);
      searchMarkerRef.current = null;
    }
  }, []);

  const drawAuxMarkers = useCallback(() => {
    const map = mapRef.current;
    const AMap = window.AMap;
    if (!map || !AMap) return;

    removeAuxMarkers();

    if (userPosRef.current) {
      const { lng, lat } = userPosRef.current;
      const marker = new AMap.Marker({
        position: [lng, lat],
        anchor: "center",
        zIndex: 120,
        content: userLocationMarkerHtml(),
      });
      map.add(marker);
      userMarkerRef.current = marker;
    }

    const hit = searchHitRef.current;
    if (hit) {
      const marker = new AMap.Marker({
        position: [hit.lng, hit.lat],
        anchor: "bottom-center",
        offset: new AMap.Pixel(0, 8),
        zIndex: 110,
        content: searchResultMarkerHtml(hit.name),
      });
      map.add(marker);
      searchMarkerRef.current = marker;
    }
  }, [removeAuxMarkers]);

  useEffect(() => {
    const onPref = () => {
      if (!isLocationEnabled()) {
        userPosRef.current = null;
        drawAuxMarkers();
      }
    };
    window.addEventListener(GEO_LOCATION_CACHE_EVENT, onPref);
    return () => window.removeEventListener(GEO_LOCATION_CACHE_EVENT, onPref);
  }, [drawAuxMarkers]);

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!mapApiKey) {
        if (!cancelled) {
          setStatus("fallback");
          setFallbackMessage("未配置 NEXT_PUBLIC_AMAP_JS_API_KEY，当前显示地图占位视图。");
        }
        return;
      }

      if (!containerRef.current) return;

      try {
        const AMap = await loadAMapScript(mapApiKey, securityCode);
        if (cancelled || !containerRef.current) return;

        const map = new AMap.Map(containerRef.current, {
          viewMode: "3D",
          zoom: 11,
          center: [121.4737, 31.2304],
          mapStyle: "amap://styles/darkblue",
          resizeEnable: true,
          zooms: [3, 20],
        });

        mapRef.current = map;

        await new Promise<void>((resolve) => {
          AMap.plugin(["AMap.PlaceSearch"], () => resolve());
        });
        if (cancelled) return;

        const PlaceSearchCtor = (AMap as unknown as { PlaceSearch: new (o: Record<string, unknown>) => { search: (kw: string, cb: (s: string, r: unknown) => void) => void } }).PlaceSearch;
        placeSearchRef.current = new PlaceSearchCtor({
          city: "全国",
          citylimit: false,
          pageSize: 10,
        });

        setStatus("ready");
        setMapReadyVersion((value) => value + 1);
      } catch (error) {
        if (!cancelled) {
          setStatus("fallback");
          setFallbackMessage(error instanceof Error ? error.message : "高德地图加载失败");
        }
      }
    }

    void initMap();

    return () => {
      cancelled = true;
      poiMarkersRef.current = [];
      userMarkerRef.current = null;
      searchMarkerRef.current = null;
      placeSearchRef.current = null;
      mapRef.current?.destroy();
      mapRef.current = null;
    };
  }, [mapApiKey, securityCode]);

  useEffect(() => {
    if (status !== "ready" || !mapRef.current || !window.AMap) return;

    const map = mapRef.current;

    poiMarkersRef.current.forEach((m) => map.remove(m));
    poiMarkersRef.current = [];

    const markers = sanitizedItems.map((item) => {
      const kind = item.markerKind === "checkin" ? "checkin" : "favorite";
      const marker = new window.AMap!.Marker({
        position: [item.longitude, item.latitude],
        title: item.name,
        anchor: "bottom-center",
        offset: new window.AMap!.Pixel(0, 28),
        content: neonPoiMarkerHtml(item.name, kind, true),
      });

      marker.on("click", () => {
        window.location.href = `/detail/${encodeURIComponent(item.id)}`;
      });

      return marker;
    });

    poiMarkersRef.current = markers;
    if (markers.length > 0) {
      map.add(markers);
      map.setFitView(markers, false, [48, 48, 48, 48]);
    } else {
      map.setZoomAndCenter(11, [121.4737, 31.2304]);
    }

    drawAuxMarkers();
  }, [sanitizedItems, status, mapReadyVersion, drawAuxMarkers]);

  const gpsLat = gpsPosition?.lat;
  const gpsLng = gpsPosition?.lng;

  useEffect(() => {
    if (status !== "ready" || !mapRef.current) return;
    if (gpsLat == null || gpsLng == null || !Number.isFinite(gpsLat) || !Number.isFinite(gpsLng)) {
      userPosRef.current = null;
      drawAuxMarkers();
      return;
    }
    userPosRef.current = { lng: gpsLng, lat: gpsLat };
    drawAuxMarkers();
    mapRef.current.setZoomAndCenter(15, [gpsLng, gpsLat]);
  }, [gpsLat, gpsLng, mapRecenterKey, status, mapReadyVersion, drawAuxMarkers]);

  useEffect(() => {
    if (status !== "ready" || !searchOpen) return;
    const onDoc = (e: MouseEvent) => {
      const el = searchWrapRef.current;
      if (el && !el.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [status, searchOpen]);

  useEffect(() => {
    if (!transientHint) return;
    const t = window.setTimeout(() => setTransientHint(null), 4000);
    return () => window.clearTimeout(t);
  }, [transientHint]);

  useEffect(() => {
    if (status !== "ready") return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchHits([]);
      searchHitRef.current = null;
      drawAuxMarkers();
      return;
    }

    const ps = placeSearchRef.current;
    if (!ps) return;

    const handle = window.setTimeout(() => {
      ps.search(q, (searchStatus, result) => {
        if (searchStatus !== "complete") {
          setSearchHits([]);
          return;
        }
        const r = result as {
          poiList?: { pois?: Array<{ name: string; address?: string; location?: unknown }> };
        };
        const pois = r.poiList?.pois ?? [];
        const hits: SearchHit[] = [];
        for (const p of pois) {
          const ll = readPoiLngLat(p as { location?: { lng?: number; lat?: number; getLng?: () => number; getLat?: () => number } });
          if (!ll) continue;
          hits.push({
            name: p.name,
            address: typeof p.address === "string" ? p.address : "",
            lng: ll.lng,
            lat: ll.lat,
          });
        }
        setSearchHits(hits);
      });
    }, 320);

    return () => window.clearTimeout(handle);
  }, [searchQuery, status, drawAuxMarkers]);

  function locateMe() {
    if (!isLocationEnabled()) {
      setTransientHint("请先在「我的」设置中开启定位");
      return;
    }
    if (!navigator.geolocation) {
      setTransientHint("当前环境不支持定位");
      return;
    }
    if (!mapRef.current) return;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lng = position.coords.longitude;
        const lat = position.coords.latitude;
        userPosRef.current = { lng, lat };
        onUserLocation?.({ lat, lng });
        mapRef.current?.setZoomAndCenter(15, [lng, lat]);
        drawAuxMarkers();
        setTransientHint(null);
      },
      (err) => {
        if (err.code === 1) recordGeolocationDenied();
        setTransientHint("定位失败，请在系统或浏览器中开启定位权限。");
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }

  function pickSearchHit(hit: SearchHit) {
    searchHitRef.current = hit;
    setSearchQuery(hit.name);
    setSearchOpen(false);
    mapRef.current?.setZoomAndCenter(16, [hit.lng, hit.lat]);
    drawAuxMarkers();
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={containerRef} className="h-full w-full" />

      <div ref={searchWrapRef} className="absolute inset-x-3 top-3 z-10 flex flex-col gap-1">
        <div className="flex gap-2">
          <div className="glass-card flex min-h-10 flex-1 items-center gap-2 rounded-full px-3 py-2">
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 flex-shrink-0 text-muted-foreground"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              placeholder="搜索地点..."
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              aria-label="搜索地点"
              autoComplete="off"
            />
          </div>
          <button
            type="button"
            className="glass-card flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-primary transition-colors hover:text-primary/80"
            aria-label="定位到当前位置"
            onClick={locateMe}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v4" />
              <path d="M12 18v4" />
              <path d="M2 12h4" />
              <path d="M18 12h4" />
            </svg>
          </button>
        </div>

        {searchOpen && searchHits.length > 0 ? (
          <ul
            className="glass-card max-h-48 overflow-y-auto rounded-xl border border-glass-border py-1 shadow-lg"
            role="listbox"
          >
            {searchHits.map((hit) => (
              <li key={`${hit.lng}-${hit.lat}-${hit.name}`}>
                <button
                  type="button"
                  role="option"
                  className="flex w-full flex-col gap-0.5 px-3 py-2.5 text-left transition-colors hover:bg-muted/40"
                  onClick={() => pickSearchHit(hit)}
                >
                  <span className="text-sm text-foreground">{hit.name}</span>
                  {hit.address ? (
                    <span className="line-clamp-1 text-[11px] text-muted-foreground">{hit.address}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {transientHint ? (
        <div className="absolute inset-x-3 top-[4.5rem] z-20 rounded-lg border border-glass-border bg-background/95 px-3 py-2 text-center text-xs text-muted-foreground backdrop-blur-sm">
          {transientHint}
        </div>
      ) : null}

      {status !== "ready" ? (
        <div className="absolute inset-0 flex items-center justify-center bg-background/85 text-sm text-muted-foreground backdrop-blur-sm">
          {status === "loading" ? "地图加载中..." : fallbackMessage ?? "高德地图不可用"}
        </div>
      ) : null}

      {status !== "ready" ? (
        <div className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1 text-[10px] text-muted-foreground/80">
          <svg
            viewBox="0 0 24 24"
            className="h-3 w-3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
          >
            <path d="m3 7 6-3 6 3 6-3v13l-6 3-6-3-6 3V7Z" />
          </svg>
          {fallbackMessage ?? "请配置高德地图 JS API Key"}
        </div>
      ) : null}
    </div>
  );
}

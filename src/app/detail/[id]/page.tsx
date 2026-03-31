"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CheckCircle,
  Clock,
  Heart,
  MapPin,
  Navigation,
  Share2,
  Sparkles,
} from "lucide-react";
import { haversineKm, estimateDriveMinutes } from "@/lib/geo";
import { GEO_LOCATION_CACHE_EVENT, recordGeolocationDenied, recordGeolocationSuccess } from "@/lib/geolocationPermission";
import { isLocationEnabled } from "@/lib/locationPref";
import type { Poi } from "@/lib/poi";
import { AMapDetailMap } from "@/components/AMapDetailMap";
import { useFavoriteStore } from "@/lib/favoriteStore";
import { useCheckinStore } from "@/lib/checkinStore";

export default function DetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = typeof params.id === "string" ? decodeURIComponent(params.id) : "";

  const [poi, setPoi] = useState<Poi | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState({ lat: 31.2304, lng: 121.4737 });
  const [locationAllowed, setLocationAllowed] = useState(false);
  const [prefReady, setPrefReady] = useState(false);
  const { toggleFavorite, fetchFavorites, initialized: favoritesReady, isFavorited } =
    useFavoriteStore();
  const favorited = isFavorited(id);
  const { toggleCheckin, fetchCheckins, initialized: checkinsReady, isCheckedIn } =
    useCheckinStore();
  const checkedIn = isCheckedIn(id);
  const [toast, setToast] = useState<string | null>(null);

  useLayoutEffect(() => {
    setLocationAllowed(isLocationEnabled());
    setPrefReady(true);
  }, []);

  useEffect(() => {
    const sync = () => setLocationAllowed(isLocationEnabled());
    window.addEventListener(GEO_LOCATION_CACHE_EVENT, sync);
    return () => window.removeEventListener(GEO_LOCATION_CACHE_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!prefReady) return;
    if (!locationAllowed) {
      setUserLocation({ lat: 31.2304, lng: 121.4737 });
      return;
    }
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        recordGeolocationSuccess();
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      (err) => {
        if (err.code === 1) recordGeolocationDenied();
      },
    );
  }, [prefReady, locationAllowed]);

  useEffect(() => {
    if (!favoritesReady) {
      void fetchFavorites();
    }
  }, [favoritesReady, fetchFavorites]);

  useEffect(() => {
    if (!checkinsReady) {
      void fetchCheckins();
    }
  }, [checkinsReady, fetchCheckins]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    async function fetchPoi() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/poi/${encodeURIComponent(id)}`);
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok || !json.ok) {
          setError(json?.error ?? "地点不存在");
          return;
        }
        setPoi(json.poi as Poi);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "加载失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void fetchPoi();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const distanceKm = useMemo(() => {
    if (!poi) return null;
    return Number(
      haversineKm(userLocation, { lat: poi.latitude, lng: poi.longitude }).toFixed(1),
    );
  }, [poi, userLocation]);

  const driveMinutes = useMemo(() => {
    if (distanceKm === null) return null;
    return estimateDriveMinutes(distanceKm);
  }, [distanceKm]);

  const reasonText = useMemo(() => {
    if (!poi) return null;
    const parts: string[] = [];
    if (poi.night_view) parts.push("夜景优美");
    if (poi.parking) parts.push("停车方便");
    if (poi.quiet_level != null && poi.quiet_level >= 4) parts.push("环境十分安静");
    else if (poi.quiet_level != null && poi.quiet_level >= 3) parts.push("环境较为安静");
    const tagText = poi.tags.join("、");
    const featureText = parts.length > 0 ? parts.join("，") + "。" : "";
    return `这里以${tagText}为特色。${featureText}适合夜间驾车前往探索和放松。`;
  }, [poi]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2000);
  }

  async function handleFavorite() {
    const before = favorited;
    const ok = await toggleFavorite(id);
    if (!ok) {
      showToast("操作失败，请重试");
      return;
    }
    showToast(!before ? "已收藏" : "已取消收藏");
  }

  async function handleCheckin() {
    const before = checkedIn;
    const ok = await toggleCheckin(id);
    if (!ok) {
      showToast("操作失败，请重试");
      return;
    }
    showToast(!before ? "打卡成功" : "已取消打卡");
  }

  async function handleShare() {
    if (!poi) return;
    const url = window.location.href;
    const text = `推荐夜游地点：${poi.name}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: poi.name, text, url });
        return;
      } catch {
        /* user cancelled */
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      showToast("链接已复制到剪贴板");
    } catch {
      /* ignore */
    }
  }

  if (loading) {
    return (
      <div
        className="-mx-4 -mt-4 -mb-24 flex items-center justify-center bg-background"
        style={{ height: "100dvh" }}
      >
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <svg className="h-4 w-4 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          加载中...
        </div>
      </div>
    );
  }

  if (error || !poi) {
    return (
      <div
        className="-mx-4 -mt-4 -mb-24 flex flex-col items-center justify-center gap-4 bg-background"
        style={{ height: "100dvh" }}
      >
        <MapPin size={40} className="text-muted-foreground" />
        <div className="text-sm text-muted-foreground">{error ?? "地点不存在"}</div>
        <button type="button" onClick={() => router.back()} className="btn-neon px-5 py-2">
          返回
        </button>
      </div>
    );
  }

  return (
    <div className="-mx-4 -mt-4 -mb-24 flex min-h-dvh flex-col bg-background pb-6">
      <div className="relative h-[30vh] flex-shrink-0 bg-muted/30">
        <button
          type="button"
          onClick={() => router.back()}
          className="glass-card absolute left-3 top-3 z-10 flex h-9 w-9 items-center justify-center"
          aria-label="返回"
        >
          <ArrowLeft size={18} className="text-foreground" />
        </button>

        <AMapDetailMap
          latitude={poi.latitude}
          longitude={poi.longitude}
          name={poi.name}
        />
      </div>

      <div className="relative z-10 -mt-6 px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card neon-glow-cyan p-5"
        >
          <h1 className="mb-1 font-display text-2xl font-bold text-foreground">{poi.name}</h1>
          <p className="mb-4 text-xs text-muted-foreground">{poi.address}</p>

          <div className="mb-4 flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1.5">
              <MapPin size={14} className="text-primary" />
              <span className="text-foreground">
                {distanceKm !== null ? `${distanceKm} km` : "计算中…"}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock size={14} className="text-neon-purple" />
              <span className="text-foreground">
                {driveMinutes !== null ? `约 ${driveMinutes} 分钟` : "计算中…"}
              </span>
            </div>
          </div>

          <div className="mb-5 flex flex-wrap gap-2">
            {poi.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs text-primary"
              >
                {tag}
              </span>
            ))}
          </div>

          <div className="mb-5 rounded-lg border border-neon-purple/20 bg-accent/5 p-4">
            <div className="mb-2 flex items-center gap-2">
              <Sparkles size={14} className="text-neon-yellow" />
              <span className="font-display text-xs font-medium text-neon-purple">AI 推荐理由</span>
            </div>
            <p className="text-sm leading-relaxed text-foreground/80">{reasonText}</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <a
              href={`https://uri.amap.com/navigation?to=${poi.longitude},${poi.latitude},${encodeURIComponent(poi.name)}&mode=car&src=night-drive`}
              target="_blank"
              rel="noreferrer"
              className="btn-neon-solid flex w-full items-center justify-center gap-2 py-3"
            >
              <Navigation size={16} />
              导航
            </a>

            <button
              type="button"
              onClick={handleFavorite}
              className={
                favorited
                  ? "btn-neon-magenta flex w-full items-center justify-center gap-2 py-3"
                  : "btn-neon flex w-full items-center justify-center gap-2 py-3"
              }
            >
              <Heart size={16} className={favorited ? "fill-current" : ""} />
              {favorited ? "已收藏" : "收藏"}
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="btn-neon flex w-full items-center justify-center gap-2 py-3"
            >
              <Share2 size={16} />
              分享
            </button>

            <button
              type="button"
              onClick={() => void handleCheckin()}
              className={
                checkedIn
                  ? "btn-neon-magenta flex w-full items-center justify-center gap-2 py-3"
                  : "btn-neon flex w-full items-center justify-center gap-2 py-3"
              }
            >
              <CheckCircle size={16} className={checkedIn ? "fill-current" : ""} />
              {checkedIn ? "已打卡" : "打卡"}
            </button>
          </div>
        </motion.div>
      </div>

      {toast ? (
        <div className="fixed bottom-6 left-1/2 z-50 max-w-[min(90vw,24rem)] -translate-x-1/2 rounded-full border border-primary/30 bg-card/95 px-4 py-2 text-center text-xs font-medium text-foreground shadow-[0_8px_32px_hsl(230_25%_4%/0.5)] backdrop-blur-md">
          {toast}
        </div>
      ) : null}
    </div>
  );
}

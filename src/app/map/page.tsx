"use client";

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { CheckCircle, Heart, MapPin, Navigation } from "lucide-react";
import type { RecommendItem } from "@/app/api/recommend/types";
import { AMapContainer } from "@/components/AMapContainer";
import { PageTransition } from "@/components/PageTransition";
import { useFavoriteStore } from "@/lib/favoriteStore";
import { useCheckinStore } from "@/lib/checkinStore";
import { haversineKm, estimateDriveMinutes } from "@/lib/geo";
import { GEO_LOCATION_CACHE_EVENT, recordGeolocationDenied, recordGeolocationSuccess } from "@/lib/geolocationPermission";
import { isLocationEnabled } from "@/lib/locationPref";

type TabId = "favorite" | "checkin";

const TABS: { id: TabId; label: string; icon: typeof MapPin }[] = [
  { id: "favorite", label: "收藏", icon: Heart },
  { id: "checkin", label: "已打卡", icon: CheckCircle },
];

const DEFAULT_COORDS = { lat: 31.2304, lng: 121.4737 };

export default function MapPage() {
  const [activeTab, setActiveTab] = useState<TabId>("favorite");
  const [userLocation, setUserLocation] = useState(DEFAULT_COORDS);
  const [hasGpsFix, setHasGpsFix] = useState(false);
  const [locationAllowed, setLocationAllowed] = useState(false);
  const [prefReady, setPrefReady] = useState(false);

  const {
    favorites,
    fetchFavorites,
    initialized: favoritesInitialized,
  } = useFavoriteStore();

  const {
    checkins,
    fetchCheckins,
    initialized: checkinsInitialized,
  } = useCheckinStore();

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
      setUserLocation(DEFAULT_COORDS);
      setHasGpsFix(false);
      return;
    }
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        recordGeolocationSuccess();
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setHasGpsFix(true);
      },
      (err) => {
        if (err.code === 1) recordGeolocationDenied();
        setHasGpsFix(false);
      },
    );
  }, [prefReady, locationAllowed]);

  useEffect(() => {
    if (!favoritesInitialized) {
      void fetchFavorites();
    }
  }, [favoritesInitialized, fetchFavorites]);

  useEffect(() => {
    if (!checkinsInitialized) {
      void fetchCheckins();
    }
  }, [checkinsInitialized, fetchCheckins]);

  const favoriteMapItems: RecommendItem[] = useMemo(() => {
    return favorites
      .filter((f) => f.poi && Number.isFinite(f.poi.latitude) && Number.isFinite(f.poi.longitude))
      .map((f) => {
        const p = f.poi!;
        const distanceKm = Number(
          haversineKm(userLocation, { lat: p.latitude, lng: p.longitude }).toFixed(1),
        );
        return {
          id: f.poiId,
          name: p.name,
          address: p.address,
          latitude: p.latitude,
          longitude: p.longitude,
          distanceKm,
          driveMinutes: estimateDriveMinutes(distanceKm),
          reasons: [],
          tags: p.tags ?? [],
          markerKind: "favorite" as const,
        };
      });
  }, [favorites, userLocation]);

  const checkinMapItems: RecommendItem[] = useMemo(() => {
    return checkins
      .filter((c) => c.poi && Number.isFinite(c.poi.latitude) && Number.isFinite(c.poi.longitude))
      .map((c) => {
        const p = c.poi!;
        const distanceKm = Number(
          haversineKm(userLocation, { lat: p.latitude, lng: p.longitude }).toFixed(1),
        );
        return {
          id: c.poiId,
          name: p.name,
          address: p.address,
          latitude: p.latitude,
          longitude: p.longitude,
          distanceKm,
          driveMinutes: estimateDriveMinutes(distanceKm),
          reasons: [],
          tags: p.tags ?? [],
          markerKind: "checkin" as const,
        };
      });
  }, [checkins, userLocation]);

  const mapItems: RecommendItem[] =
    activeTab === "favorite" ? favoriteMapItems : checkinMapItems;

  return (
    <PageTransition>
      <div
        className="-mx-4 -mt-4 -mb-24 flex flex-col overflow-hidden"
        style={{ height: "calc(100dvh - 64px)" }}
      >
        <div className="relative h-[40vh] flex-shrink-0 bg-background">
          <AMapContainer
            items={mapItems}
            mapRecenterKey={activeTab}
            gpsPosition={hasGpsFix ? userLocation : null}
            onUserLocation={(coords) => {
              recordGeolocationSuccess();
              setUserLocation(coords);
              setHasGpsFix(true);
            }}
          />
        </div>

        <div className="flex flex-1 flex-col overflow-hidden bg-background/80">
          <div className="px-4 pt-4">
            <div className="mb-4 flex gap-1 rounded-lg bg-muted/50 p-1">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={[
                      "flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-all",
                      isActive
                        ? "bg-primary/10 text-primary neon-glow-cyan"
                        : "text-muted-foreground",
                    ].join(" ")}
                  >
                    <Icon size={13} />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 pb-3">
            {activeTab === "favorite" && !favoritesInitialized ? (
              <div className="flex items-center justify-center py-14 text-sm text-muted-foreground">
                加载收藏…
              </div>
            ) : null}

            {activeTab === "favorite" && favoritesInitialized ? (
              favorites.filter((f) => f.poi).length === 0 ? (
                <div className="py-14 text-center">
                  <svg
                    viewBox="0 0 24 24"
                    className="mx-auto h-10 w-10 text-muted-foreground/40"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                  </svg>
                  <div className="mt-3 text-sm text-muted-foreground">暂无收藏地点</div>
                  <div className="mt-1 text-xs text-muted-foreground/80">
                    在地点详情页点击收藏，即可在此查看
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {favorites
                    .filter((f) => f.poi)
                    .map((f, i) => {
                      const p = f.poi!;
                      const distanceKm = Number(
                        haversineKm(userLocation, {
                          lat: p.latitude,
                          lng: p.longitude,
                        }).toFixed(1),
                      );
                      const driveMin = estimateDriveMinutes(distanceKm);
                      return (
                        <motion.div
                          key={f.poiId}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: i * 0.08 }}
                        >
                          <Link
                            href={`/detail/${encodeURIComponent(f.poiId)}`}
                            className="glass-card flex cursor-pointer items-center gap-3 p-3 transition-shadow hover:shadow-[var(--shadow-neon-cyan)]"
                          >
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                              <MapPin size={18} className="text-primary" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <h4 className="truncate text-sm font-medium text-foreground">
                                {p.name}
                              </h4>
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {distanceKm}km · 约{driveMin}分钟
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                window.open(
                                  `https://uri.amap.com/navigation?to=${p.longitude},${p.latitude},${encodeURIComponent(p.name)}&mode=car&src=night-drive`,
                                  "_blank",
                                );
                              }}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors hover:bg-primary/20"
                            >
                              <Navigation size={14} />
                            </button>
                          </Link>
                        </motion.div>
                      );
                    })}
                </div>
              )
            ) : null}

            {activeTab === "checkin" && !checkinsInitialized ? (
              <div className="flex items-center justify-center py-14 text-sm text-muted-foreground">
                加载打卡…
              </div>
            ) : null}

            {activeTab === "checkin" && checkinsInitialized ? (
              checkins.filter((c) => c.poi).length === 0 ? (
                <div className="py-14 text-center">
                  <svg
                    viewBox="0 0 24 24"
                    className="mx-auto h-10 w-10 text-muted-foreground/40"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <path d="m9 11 3 3L22 4" />
                  </svg>
                  <div className="mt-3 text-sm text-muted-foreground">暂无打卡记录</div>
                  <div className="mt-1 text-xs text-muted-foreground/80">
                    到达地点后打卡，记录你的夜游足迹
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {checkins
                    .filter((c) => c.poi)
                    .map((c, i) => {
                      const p = c.poi!;
                      const distanceKm = Number(
                        haversineKm(userLocation, {
                          lat: p.latitude,
                          lng: p.longitude,
                        }).toFixed(1),
                      );
                      const driveMin = estimateDriveMinutes(distanceKm);
                      return (
                        <motion.div
                          key={c.poiId}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: i * 0.08 }}
                        >
                          <Link
                            href={`/detail/${encodeURIComponent(c.poiId)}`}
                            className="glass-card flex cursor-pointer items-center gap-3 p-3 transition-shadow hover:shadow-[var(--shadow-neon-magenta)]"
                          >
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary/15">
                              <CheckCircle size={18} className="text-secondary" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <h4 className="truncate text-sm font-medium text-foreground">
                                {p.name}
                              </h4>
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {distanceKm}km · 约{driveMin}分钟
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                window.open(
                                  `https://uri.amap.com/navigation?to=${p.longitude},${p.latitude},${encodeURIComponent(p.name)}&mode=car&src=night-drive`,
                                  "_blank",
                                );
                              }}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary/15 text-secondary transition-colors hover:bg-secondary/25"
                            >
                              <Navigation size={14} />
                            </button>
                          </Link>
                        </motion.div>
                      );
                    })}
                </div>
              )
            ) : null}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}

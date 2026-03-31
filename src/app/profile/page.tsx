"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Car, ChevronRight, Info, MapPin, Moon, Settings, Shield, Type } from "lucide-react";
import { PageTransition } from "@/components/PageTransition";
import { NeonSwitch } from "@/components/NeonSwitch";
import { useFavoriteStore } from "@/lib/favoriteStore";
import { useCheckinStore } from "@/lib/checkinStore";
import { FONT_SCALE_LABELS, readFontScale } from "@/lib/fontScale";
import { GEO_LOCATION_CACHE_EVENT, recordGeolocationDenied, recordGeolocationSuccess } from "@/lib/geolocationPermission";
import { isLocationEnabled, setLocationEnabled } from "@/lib/locationPref";

export default function ProfilePage() {
  const pathname = usePathname();
  const { getFavoriteCount, fetchFavorites, initialized } = useFavoriteStore();
  const {
    getCheckinCount,
    fetchCheckins,
    initialized: checkinsInitialized,
  } = useCheckinStore();

  const [fontDesc, setFontDesc] = useState(FONT_SCALE_LABELS.standard);
  const [locOn, setLocOn] = useState(false);
  const [locHint, setLocHint] = useState<string | null>(null);

  useLayoutEffect(() => {
    setLocOn(isLocationEnabled());
  }, []);

  useEffect(() => {
    if (!initialized) {
      void fetchFavorites();
    }
  }, [initialized, fetchFavorites]);

  useEffect(() => {
    if (!checkinsInitialized) {
      void fetchCheckins();
    }
  }, [checkinsInitialized, fetchCheckins]);

  useEffect(() => {
    setFontDesc(FONT_SCALE_LABELS[readFontScale()]);
  }, [pathname]);

  useEffect(() => {
    const sync = () => setLocOn(isLocationEnabled());
    window.addEventListener(GEO_LOCATION_CACHE_EVENT, sync);
    return () => window.removeEventListener(GEO_LOCATION_CACHE_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!locHint) return;
    const t = window.setTimeout(() => setLocHint(null), 5000);
    return () => window.clearTimeout(t);
  }, [locHint]);

  const handleLocationSwitch = useCallback((next: boolean) => {
    setLocHint(null);
    if (!next) {
      setLocationEnabled(false);
      return;
    }
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setLocHint("定位需在 https 或 localhost 环境下使用。");
      return;
    }
    if (!navigator.geolocation) {
      setLocHint("当前环境不支持定位。");
      return;
    }
    setLocationEnabled(true);
    navigator.geolocation.getCurrentPosition(
      () => {
        recordGeolocationSuccess();
      },
      (err) => {
        if (err.code === 1) recordGeolocationDenied();
        setLocHint("无法获取定位，请检查浏览器或系统权限。");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }, []);

  const exploreCount = getFavoriteCount();
  const nightDriveCount = getCheckinCount();

  const stats = [
    { label: "夜行次数", value: nightDriveCount, icon: Car, color: "text-primary" },
    { label: "探索地点", value: exploreCount, icon: MapPin, color: "text-neon-magenta" },
  ];

  return (
    <PageTransition>
      <div className="page-container px-4 pt-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 flex flex-col items-center"
        >
          <div className="mb-3 flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 neon-glow-cyan">
            <Moon size={32} className="text-primary" />
          </div>
          <h2 className="font-display text-xl font-bold gradient-neon-text">夜行者</h2>
          <p className="mt-1 text-xs text-muted-foreground">探索每一个夜晚的可能</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-card mb-6 flex"
        >
          {stats.map((stat, i) => {
            const Icon = stat.icon;
            const display =
              stat.label === "夜行次数"
                ? !checkinsInitialized
                  ? "…"
                  : stat.value
                : !initialized
                  ? "…"
                  : stat.value;
            return (
              <div
                key={stat.label}
                className={`flex flex-1 flex-col items-center py-5 ${
                  i > 0 ? "border-l border-glass-border" : ""
                }`}
              >
                <Icon size={20} className={stat.color} />
                <span className="mt-2 font-display text-2xl font-bold tabular-nums text-foreground">
                  {display}
                </span>
                <span className="mt-0.5 text-[11px] text-muted-foreground">{stat.label}</span>
              </div>
            );
          })}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <h3 className="mb-3 flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Settings size={14} /> 设置
          </h3>
          <div className="glass-card overflow-hidden">
            <Link
              href="/profile/font"
              className="flex w-full items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/30"
            >
              <Type size={16} className="text-primary" />
              <span className="flex-1 text-left text-sm text-foreground">字体大小</span>
              <span className="truncate text-xs text-muted-foreground">{fontDesc}</span>
              <ChevronRight size={14} className="shrink-0 text-muted-foreground" />
            </Link>

            <div className="flex w-full items-center gap-3 border-t border-glass-border px-4 py-3.5">
              <Shield size={16} className="text-primary" />
              <span className="flex-1 text-left text-sm text-foreground">隐私权限</span>
              <NeonSwitch
                checked={locOn}
                onCheckedChange={handleLocationSwitch}
                aria-label="定位功能"
              />
            </div>

            <div className="flex w-full items-center gap-3 border-t border-glass-border px-4 py-3.5">
              <Info size={16} className="text-primary" />
              <span className="flex-1 text-left text-sm text-foreground">关于</span>
              <span className="text-xs text-muted-foreground">v1.0</span>
            </div>
          </div>

          {locHint ? (
            <p className="mt-3 px-1 text-center text-xs text-muted-foreground">{locHint}</p>
          ) : null}
        </motion.div>
      </div>
    </PageTransition>
  );
}

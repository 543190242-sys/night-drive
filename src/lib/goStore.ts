import { create } from "zustand";
import type { RecommendResponse } from "@/app/api/recommend/types";
import { logError, logInfo } from "@/lib/logger";

type Mode = "default" | "nearer" | "farther";
type RecommendError = { ok?: false; error?: string };
type WeatherData = {
  weather?: string;
  temperature?: number;
  windPower?: string;
  city?: string;
  source?: "amap" | "fallback";
};
type WeatherApiResponse = {
  ok: boolean;
  weather?: WeatherData;
  ts?: number;
  error?: string;
};

interface GoState {
  message: string;
  mode: Mode;
  seed: number;
  loading: boolean;
  data: RecommendResponse | null;
  error: string | null;

  weatherLoading: boolean;
  weatherError: string | null;
  currentWeather: WeatherData | undefined;
  weatherFetched: boolean;

  toast: string | null;

  setMessage: (v: string) => void;
  setMode: (v: Mode) => void;
  setSeed: (v: number) => void;
  showToast: (msg: string) => void;
  run: () => Promise<void>;
  fetchCurrentWeather: (forceRefresh?: boolean) => Promise<void>;
}

export const useGoStore = create<GoState>((set, get) => ({
  message: "",
  mode: "default",
  seed: Date.now(),
  loading: false,
  data: null,
  error: null,

  weatherLoading: false,
  weatherError: null,
  currentWeather: undefined,
  weatherFetched: false,

  toast: null,

  setMessage: (v) => set({ message: v }),
  setMode: (v) => set({ mode: v }),
  setSeed: (v) => set({ seed: v }),

  showToast: (msg) => {
    set({ toast: msg });
    setTimeout(() => set({ toast: null }), 2000);
  },

  run: async () => {
    const { message, mode, seed } = get();
    const trimmed = message.trim();
    if (!trimmed) {
      set({ error: "请输入一句话描述你的想法" });
      return;
    }

    logInfo("GO页面", "开始请求推荐接口。", { message: trimmed, mode, seed });
    set({ loading: true, error: null });

    try {
      const res = await fetch("/api/recommend", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: trimmed, mode, seed }),
      });
      const json = (await res.json()) as RecommendResponse | RecommendError;
      if (!res.ok || json.ok !== true) {
        const err = "error" in json ? json.error : undefined;
        logError("GO页面", "推荐接口返回失败。", { status: res.status, err });
        set({ error: err ?? "请求失败", data: null, loading: false });
        return;
      }
      logInfo("GO页面", "推荐接口返回成功。", {
        count: json.items.length,
        meta: json.meta,
      });
      set({ data: json, loading: false });
    } catch (e) {
      logError("GO页面", "请求推荐接口时发生异常。", e);
      set({
        error: e instanceof Error ? e.message : "请求失败",
        data: null,
        loading: false,
      });
    }
  },

  fetchCurrentWeather: async (forceRefresh = false) => {
    set({ weatherLoading: true, weatherError: null });
    try {
      const query = forceRefresh ? "?fresh=1" : "";
      logInfo("GO页面", "开始请求天气接口。", { forceRefresh });
      const res = await fetch(`/api/weather${query}`, { method: "GET" });
      const json = (await res.json()) as WeatherApiResponse;
      if (!res.ok || !json.ok) {
        const err = json.error ?? "天气请求失败";
        set({ weatherError: err, weatherLoading: false, weatherFetched: true });
        logError("GO页面", "天气接口返回失败。", { status: res.status, err });
        return;
      }
      set({
        currentWeather: json.weather,
        weatherLoading: false,
        weatherFetched: true,
      });
      logInfo("GO页面", "天气接口返回成功。", { weather: json.weather });
    } catch (e) {
      set({
        weatherError: e instanceof Error ? e.message : "天气请求失败",
        weatherLoading: false,
        weatherFetched: true,
      });
      logError("GO页面", "请求天气接口时发生异常。", e);
    }
  },
}));

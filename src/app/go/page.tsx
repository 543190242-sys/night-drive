"use client";

import Image from "next/image";
import { useEffect, useMemo } from "react";
import type { KeyboardEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  ChevronUp,
  SendHorizonal,
  Shuffle,
  Sparkles,
} from "lucide-react";
import { PageTransition } from "@/components/PageTransition";
import { PlaceCard } from "@/components/PlaceCard";
import { useGoStore } from "@/lib/goStore";

const quickPrompts = [
  "想找个安静的地方发呆",
  "适合听歌的兜风路线",
  "想看夜景",
  "找个能喝东西的地方",
];

export default function GoPage() {
  const {
    message,
    setMessage,
    setMode,
    setSeed,
    loading,
    data,
    error,
    weatherLoading,
    weatherError,
    currentWeather,
    weatherFetched,
    toast,
    run,
    fetchCurrentWeather,
  } = useGoStore();

  const canSubmit = message.trim().length > 0 && !loading;

  const hasSearched = loading || data !== null || error !== null;
  const showHero = !hasSearched;

  const weatherText = useMemo(() => {
    const w = currentWeather?.weather || data?.weather?.weather;
    const t = currentWeather?.temperature ?? data?.weather?.temperature;
    if (!w && typeof t !== "number") return null;
    return [w, typeof t === "number" ? `${t}°C` : null].filter(Boolean).join(" · ");
  }, [currentWeather, data]);

  const weatherHint = useMemo(() => {
    const w = (currentWeather?.weather || data?.weather?.weather || "").trim();
    if (!w) return null;

    if (w.includes("雷")) return "可能有雷雨，尽量避免空旷地/水边，注意安全。";
    if (w.includes("雪")) return "可能有降雪/结冰，谨慎驾驶，注意路面湿滑。";
    if (w.includes("雾") || w.includes("霾")) return "能见度可能较低，注意减速慢行，打开雾灯。";
    if (w.includes("雨")) {
      if (w.includes("小雨")) return "当前小雨，短时可能持续；注意路滑，建议带伞。";
      if (w.includes("中雨") || w.includes("大雨") || w.includes("暴雨"))
        return "当前降雨较强，建议优先室内或就近停车，谨慎出行。";
      return "当前有降水，注意路滑，建议带伞。";
    }
    if (w.includes("晴")) return "天气较好，适合夜游；注意保暖。";
    if (w.includes("阴")) return "阴天体感可能偏凉，注意保暖。";
    return null;
  }, [currentWeather, data]);

  useEffect(() => {
    if (!weatherFetched) {
      void fetchCurrentWeather();
    }
  }, [weatherFetched, fetchCurrentWeather]);

  function handleMessageKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    void run();
  }

  function handleQuickPrompt(prompt: string) {
    setMessage(prompt);
    void run();
  }

  return (
    <PageTransition>
      <div className="page-container -mx-4">
        {showHero ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="relative h-[45vh] overflow-hidden"
          >
            <Image
              src="/hero-map.png"
              alt="夜游城市"
              fill
              priority
              sizes="100vw"
              className="object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-background/30 via-background/60 to-background" />
            <div className="relative flex h-full flex-col items-center justify-center px-6 text-center">
              <motion.h1
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="mb-2 font-display text-3xl font-bold gradient-neon-text"
              >
                夜游指南
              </motion.h1>
              <motion.p
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="text-sm text-foreground/70"
              >
                告诉我你的心情，AI 为你推荐夜间好去处
              </motion.p>
            </div>
          </motion.div>
        ) : null}

        <div
          className={
            hasSearched ? "px-4 pt-6" : "-mt-4 relative z-10 px-4"
          }
        >
          {hasSearched ? (
            <section className="glass-card mb-4 rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-medium text-foreground">当前天气</div>
                <button
                  type="button"
                  onClick={() => {
                    void fetchCurrentWeather(true);
                  }}
                  disabled={weatherLoading}
                  className="rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20 disabled:opacity-60"
                >
                  {weatherLoading ? "刷新中…" : "刷新天气"}
                </button>
              </div>
              <div className="mt-2 text-sm text-foreground/90">
                {weatherText ? weatherText : "暂无天气数据"}
                {currentWeather?.city ? ` · ${currentWeather.city}` : ""}
                {currentWeather?.windPower ? ` · 风力${currentWeather.windPower}` : ""}
              </div>
              {weatherHint ? (
                <div className="mt-1.5 text-xs text-muted-foreground">{weatherHint}</div>
              ) : null}
              {weatherError ? (
                <div className="mt-2 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-200">
                  {weatherError}
                </div>
              ) : null}
            </section>
          ) : null}

          {hasSearched ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mb-4 flex items-center gap-2"
            >
              <Sparkles size={16} className="animate-neon-pulse text-neon-yellow" />
              <span className="text-xs text-muted-foreground">AI 为你推荐了以下地点</span>
            </motion.div>
          ) : null}

          <div className="glass-card flex items-center gap-2 px-3 py-2">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleMessageKeyDown}
              rows={1}
              placeholder="说说你想去什么样的地方..."
              className="max-h-32 min-h-[2.25rem] flex-1 resize-none bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
            <button
              type="button"
              aria-label="发送推荐请求"
              onClick={() => {
                void run();
              }}
              disabled={!canSubmit}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/20 text-primary transition-colors hover:bg-primary/30 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <SendHorizonal size={16} />
            </button>
          </div>

          {!hasSearched ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
              className="mt-3 flex flex-wrap gap-2"
            >
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleQuickPrompt(prompt)}
                  className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs text-primary transition-colors hover:bg-primary/10"
                >
                  {prompt}
                </button>
              ))}
            </motion.div>
          ) : null}

          {error ? (
            <div className="mt-3 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              {error}
            </div>
          ) : null}
        </div>

        <AnimatePresence>
          {loading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center py-16"
            >
              <div className="relative h-12 w-12">
                <div className="absolute inset-0 rounded-full border-2 border-primary/20" />
                <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-primary" />
              </div>
              <p className="mt-4 animate-neon-pulse text-sm text-muted-foreground">
                AI 正在为你寻找最佳去处...
              </p>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {!loading && data?.items?.length ? (
          <div className="space-y-3 px-4 pb-4 pt-2">
            {data.meta.fallbackReasons.length > 0 ? (
              <div className="rounded-2xl border border-[hsl(50_100%_55%/0.35)] bg-[hsl(50_100%_55%/0.08)] px-3 py-2 text-sm text-[hsl(50_100%_70%)]">
                当前使用降级链路：{data.meta.fallbackReasons.join("；")}
              </div>
            ) : null}
            {data.items.map((item, i) => (
              <PlaceCard
                key={item.id}
                item={item}
                index={i}
                detailHref={`/detail/${encodeURIComponent(item.id)}`}
                navigationHref={`https://uri.amap.com/navigation?to=${item.longitude},${item.latitude},${encodeURIComponent(
                  item.name,
                )}&mode=car&src=night-drive`}
              />
            ))}

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
              className="flex gap-2 pt-2"
            >
              <button
                type="button"
                className="btn-neon flex-1"
                onClick={() => {
                  setSeed(Date.now());
                  void run();
                }}
              >
                <Shuffle size={14} /> 换一批
              </button>
              <button
                type="button"
                className="btn-neon-magenta flex-1"
                onClick={() => {
                  setMode("nearer");
                  setSeed(Date.now());
                  void run();
                }}
              >
                <ChevronDown size={14} /> 更近
              </button>
              <button
                type="button"
                className="btn-neon-magenta flex-1"
                onClick={() => {
                  setMode("farther");
                  setSeed(Date.now());
                  void run();
                }}
              >
                <ChevronUp size={14} /> 更远
              </button>
            </motion.div>
          </div>
        ) : null}
      </div>

      {toast ? (
        <div className="fixed bottom-24 left-1/2 z-50 max-w-[min(90vw,24rem)] -translate-x-1/2 rounded-full border border-primary/30 bg-card/95 px-4 py-2 text-center text-xs font-medium text-foreground shadow-[0_8px_32px_hsl(230_25%_4%/0.5)] backdrop-blur-md">
          {toast}
        </div>
      ) : null}
    </PageTransition>
  );
}

import { NextResponse } from "next/server";
import { haversineKm, estimateDriveMinutes } from "@/lib/geo";
import { generateTagsFromMessage } from "@/lib/ai";
import { logError, logInfo, logWarn } from "@/lib/logger";
import { MOCK_POIS } from "@/lib/poi";
import { assignReasonsAcrossItems } from "@/lib/reason";
import { inferTagsFromMessage } from "@/lib/tags";
import { vectorSearch } from "@/lib/vector";
import { getWeather } from "@/lib/weather";
import type { RecommendRequest, RecommendResponse } from "./types";

export async function POST(req: Request) {
  logInfo("推荐接口", "收到 /api/recommend 请求。");
  const body = (await req.json().catch(() => null)) as RecommendRequest | null;
  const message = body?.message?.trim();
  if (!message) {
    logWarn("推荐接口", "请求缺少 message 字段。", { body });
    return NextResponse.json({ ok: false, error: "Missing `message`" }, { status: 400 });
  }

  const mode = body?.mode ?? "default";
  const userLocation = body?.userLocation ?? { lat: 31.2304, lng: 121.4737 };
  const fallbackReasons: string[] = [];

  try {
    logInfo("推荐接口", "开始执行模块3推荐链路。", {
      message,
      mode,
      userLocation,
    });

    const weather = await getWeather();
    if (weather.source === "fallback") {
      fallbackReasons.push("天气接口不可用，已使用默认天气");
    }

    const ai = await generateTagsFromMessage({
      message,
      weather: weather.weather,
    });
    if (ai.source === "fallback") {
      fallbackReasons.push("DeepSeek 不可用，已使用规则标签");
    }

    const tags = ai.tags.length > 0 ? ai.tags : inferTagsFromMessage(message);

    const vectorResult = await vectorSearch({
      query: message,
      tags,
      weather,
      userLocation,
      mode,
      limit: 10,
    });
    if (vectorResult.source === "mock") {
      fallbackReasons.push("Supabase 未连通，已使用本地 POI");
    }

    const picks = ensureThreeItems(vectorResult.items, userLocation).slice(0, 3);
    const itemInputs = picks.map((poi) => {
      const distanceKm = haversineKm(userLocation, {
        lat: poi.latitude,
        lng: poi.longitude,
      });
      const matchedTags = tags.filter((tag) => poi.tags.includes(tag));

      return {
        poi,
        distanceKm,
        matchedTags,
        weather,
        intent: ai.intent,
      };
    });
    const assignedReasons = assignReasonsAcrossItems(itemInputs);

    const items = itemInputs.map((input, index) => {
      const { poi, distanceKm } = input;

      return {
        id: poi.id,
        name: poi.name,
        address: poi.address,
        latitude: poi.latitude,
        longitude: poi.longitude,
        distanceKm: Number(distanceKm.toFixed(1)),
        driveMinutes: estimateDriveMinutes(distanceKm),
        reasons: assignedReasons[index],
        tags: poi.tags,
        source: poi.source,
      };
    });

    logInfo("推荐接口", "模块3推荐完成，准备返回结果。", {
      count: items.length,
      tagSource: ai.source,
      poiSource: vectorResult.source,
      weatherSource: weather.source,
    });

    const payload: RecommendResponse = {
      ok: true,
      items,
      weather: {
        weather: weather.weather,
        temperature: weather.temperature,
        city: weather.city,
      },
      meta: {
        tagSource: ai.source,
        poiSource: vectorResult.source,
        weatherSource: weather.source,
        fallbackReasons,
      },
    };

    return NextResponse.json(payload);
  } catch (error) {
    logError("推荐接口", "模块3推荐链路执行失败。", error);
    return NextResponse.json(
      { ok: false, error: "推荐模块执行失败，请查看服务端中文日志。" },
      { status: 500 },
    );
  }
}

function ensureThreeItems(
  items: typeof MOCK_POIS,
  userLocation: { lat: number; lng: number },
) {
  if (items.length >= 3) return items;

  const existingIds = new Set(items.map((item) => item.id));
  const supplements = MOCK_POIS.filter((poi) => !existingIds.has(poi.id)).sort(
    (a, b) =>
      haversineKm(userLocation, { lat: a.latitude, lng: a.longitude }) -
      haversineKm(userLocation, { lat: b.latitude, lng: b.longitude }),
  );

  return [...items, ...supplements];
}

import { NextResponse } from "next/server";
import { logError, logInfo } from "@/lib/logger";
import { getWeather } from "@/lib/weather";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const city = searchParams.get("city") || undefined;
  const disableCache = searchParams.get("fresh") === "1";

  logInfo("天气接口", "收到 /api/weather 请求。", {
    city,
    disableCache,
  });

  try {
    const weather = await getWeather({
      city,
      disableCache,
      requestTag: "api-weather",
    });

    return NextResponse.json({
      ok: true,
      weather,
      ts: Date.now(),
    });
  } catch (error) {
    logError("天气接口", "天气接口执行失败。", error);
    return NextResponse.json(
      { ok: false, error: "天气模块执行失败，请查看服务端中文日志。" },
      { status: 500 },
    );
  }
}


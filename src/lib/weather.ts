import axios from "axios";
import { logError, logInfo, logWarn } from "@/lib/logger";

export type WeatherInfo = {
  weather?: string;
  temperature?: number;
  windPower?: string;
  city?: string;
  adcode?: string;
  source: "amap" | "fallback";
};

export type GetWeatherOptions = {
  city?: string;
  disableCache?: boolean;
  requestTag?: string;
};

type WeatherCache = {
  key: string;
  expiresAt: number;
  value: WeatherInfo;
};

let weatherCache: WeatherCache | null = null;

const WEATHER_CACHE_TTL_MS = 5 * 60 * 1000;

export async function getWeather(options: GetWeatherOptions = {}): Promise<WeatherInfo> {
  const apiKey = process.env.AMAP_WEATHER_API_KEY?.trim();
  const city = options.city?.trim() || process.env.AMAP_WEATHER_CITY?.trim() || "310000";
  const cacheKey = city;
  const now = Date.now();

  if (!options.disableCache && weatherCache && weatherCache.key === cacheKey && weatherCache.expiresAt > now) {
    logInfo("天气模块", "命中天气缓存，直接返回。", {
      city,
      requestTag: options.requestTag,
      expiresAt: new Date(weatherCache.expiresAt).toISOString(),
    });
    return weatherCache.value;
  }

  if (!apiKey) {
    logWarn("天气模块", "未配置高德天气 API Key，返回默认天气。", { city });
    return { source: "fallback" };
  }

  try {
    logInfo("天气模块", "开始调用高德天气接口。", {
      city,
      requestTag: options.requestTag,
    });

    const response = await axios.get("https://restapi.amap.com/v3/weather/weatherInfo", {
      params: {
        key: apiKey,
        city,
        extensions: "base",
      },
      timeout: 15000,
    });

    if (response.data?.status !== "1") {
      logWarn("天气模块", "高德天气返回失败状态，使用默认天气。", {
        city,
        status: response.data?.status,
        info: response.data?.info,
        infocode: response.data?.infocode,
      });
      return { source: "fallback" };
    }

    const live = response.data?.lives?.[0];
    if (!live) {
      logWarn("天气模块", "高德天气返回为空，使用默认天气。", {
        response: response.data,
      });
      return { source: "fallback" };
    }

    const weather = {
      weather: live.weather as string | undefined,
      temperature: live.temperature_float
        ? Number(live.temperature_float)
        : live.temperature
          ? Number(live.temperature)
          : undefined,
      windPower: live.windpower as string | undefined,
      city: live.city as string | undefined,
      adcode: live.adcode as string | undefined,
      source: "amap" as const,
    };

    logInfo("天气模块", "高德天气获取成功。", weather);
    weatherCache = {
      key: cacheKey,
      expiresAt: now + WEATHER_CACHE_TTL_MS,
      value: weather,
    };
    return weather;
  } catch (error) {
    logError("天气模块", "高德天气调用失败，返回默认天气。", error);
    return { source: "fallback" };
  }
}

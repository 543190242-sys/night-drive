export type RecommendRequest = {
  message: string;
  mode?: "default" | "nearer" | "farther";
  seed?: number;
  userLocation?: { lat: number; lng: number };
};

export type RecommendItem = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  driveMinutes: number;
  reasons: string[];
  tags: string[];
  source?: string;
  /** 地图标记样式：收藏为心形高亮，打卡为对勾高亮 */
  markerKind?: "recommend" | "favorite" | "checkin";
};

export type RecommendResponse = {
  ok: true;
  items: RecommendItem[];
  weather?: { weather?: string; temperature?: number; city?: string };
  meta: {
    tagSource: "deepseek" | "fallback";
    poiSource: "supabase" | "mock";
    weatherSource: "amap" | "fallback";
    fallbackReasons: string[];
  };
};

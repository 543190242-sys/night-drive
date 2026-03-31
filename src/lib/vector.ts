import { haversineKm } from "@/lib/geo";
import { logError, logInfo, logWarn } from "@/lib/logger";
import { MOCK_POIS, type Poi } from "@/lib/poi";
import { getPoiTableName, getSupabaseServerClient } from "@/lib/supabase";
import type { WeatherInfo } from "@/lib/weather";

export type PoiCandidate = Poi;

type PoiRow = Record<string, unknown> & {
  embedding?: unknown;
};

export type VectorSearchInput = {
  query: string;
  tags: string[];
  weather?: WeatherInfo;
  userLocation: { lat: number; lng: number };
  mode?: "default" | "nearer" | "farther";
  limit?: number;
};

export type VectorSearchResult = {
  items: PoiCandidate[];
  source: "supabase" | "mock";
};

type RankedPoi = {
  poi: PoiCandidate;
  distanceKm: number;
  matchedTags: string[];
  semanticScore: number;
  totalScore: number;
};

const DEFAULT_EMBEDDING_DIM = 64;
const DIVERSE_POOL_SIZE = 10;
const DIVERSITY_PENALTY = 18;
const HIGH_SIMILARITY_THRESHOLD = 0.72;
const HIGH_SIMILARITY_EXTRA_PENALTY = 8;

export async function vectorSearch(
  input: VectorSearchInput,
): Promise<VectorSearchResult> {
  const limit = input.limit ?? 10;
  const queryText = buildQueryText(input);
  const queryEmbedding = generateEmbedding(queryText);

  logInfo("向量搜索", "已生成查询 embedding，准备检索候选 POI。", {
    query: input.query,
    tags: input.tags,
    mode: input.mode,
    limit,
    dim: queryEmbedding.length,
  });

  const databasePois = await getPoisFromSupabase();
  if (databasePois.length > 0) {
    const ranked = rerankWithDiversity(
      rankPois(databasePois, input, queryEmbedding),
      limit,
    );
    logInfo("向量搜索", "已使用 Supabase POI 完成向量检索。", {
      count: ranked.length,
    });
    return { items: ranked.map((item) => item.poi), source: "supabase" };
  }

  logWarn("向量搜索", "数据库无可用 POI，回退到本地 MOCK 向量检索。");
  return {
    items: rerankWithDiversity(rankPois(MOCK_POIS, input, queryEmbedding), limit).map(
      (item) => item.poi,
    ),
    source: "mock",
  };
}

async function getPoisFromSupabase(): Promise<PoiCandidate[]> {
  const client = getSupabaseServerClient();
  if (!client) return [];

  const table = getPoiTableName();

  try {
    logInfo("向量搜索", "开始从 Supabase 读取 POI 与 embedding 字段。", {
      table,
    });
    const { data, error } = await client
      .from(table)
      .select(
        "id,name,address,latitude,longitude,city,tags,parking,night_view,quiet_level,weather_fit,rating,source,embedding",
      )
      .limit(200);

    if (error) {
      logWarn("向量搜索", "Supabase 读取 POI 失败，改用本地数据。", error);
      return [];
    }

    const pois = (data ?? [])
      .map((row) => normalizePoiRow(row as PoiRow))
      .filter((item): item is PoiCandidate => item !== null);

    logInfo("向量搜索", "Supabase POI 读取完成。", { count: pois.length });
    return pois;
  } catch (error) {
    logError("向量搜索", "Supabase 检索异常，改用本地数据。", error);
    return [];
  }
}

function normalizePoiRow(row: PoiRow): PoiCandidate | null {
  const id = stringifyIdentifier(row.id);
  const name = stringify(row.name);
  const address = stringify(row.address);
  const latitude = toNumber(row.latitude);
  const longitude = toNumber(row.longitude);

  if (!id || !name || !address || latitude === null || longitude === null) {
    return null;
  }

  const embedding = normalizeEmbedding(row.embedding);
  const poi: PoiCandidate = {
    id,
    name,
    address,
    latitude,
    longitude,
    city: stringify(row.city),
    tags: normalizeStringArray(row.tags),
    parking: Boolean(row.parking),
    night_view: Boolean(row.night_view),
    quiet_level: toNumber(row.quiet_level) ?? undefined,
    weather_fit: normalizeStringArray(row.weather_fit),
    rating: toNumber(row.rating) ?? undefined,
    source: stringify(row.source) || "supabase",
  };

  return attachEmbedding(poi, embedding);
}

function rankPois(
  pois: PoiCandidate[],
  input: VectorSearchInput,
  queryEmbedding: number[],
) {
  return [...pois]
    .map((poi) => {
      const distanceKm = haversineKm(input.userLocation, {
        lat: poi.latitude,
        lng: poi.longitude,
      });
      const matchedTags = input.tags.filter((tag) => poi.tags.includes(tag));
      const weatherFit = input.weather?.weather
        ? poi.weather_fit?.includes(input.weather.weather)
        : false;
      const poiEmbedding = getPoiEmbedding(poi);
      const semanticScore = cosineSimilarity(queryEmbedding, poiEmbedding);

      let totalScore = semanticScore * 100;
      totalScore += matchedTags.length * 12;
      if (poi.parking && input.tags.includes("停车")) totalScore += 5;
      if (poi.night_view && input.tags.includes("夜景")) totalScore += 5;
      if ((poi.quiet_level ?? 0) >= 4 && input.tags.includes("安静")) totalScore += 5;
      if (weatherFit) totalScore += 4;
      if (typeof poi.rating === "number") totalScore += poi.rating;
      totalScore -= distanceKm * 0.6;

      if (input.mode === "nearer") totalScore -= distanceKm * 2.2;
      if (input.mode === "farther") totalScore += distanceKm * 1.2;

      return {
        poi,
        distanceKm,
        matchedTags,
        semanticScore,
        totalScore,
      } satisfies RankedPoi;
    })
    .sort((a, b) => {
      if (input.mode === "nearer") {
        return a.distanceKm - b.distanceKm || b.semanticScore - a.semanticScore;
      }

      if (input.mode === "farther") {
        return b.distanceKm - a.distanceKm || b.semanticScore - a.semanticScore;
      }

      return (
        b.totalScore - a.totalScore ||
        b.semanticScore - a.semanticScore ||
        a.distanceKm - b.distanceKm
      );
    });
}

function rerankWithDiversity(ranked: RankedPoi[], limit: number) {
  const topPool = ranked.slice(0, Math.max(limit, DIVERSE_POOL_SIZE));
  const remaining = [...topPool];
  const selected: RankedPoi[] = [];

  while (selected.length < limit && remaining.length > 0) {
    if (selected.length === 0) {
      selected.push(remaining.shift()!);
      continue;
    }

    let bestIndex = 0;
    let bestScore = Number.NEGATIVE_INFINITY;

    for (const [index, candidate] of remaining.entries()) {
      const maxSimilarity = Math.max(
        ...selected.map((item) => computePoiSimilarity(candidate, item)),
      );
      let diverseScore = candidate.totalScore - maxSimilarity * DIVERSITY_PENALTY;

      if (maxSimilarity > HIGH_SIMILARITY_THRESHOLD) {
        diverseScore -= HIGH_SIMILARITY_EXTRA_PENALTY;
      }

      if (diverseScore > bestScore) {
        bestScore = diverseScore;
        bestIndex = index;
      }
    }

    selected.push(remaining.splice(bestIndex, 1)[0]);
  }

  if (selected.length >= limit) return selected;
  return [...selected, ...remaining].slice(0, limit);
}

function computePoiSimilarity(left: RankedPoi, right: RankedPoi) {
  const tagOverlap = computeJaccard(left.poi.tags, right.poi.tags);
  const semanticSimilarity = cosineSimilarity(
    getPoiEmbedding(left.poi),
    getPoiEmbedding(right.poi),
  );
  const spatialSimilarity =
    1 -
    Math.min(
      haversineKm(
        { lat: left.poi.latitude, lng: left.poi.longitude },
        { lat: right.poi.latitude, lng: right.poi.longitude },
      ) / 10,
      1,
    );
  const attributeSimilarity = computeAttributeSimilarity(left.poi, right.poi);

  return (
    tagOverlap * 0.45 +
    semanticSimilarity * 0.3 +
    spatialSimilarity * 0.15 +
    attributeSimilarity * 0.1
  );
}

function computeJaccard(left: string[], right: string[]) {
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  const union = new Set([...leftSet, ...rightSet]);
  if (union.size === 0) return 0;

  let intersectionCount = 0;
  for (const value of leftSet) {
    if (rightSet.has(value)) intersectionCount += 1;
  }

  return intersectionCount / union.size;
}

function computeAttributeSimilarity(left: PoiCandidate, right: PoiCandidate) {
  const checks = [
    Number(Boolean(left.parking) === Boolean(right.parking)),
    Number(Boolean(left.night_view) === Boolean(right.night_view)),
    Number(bucketQuietLevel(left.quiet_level) === bucketQuietLevel(right.quiet_level)),
    computeJaccard(left.weather_fit ?? [], right.weather_fit ?? []),
  ];

  return checks.reduce((sum, value) => sum + value, 0) / checks.length;
}

function bucketQuietLevel(value?: number) {
  if (typeof value !== "number") return "unknown";
  if (value >= 5) return "high";
  if (value >= 3) return "mid";
  return "low";
}

function buildQueryText(input: VectorSearchInput) {
  return [
    input.query,
    input.tags.join(" "),
    input.weather?.weather ? `天气 ${input.weather.weather}` : "",
  ]
    .filter(Boolean)
    .join(" | ");
}

function buildPoiText(poi: PoiCandidate) {
  return [
    poi.name,
    poi.address,
    poi.city,
    poi.tags.join(" "),
    poi.parking ? "停车方便" : "",
    poi.night_view ? "夜景" : "",
    typeof poi.quiet_level === "number" ? `安静等级 ${poi.quiet_level}` : "",
    poi.weather_fit?.join(" "),
  ]
    .filter(Boolean)
    .join(" | ");
}

function generateEmbedding(text: string, dim = DEFAULT_EMBEDDING_DIM) {
  const vector = new Array<number>(dim).fill(0);
  const tokens = tokenize(text);

  if (tokens.length === 0) return vector;

  for (const token of tokens) {
    const index = Math.abs(hashString(token)) % dim;
    const sign = hashString(`${token}:sign`) % 2 === 0 ? 1 : -1;
    vector[index] += sign;
  }

  return normalizeVector(vector);
}

function tokenize(text: string) {
  const normalized = text.toLowerCase().trim();
  const coarseTokens = normalized
    .split(/[\s,.;:!?，。；：、|/\\()\[\]{}"-]+/g)
    .map((item) => item.trim())
    .filter(Boolean);

  const charTokens = normalized
    .replace(/\s+/g, "")
    .split("")
    .filter(Boolean);

  const bigrams: string[] = [];
  for (let index = 0; index < charTokens.length - 1; index += 1) {
    bigrams.push(`${charTokens[index]}${charTokens[index + 1]}`);
  }

  return [...coarseTokens, ...charTokens, ...bigrams];
}

function hashString(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash;
}

function normalizeVector(vector: number[]) {
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  if (!magnitude) return vector;
  return vector.map((value) => value / magnitude);
}

function cosineSimilarity(a: number[], b: number[]) {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;

  let dot = 0;
  let aNorm = 0;
  let bNorm = 0;

  for (let index = 0; index < len; index += 1) {
    dot += a[index] * b[index];
    aNorm += a[index] * a[index];
    bNorm += b[index] * b[index];
  }

  if (!aNorm || !bNorm) return 0;
  return dot / Math.sqrt(aNorm * bNorm);
}

function getPoiEmbedding(poi: PoiCandidate) {
  const cached = Reflect.get(poi, "__embedding") as number[] | undefined;
  if (cached) return cached;

  const embedding = generateEmbedding(buildPoiText(poi));
  Reflect.set(poi, "__embedding", embedding);
  return embedding;
}

function attachEmbedding(poi: PoiCandidate, embedding?: number[]) {
  if (!embedding || embedding.length === 0) {
    return poi;
  }

  Reflect.set(poi, "__embedding", normalizeVector(embedding));
  return poi;
}

function normalizeEmbedding(value: unknown) {
  if (Array.isArray(value)) {
    return value
      .map((item) => toNumber(item))
      .filter((item): item is number => item !== null);
  }

  if (typeof value === "string" && value.trim()) {
    const raw = value.trim();
    const content = raw.startsWith("[") ? raw : `[${raw.replace(/[()]/g, "")}]`;

    try {
      const parsed = JSON.parse(content) as unknown[];
      return parsed
        .map((item) => toNumber(item))
        .filter((item): item is number => item !== null);
    } catch {
      logWarn("向量搜索", "embedding 字段解析失败，将回退为本地描述向量。", {
        preview: raw.slice(0, 80),
      });
      return undefined;
    }
  }

  return undefined;
}

function stringify(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function stringifyIdentifier(value: unknown) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function toNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function normalizeStringArray(value: unknown) {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  if (typeof value === "string" && value.trim()) {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
}

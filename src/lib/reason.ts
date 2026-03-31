import { logInfo } from "@/lib/logger";
import type { PoiCandidate } from "@/lib/vector";
import type { WeatherInfo } from "@/lib/weather";

type BuildReasonsInput = {
  poi: PoiCandidate;
  weather: WeatherInfo;
  distanceKm: number;
  matchedTags: string[];
  intent?: string;
};

type ReasonCategory =
  | "distance"
  | "scene"
  | "convenience"
  | "weather"
  | "preference";

type ReasonCandidate = {
  key: string;
  category: ReasonCategory;
  priority: number;
  templates: string[];
};

const MAX_REASONS = 3;
const CARD_CATEGORY_PRIORITIES: ReasonCategory[][] = [
  ["distance", "scene", "convenience", "weather", "preference"],
  ["scene", "distance", "preference", "convenience", "weather"],
  ["convenience", "preference", "weather", "scene", "distance"],
];

export function buildReasons(input: BuildReasonsInput) {
  const candidates = buildReasonCandidates(input);
  const result = candidates
    .sort((left, right) => right.priority - left.priority)
    .slice(0, MAX_REASONS)
    .map((candidate, index) => renderReason(candidate, index, input.poi.id));

  logInfo("推荐理由", "已生成单点推荐理由。", {
    poiId: input.poi.id,
    reasons: result,
  });

  return result;
}

export function assignReasonsAcrossItems(inputs: BuildReasonsInput[]) {
  const usedKeys = new Set<string>();
  const reasonSets = inputs.map((input, cardIndex) =>
    assignReasonsForCard(buildReasonCandidates(input), cardIndex, input.poi.id, usedKeys),
  );

  const results = inputs.map((input, index) => {
    const reasons = reasonSets[index];
    logInfo("推荐理由", "已生成全局去重推荐理由。", {
      poiId: input.poi.id,
      cardIndex: index,
      reasons,
    });
    return reasons;
  });

  return results;
}

function assignReasonsForCard(
  candidates: ReasonCandidate[],
  cardIndex: number,
  poiId: string,
  usedKeys: Set<string>,
) {
  const priorities =
    CARD_CATEGORY_PRIORITIES[cardIndex] ??
    CARD_CATEGORY_PRIORITIES[CARD_CATEGORY_PRIORITIES.length - 1];
  const selected: ReasonCandidate[] = [];
  const usedCategories = new Set<ReasonCategory>();

  for (const category of priorities) {
    if (selected.length >= MAX_REASONS) break;
    const candidate = pickCandidate(candidates, category, usedKeys, usedCategories);
    if (!candidate) continue;
    selected.push(candidate);
    usedCategories.add(candidate.category);
    usedKeys.add(candidate.key);
  }

  fillReasons(selected, candidates, usedKeys, usedCategories, false);
  fillReasons(selected, candidates, usedKeys, usedCategories, true);

  return selected
    .slice(0, MAX_REASONS)
    .map((candidate, index) => renderReason(candidate, cardIndex + index, poiId));
}

function fillReasons(
  selected: ReasonCandidate[],
  candidates: ReasonCandidate[],
  usedKeys: Set<string>,
  usedCategories: Set<ReasonCategory>,
  allowUsedKeys: boolean,
) {
  for (const candidate of candidates) {
    if (selected.length >= MAX_REASONS) return;
    if (selected.some((item) => item.key === candidate.key)) continue;
    if (!allowUsedKeys && usedKeys.has(candidate.key)) continue;
    if (usedCategories.has(candidate.category)) continue;
    selected.push(candidate);
    usedCategories.add(candidate.category);
    usedKeys.add(candidate.key);
  }
}

function pickCandidate(
  candidates: ReasonCandidate[],
  category: ReasonCategory,
  usedKeys: Set<string>,
  usedCategories: Set<ReasonCategory>,
) {
  return candidates.find(
    (candidate) =>
      candidate.category === category &&
      !usedKeys.has(candidate.key) &&
      !usedCategories.has(candidate.category),
  );
}

function buildReasonCandidates(input: BuildReasonsInput) {
  const candidates: ReasonCandidate[] = [];

  pushDistanceCandidates(candidates, input.distanceKm);
  pushSceneCandidates(candidates, input.poi);
  pushWeatherCandidates(candidates, input.poi, input.weather);
  pushMatchedTagCandidates(candidates, input.matchedTags);
  pushIntentCandidate(candidates, input.intent);
  pushRatingCandidate(candidates, input.poi);
  pushFallbackCandidate(candidates, input.poi);

  return dedupeCandidates(candidates);
}

function pushDistanceCandidates(candidates: ReasonCandidate[], distanceKm: number) {
  if (distanceKm <= 3) {
    addCandidate(candidates, {
      key: "distance_near",
      category: "distance",
      priority: 95,
      templates: ["离你更近，适合现在就出发", "路程更短，今晚去更轻松"],
    });
    return;
  }

  if (distanceKm <= 8) {
    addCandidate(candidates, {
      key: "distance_mid",
      category: "distance",
      priority: 84,
      templates: ["距离不算远，开一会儿就能到", "车程适中，适合今晚轻松跑一趟"],
    });
    return;
  }

  if (distanceKm <= 20) {
    addCandidate(candidates, {
      key: "distance_drive",
      category: "distance",
      priority: 72,
      templates: ["更适合边开边放空，夜里兜一圈再停下", "路程稍长一点，适合专门出去转转"],
    });
    return;
  }

  addCandidate(candidates, {
    key: "distance_far",
    category: "distance",
    priority: 62,
    templates: ["稍远一些，更适合专门出去放空一趟", "目的地更远，适合作为今晚的长一点行程"],
  });
}

function pushSceneCandidates(candidates: ReasonCandidate[], poi: PoiCandidate) {
  if (poi.night_view) {
    addCandidate(candidates, {
      key: "night_view",
      category: "scene",
      priority: 90,
      templates: ["夜景表现更强，适合停车看看风景", "更偏夜景氛围，适合放空兜风"],
    });
  }

  if ((poi.quiet_level ?? 0) >= 5) {
    addCandidate(candidates, {
      key: "quiet_high",
      category: "scene",
      priority: 87,
      templates: ["整体更安静，适合一个人待会儿", "环境更偏安静，适合避开嘈杂"],
    });
  } else if ((poi.quiet_level ?? 0) >= 4) {
    addCandidate(candidates, {
      key: "quiet_mid",
      category: "scene",
      priority: 78,
      templates: ["氛围比较安静，适合短暂停留放空", "整体没那么嘈杂，更适合安静待一会儿"],
    });
  }

  if (poi.tags.includes("适合听歌")) {
    addCandidate(candidates, {
      key: "music_vibe",
      category: "scene",
      priority: 76,
      templates: ["更适合在车里听歌放松，氛围感不错", "适合边停车边听歌，夜晚气氛会更对味"],
    });
  }

  if (poi.tags.includes("散步")) {
    addCandidate(candidates, {
      key: "walk_after_parking",
      category: "scene",
      priority: 71,
      templates: ["停好车后还能顺便散散步", "到了以后不只是停车，也适合下来走一走"],
    });
  }

  if (poi.tags.includes("喝东西")) {
    addCandidate(candidates, {
      key: "drink_stop",
      category: "scene",
      priority: 68,
      templates: ["附近有吃喝落点，适合慢慢待一会儿", "更像一个能顺手补给、慢慢停留的点位"],
    });
  }

  if (poi.tags.includes("拍照")) {
    addCandidate(candidates, {
      key: "photo_scene",
      category: "scene",
      priority: 69,
      templates: ["夜间视觉元素比较好，适合拍照记录", "画面感更强，适合顺手拍点夜景照片"],
    });
  }

  if (poi.tags.includes("兜风")) {
    addCandidate(candidates, {
      key: "drive_route",
      category: "scene",
      priority: 73,
      templates: ["路线感更强，比较适合开车兜风", "更适合边开边逛，把路程本身也当成体验"],
    });
  }
}

function pushWeatherCandidates(
  candidates: ReasonCandidate[],
  poi: PoiCandidate,
  weather: WeatherInfo,
) {
  const weatherText = weather.weather?.trim();
  if (!weatherText) return;

  if (poi.weather_fit?.includes(weatherText)) {
    addCandidate(candidates, {
      key: `weather_fit_${weatherText}`,
      category: "weather",
      priority: 66,
      templates: [
        `当前${weatherText}天气和这个地点比较匹配`,
        `这会儿是${weatherText}，这个点位会更合适一些`,
      ],
    });
    return;
  }

  if (weatherText.includes("雨") && poi.parking) {
    addCandidate(candidates, {
      key: "weather_rain_parking",
      category: "weather",
      priority: 64,
      templates: ["下雨天也更方便停靠，不用走太多路", "碰上雨天更省心，停车后移动距离更短"],
    });
    return;
  }

  if ((weatherText.includes("晴") || weatherText.includes("多云")) && poi.night_view) {
    addCandidate(candidates, {
      key: "weather_clear_nightview",
      category: "weather",
      priority: 62,
      templates: ["这会儿天气不错，更能衬出夜景效果", "天气条件更利于看夜景，整体观感会更好"],
    });
    return;
  }

  if ((weatherText.includes("雾") || weatherText.includes("霾")) && (poi.quiet_level ?? 0) >= 4) {
    addCandidate(candidates, {
      key: "weather_low_visibility_quiet",
      category: "weather",
      priority: 58,
      templates: ["这种天气更适合找个安静点位短暂停留", "能见度一般时，这种安静点位更适合停一停"],
    });
  }
}

function pushMatchedTagCandidates(candidates: ReasonCandidate[], matchedTags: string[]) {
  for (const [index, tag] of matchedTags.entries()) {
    addCandidate(candidates, {
      key: `tag_match_${tag}`,
      category: "preference",
      priority: 60 - index,
      templates: [`更贴近你这次想找的“${tag}”感觉`, `你提到的“${tag}”需求，这里会更对路`],
    });
  }
}

function pushIntentCandidate(candidates: ReasonCandidate[], intent?: string) {
  const normalizedIntent = intent?.trim();
  if (!normalizedIntent) return;

  addCandidate(candidates, {
    key: "intent_match",
    category: "preference",
    priority: 52,
    templates: [
      `整体比较贴合你这次“${normalizedIntent}”的需求`,
      `从整体气质上看，更接近你这次想要的“${normalizedIntent}”`,
    ],
  });
}

function pushRatingCandidate(candidates: ReasonCandidate[], poi: PoiCandidate) {
  if ((poi.rating ?? 0) >= 4.8) {
    addCandidate(candidates, {
      key: "rating_high",
      category: "preference",
      priority: 55,
      templates: ["综合评分很高，通常不容易踩雷", "整体口碑更稳，作为夜游落点更放心"],
    });
    return;
  }

  if ((poi.rating ?? 0) >= 4.5) {
    addCandidate(candidates, {
      key: "rating_good",
      category: "preference",
      priority: 49,
      templates: ["综合口碑不错，作为夜游落点比较稳妥", "综合评价不差，适合当成今晚的保守优选"],
    });
  }
}

function pushFallbackCandidate(candidates: ReasonCandidate[], poi: PoiCandidate) {
  if (poi.parking) {
    addCandidate(candidates, {
      key: "parking_easy",
      category: "convenience",
      priority: 85,
      templates: ["停车条件更友好，到点更省心", "停车更方便，适合短暂停留"],
    });
  }

  if (poi.tags.length > 0) {
    addCandidate(candidates, {
      key: `tag_cover_${poi.tags.slice(0, 2).join("_")}`,
      category: "preference",
      priority: 45,
      templates: [
        `地点标签覆盖了${poi.tags.slice(0, 2).join("、")}等偏好`,
        `从标签看，这里更偏向${poi.tags.slice(0, 2).join("、")}这类体验`,
      ],
    });
  }

  addCandidate(candidates, {
    key: "general_fallback",
    category: "preference",
    priority: 30,
    templates: ["这个点位整体比较适合当晚临时出发", "作为今晚临时起意的落点，它会更稳妥一些"],
  });
}

function dedupeCandidates(candidates: ReasonCandidate[]) {
  const result: ReasonCandidate[] = [];
  const seen = new Set<string>();

  for (const candidate of candidates.sort((left, right) => right.priority - left.priority)) {
    if (seen.has(candidate.key)) continue;
    seen.add(candidate.key);
    result.push(candidate);
  }

  return result;
}

function renderReason(candidate: ReasonCandidate, seed: number, poiId: string) {
  const templates = candidate.templates;
  if (templates.length === 1) return templates[0];

  const index = Math.abs(hashString(`${poiId}:${candidate.key}:${seed}`)) % templates.length;
  return templates[index];
}

function addCandidate(candidates: ReasonCandidate[], candidate: ReasonCandidate) {
  candidates.push(candidate);
}

function hashString(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return hash;
}

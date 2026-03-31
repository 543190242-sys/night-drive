export const FONT_SCALE_STORAGE_KEY = "night-drive-font-scale";

export type FontScaleId = "standard" | "large" | "extra";

export const FONT_SCALE_LABELS: Record<FontScaleId, string> = {
  standard: "标准",
  large: "较大",
  extra: "最大",
};

export function readFontScale(): FontScaleId {
  if (typeof window === "undefined") return "standard";
  const v = localStorage.getItem(FONT_SCALE_STORAGE_KEY);
  if (v === "large" || v === "extra") return v;
  return "standard";
}

export function applyFontScale(id: FontScaleId) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.fontScale = id;
  localStorage.setItem(FONT_SCALE_STORAGE_KEY, id);
}

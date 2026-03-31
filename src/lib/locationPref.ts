import { GEO_LOCATION_CACHE_EVENT } from "@/lib/locationEvents";

const LOCATION_PREF_KEY = "night-drive-location-pref";

/** 用户是否在应用内开启定位（关闭后不再请求浏览器定位） */
export function isLocationEnabled(): boolean {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(LOCATION_PREF_KEY) !== "off";
}

export function setLocationEnabled(enabled: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (enabled) {
      localStorage.removeItem(LOCATION_PREF_KEY);
    } else {
      localStorage.setItem(LOCATION_PREF_KEY, "off");
    }
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event(GEO_LOCATION_CACHE_EVENT));
}

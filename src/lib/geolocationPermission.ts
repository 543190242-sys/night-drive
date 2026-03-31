import { setLocationEnabled } from "@/lib/locationPref";
import { GEO_LOCATION_CACHE_EVENT } from "@/lib/locationEvents";

export type GeolocationPermissionState = "granted" | "denied" | "prompt" | "unsupported";

export { GEO_LOCATION_CACHE_EVENT };

const GEO_CACHE_KEY = "night-drive-geo-ui-cache";

export function readGeolocationUiCache(): "granted" | "denied" | null {
  if (typeof window === "undefined") return null;
  const v = localStorage.getItem(GEO_CACHE_KEY);
  if (v === "granted" || v === "denied") return v;
  return null;
}

/** 在 getCurrentPosition 成功时调用（地图自动定位、隐私页按钮等） */
export function recordGeolocationSuccess() {
  setLocationEnabled(true);
  if (typeof window === "undefined") return;
  try {
    if (localStorage.getItem(GEO_CACHE_KEY) !== "granted") {
      localStorage.setItem(GEO_CACHE_KEY, "granted");
      window.dispatchEvent(new Event(GEO_LOCATION_CACHE_EVENT));
    }
  } catch {
    window.dispatchEvent(new Event(GEO_LOCATION_CACHE_EVENT));
  }
}

/** 在用户明确拒绝（错误码 1）时调用 */
export function recordGeolocationDenied() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(GEO_CACHE_KEY, "denied");
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event(GEO_LOCATION_CACHE_EVENT));
}

/**
 * 优先使用 Permissions API；不支持或一直处于 prompt 时，用本地缓存反映最近一次成功/失败。
 */
export async function getGeolocationPermission(): Promise<GeolocationPermissionState> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return "unsupported";
  }

  if (navigator.permissions?.query) {
    try {
      const result = await navigator.permissions.query({
        name: "geolocation" as PermissionName,
      });
      if (result.state === "granted") {
        try {
          localStorage.setItem(GEO_CACHE_KEY, "granted");
        } catch {
          /* empty */
        }
        return "granted";
      }
      if (result.state === "denied") {
        try {
          localStorage.setItem(GEO_CACHE_KEY, "denied");
        } catch {
          /* empty */
        }
        return "denied";
      }
    } catch {
      /* Safari 等可能抛错，走缓存 */
    }
  }

  const cache = readGeolocationUiCache();
  if (cache === "granted") return "granted";
  if (cache === "denied") return "denied";
  return "prompt";
}

export function geolocationPermissionLabel(state: GeolocationPermissionState): string {
  switch (state) {
    case "granted":
      return "已开启定位";
    case "denied":
      return "定位已关闭";
    case "prompt":
      return "待授权";
    default:
      return "不支持定位";
  }
}

/**
 * 订阅权限变化：Permissions API 的 change + 应用内写入缓存时派发的事件。
 */
export function subscribeGeolocationPermission(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const onCacheEvent = () => onChange();
  window.addEventListener(GEO_LOCATION_CACHE_EVENT, onCacheEvent);

  let permCleanup: (() => void) | undefined;

  if (navigator.permissions?.query) {
    void navigator.permissions
      .query({ name: "geolocation" as PermissionName })
      .then((status) => {
        const onPermChange = () => {
          if (status.state === "granted") {
            try {
              localStorage.setItem(GEO_CACHE_KEY, "granted");
            } catch {
              /* empty */
            }
          } else if (status.state === "denied") {
            try {
              localStorage.setItem(GEO_CACHE_KEY, "denied");
            } catch {
              /* empty */
            }
          } else {
            try {
              localStorage.removeItem(GEO_CACHE_KEY);
            } catch {
              /* empty */
            }
          }
          onChange();
        };
        status.addEventListener("change", onPermChange);
        permCleanup = () => status.removeEventListener("change", onPermChange);
      })
      .catch(() => {});
  }

  return () => {
    window.removeEventListener(GEO_LOCATION_CACHE_EVENT, onCacheEvent);
    permCleanup?.();
  };
}

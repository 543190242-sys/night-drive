declare global {
  interface Window {
    AMap?: AMapGlobal;
    _AMapSecurityConfig?: { securityJsCode?: string };
  }
}

export type AMapGlobal = {
  Map: new (container: HTMLDivElement, options: Record<string, unknown>) => AMapInstance;
  Marker: new (options: Record<string, unknown>) => AMapMarker;
  Pixel: new (x: number, y: number) => unknown;
  LngLat: new (lng: number, lat: number) => unknown;
  Icon: new (options: Record<string, unknown>) => unknown;
  Size: new (width: number, height: number) => unknown;
  plugin: (names: string | string[], callback: () => void) => void;
};

export type AMapInstance = {
  add: (markers: AMapMarker | AMapMarker[]) => void;
  remove: (markers: AMapMarker | AMapMarker[]) => void;
  clearMap: () => void;
  destroy: () => void;
  setFitView: (overlays?: AMapMarker[], immediately?: boolean, padding?: number[]) => void;
  setZoomAndCenter: (zoom: number, center: [number, number]) => void;
  setCenter: (center: [number, number]) => void;
};

export type AMapMarker = {
  on: (eventName: string, handler: () => void) => void;
};

const MAP_SCRIPT_ID = "amap-js-sdk";

export async function loadAMapScript(apiKey: string, securityCode?: string): Promise<AMapGlobal> {
  if (window.AMap) return window.AMap;

  if (securityCode) {
    window._AMapSecurityConfig = { securityJsCode: securityCode };
  }

  const existing = document.getElementById(MAP_SCRIPT_ID) as HTMLScriptElement | null;
  if (existing) {
    await waitForAMap();
    if (!window.AMap) throw new Error("高德地图脚本已加载，但 SDK 未初始化");
    return window.AMap;
  }

  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.id = MAP_SCRIPT_ID;
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${apiKey}`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("高德地图脚本加载失败，请检查 Key 或网络"));
    document.head.appendChild(script);
  });

  if (!window.AMap) throw new Error("高德地图脚本已返回，但 SDK 未挂载");
  return window.AMap;
}

function waitForAMap() {
  return new Promise<void>((resolve, reject) => {
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      if (window.AMap) {
        window.clearInterval(timer);
        resolve();
        return;
      }
      if (attempts >= 50) {
        window.clearInterval(timer);
        reject(new Error("高德地图脚本等待超时"));
      }
    }, 100);
  });
}

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** 地图页/详情页共用：深色圆盘 + 霓虹光环 + 水滴 pin + 下方深色胶囊地名 */
export function neonPoiMarkerHtml(
  name: string,
  kind: "favorite" | "checkin" = "favorite",
  cursorPointer = false,
): string {
  const isFav = kind === "favorite";
  const neon = isFav ? "hsl(190 100% 50%)" : "hsl(300 80% 55%)";
  const glow = isFav ? "hsl(190 100% 50% / 0.6)" : "hsl(300 80% 55% / 0.6)";
  const glowWeak = isFav ? "hsl(190 100% 50% / 0.25)" : "hsl(300 80% 55% / 0.25)";
  const safe = escapeHtml(name);
  const pin = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="${neon}"/><circle cx="12" cy="9" r="2.5" fill="hsl(230 25% 10%)"/></svg>`;
  const cursor = cursorPointer ? "cursor:pointer;" : "";
  return (
    `<div style="display:flex;flex-direction:column;align-items:center;width:max-content;${cursor}">`
    + `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">`
    + `<div style="position:absolute;inset:0;border-radius:50%;background:hsl(230 25% 10% / 0.88);border:1.5px solid ${glow};box-shadow:0 0 8px ${glow},0 0 20px ${glowWeak};"></div>`
    + `<div style="position:relative;filter:drop-shadow(0 0 6px ${glow});">${pin}</div>`
    + `</div>`
    + `<div style="margin-top:4px;max-width:180px;padding:5px 12px;border-radius:10px;background:hsl(230 20% 12% / 0.92);border:1px solid ${glowWeak};color:#e4e4e7;font-size:11px;font-weight:600;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 0 10px ${glowWeak};">${safe}</div>`
    + `</div>`
  );
}

import { create } from "zustand";
import { getDeviceId } from "@/lib/deviceId";
import { logError, logInfo } from "@/lib/logger";

/** 与 /api/favorite GET 列表项对齐（poi.id 为数字） */
export type FavoritePoiSnapshot = {
  id: number;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  city?: string;
  tags: string[];
  parking?: boolean;
  night_view?: boolean;
};

export type FavoriteListItem = {
  poiId: string;
  created_at: string;
  poi: FavoritePoiSnapshot | null;
  source: "server" | "local";
};

const MOCK_LS_KEY = "night-drive-mock-favorites-v1";

type MockFavoriteRow = {
  poiId: string;
  created_at: string;
};

function isNumericPoiId(id: string): boolean {
  return /^\d+$/.test(id.trim());
}

function loadMockRows(): MockFavoriteRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(MOCK_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is MockFavoriteRow =>
        x != null &&
        typeof x === "object" &&
        "poiId" in x &&
        typeof (x as MockFavoriteRow).poiId === "string",
    );
  } catch {
    return [];
  }
}

function saveMockRows(rows: MockFavoriteRow[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(MOCK_LS_KEY, JSON.stringify(rows));
  } catch {
    /* ignore */
  }
}

function rebuildFavoriteIds(items: FavoriteListItem[]): Set<string> {
  return new Set(items.map((i) => i.poiId));
}

interface FavoriteState {
  favoriteIds: Set<string>;
  favorites: FavoriteListItem[];
  loading: boolean;
  initialized: boolean;

  fetchFavorites: (force?: boolean) => Promise<void>;
  toggleFavorite: (poiId: string) => Promise<boolean>;
  isFavorited: (poiId: string) => boolean;
  getFavoriteCount: () => number;
}

async function fetchPoiClient(poiId: string): Promise<FavoritePoiSnapshot | null> {
  try {
    const res = await fetch(`/api/poi/${encodeURIComponent(poiId)}`);
    const json = (await res.json()) as { ok?: boolean; poi?: unknown };
    if (!res.ok || !json.ok || !json.poi) return null;
    const p = json.poi as {
      id: string | number;
      name: string;
      address: string;
      latitude: number;
      longitude: number;
      city?: string;
      tags: string[];
      parking?: boolean;
      night_view?: boolean;
    };
    return {
      id: typeof p.id === "number" ? p.id : Number.parseInt(String(p.id), 10) || 0,
      name: p.name,
      address: p.address,
      latitude: p.latitude,
      longitude: p.longitude,
      city: p.city,
      tags: Array.isArray(p.tags) ? p.tags : [],
      parking: p.parking,
      night_view: p.night_view,
    };
  } catch {
    return null;
  }
}

export const useFavoriteStore = create<FavoriteState>((set, get) => ({
  favoriteIds: new Set<string>(),
  favorites: [],
  loading: false,
  initialized: false,

  getFavoriteCount: () => get().favoriteIds.size,

  isFavorited: (poiId: string) => get().favoriteIds.has(poiId),

  fetchFavorites: async (force = false) => {
    const { initialized } = get();
    if (initialized && !force) return;

    set({ loading: true });

    const deviceId = getDeviceId();
    const mockRows = loadMockRows();

    const serverItems: FavoriteListItem[] = [];

    if (deviceId) {
      try {
        const res = await fetch(
          `/api/favorite?device_id=${encodeURIComponent(deviceId)}`,
        );
        const json = (await res.json()) as {
          ok?: boolean;
          favorites?: Array<{
            poi_id: number;
            created_at: string;
            poi: FavoritePoiSnapshot;
          }>;
        };

        if (res.ok && json.ok && Array.isArray(json.favorites)) {
          for (const row of json.favorites) {
            if (!row.poi) continue;
            serverItems.push({
              poiId: String(row.poi_id),
              created_at: row.created_at,
              poi: row.poi,
              source: "server",
            });
          }
        }
      } catch (e) {
        logError("favoriteStore", "拉取收藏列表失败。", e);
      }
    }

    const mockItems: FavoriteListItem[] = [];
    for (const row of mockRows) {
      if (serverItems.some((s) => s.poiId === row.poiId)) continue;
      const poi = await fetchPoiClient(row.poiId);
      mockItems.push({
        poiId: row.poiId,
        created_at: row.created_at,
        poi,
        source: "local",
      });
    }

    const merged = [...serverItems, ...mockItems].sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );

    logInfo("favoriteStore", "收藏列表已更新。", { count: merged.length });
    set({
      favorites: merged,
      favoriteIds: rebuildFavoriteIds(merged),
      loading: false,
      initialized: true,
    });
  },

  toggleFavorite: async (poiId: string) => {
    const prevIds = new Set(get().favoriteIds);
    const prevFavorites = get().favorites;
    const was = prevIds.has(poiId);
    const next = !was;

    if (!isNumericPoiId(poiId)) {
      const rows = loadMockRows();
      const newRows: MockFavoriteRow[] = next
        ? [
            ...rows.filter((r) => r.poiId !== poiId),
            { poiId, created_at: new Date().toISOString() },
          ]
        : rows.filter((r) => r.poiId !== poiId);
      saveMockRows(newRows);

      const poi = next ? await fetchPoiClient(poiId) : null;
      const without = prevFavorites.filter((f) => f.poiId !== poiId);
      const mergedLocal: FavoriteListItem[] = next
        ? [
            {
              poiId,
              created_at: new Date().toISOString(),
              poi,
              source: "local",
            },
            ...without,
          ]
        : without;
      mergedLocal.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
      set({
        favorites: mergedLocal,
        favoriteIds: rebuildFavoriteIds(mergedLocal),
        initialized: true,
      });
      return true;
    }

    const deviceId = getDeviceId();
    if (!deviceId) {
      logError("favoriteStore", "无 device_id，无法同步收藏。");
      return false;
    }

    const newIds = new Set(prevIds);
    if (next) newIds.add(poiId);
    else newIds.delete(poiId);

    const newFavorites: FavoriteListItem[] = next
      ? [
          {
            poiId,
            created_at: new Date().toISOString(),
            poi: null,
            source: "server",
          },
          ...prevFavorites.filter((f) => f.poiId !== poiId),
        ]
      : prevFavorites.filter((f) => f.poiId !== poiId);

    set({ favoriteIds: newIds, favorites: newFavorites });

    try {
      const res = await fetch("/api/favorite", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          poi_id: Number.parseInt(poiId, 10),
          action: next ? "add" : "remove",
          device_id: deviceId,
        }),
      });

      const json = (await res.json()) as { ok?: boolean; error?: string };

      if (res.status === 503 || !res.ok || json.ok !== true) {
        set({ favoriteIds: prevIds, favorites: prevFavorites });
        return false;
      }

      await get().fetchFavorites(true);
      return true;
    } catch (e) {
      logError("favoriteStore", "toggleFavorite 请求异常。", e);
      set({ favoriteIds: prevIds, favorites: prevFavorites });
      return false;
    }
  },
}));

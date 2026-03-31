import { create } from "zustand";
import { getDeviceId } from "@/lib/deviceId";
import { logError, logInfo } from "@/lib/logger";

export type CheckinPoiSnapshot = {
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

export type CheckinListItem = {
  poiId: string;
  created_at: string;
  poi: CheckinPoiSnapshot | null;
  source: "server" | "local";
};

const MOCK_LS_KEY = "night-drive-mock-checkins-v1";

type MockCheckinRow = {
  poiId: string;
  created_at: string;
};

function isNumericPoiId(id: string): boolean {
  return /^\d+$/.test(id.trim());
}

function loadMockRows(): MockCheckinRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(MOCK_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is MockCheckinRow =>
        x != null &&
        typeof x === "object" &&
        "poiId" in x &&
        typeof (x as MockCheckinRow).poiId === "string",
    );
  } catch {
    return [];
  }
}

function saveMockRows(rows: MockCheckinRow[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(MOCK_LS_KEY, JSON.stringify(rows));
  } catch {
    /* ignore */
  }
}

function rebuildCheckinIds(items: CheckinListItem[]): Set<string> {
  return new Set(items.map((i) => i.poiId));
}

async function fetchPoiClient(poiId: string): Promise<CheckinPoiSnapshot | null> {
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

interface CheckinState {
  checkinIds: Set<string>;
  checkins: CheckinListItem[];
  loading: boolean;
  initialized: boolean;

  fetchCheckins: (force?: boolean) => Promise<void>;
  toggleCheckin: (poiId: string) => Promise<boolean>;
  isCheckedIn: (poiId: string) => boolean;
  getCheckinCount: () => number;
}

export const useCheckinStore = create<CheckinState>((set, get) => ({
  checkinIds: new Set<string>(),
  checkins: [],
  loading: false,
  initialized: false,

  getCheckinCount: () => get().checkinIds.size,

  isCheckedIn: (poiId: string) => get().checkinIds.has(poiId),

  fetchCheckins: async (force = false) => {
    const { initialized } = get();
    if (initialized && !force) return;

    set({ loading: true });

    const deviceId = getDeviceId();
    const mockRows = loadMockRows();

    const serverItems: CheckinListItem[] = [];

    if (deviceId) {
      try {
        const res = await fetch(
          `/api/checkin?device_id=${encodeURIComponent(deviceId)}`,
        );
        const json = (await res.json()) as {
          ok?: boolean;
          checkins?: Array<{
            poi_id: number;
            created_at: string;
            poi: CheckinPoiSnapshot;
          }>;
        };

        if (res.ok && json.ok && Array.isArray(json.checkins)) {
          for (const row of json.checkins) {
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
        logError("checkinStore", "拉取打卡列表失败。", e);
      }
    }

    const mockItems: CheckinListItem[] = [];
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

    logInfo("checkinStore", "打卡列表已更新。", { count: merged.length });
    set({
      checkins: merged,
      checkinIds: rebuildCheckinIds(merged),
      loading: false,
      initialized: true,
    });
  },

  toggleCheckin: async (poiId: string) => {
    const prevIds = new Set(get().checkinIds);
    const prevCheckins = get().checkins;
    const was = prevIds.has(poiId);
    const next = !was;

    if (!isNumericPoiId(poiId)) {
      const rows = loadMockRows();
      const newRows: MockCheckinRow[] = next
        ? [
            ...rows.filter((r) => r.poiId !== poiId),
            { poiId, created_at: new Date().toISOString() },
          ]
        : rows.filter((r) => r.poiId !== poiId);
      saveMockRows(newRows);

      const poi = next ? await fetchPoiClient(poiId) : null;
      const without = prevCheckins.filter((c) => c.poiId !== poiId);
      const mergedLocal: CheckinListItem[] = next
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
        checkins: mergedLocal,
        checkinIds: rebuildCheckinIds(mergedLocal),
        initialized: true,
      });
      return true;
    }

    const deviceId = getDeviceId();
    if (!deviceId) {
      logError("checkinStore", "无 device_id，无法同步打卡。");
      return false;
    }

    // Optimistic update
    const newIds = new Set(prevIds);
    if (next) newIds.add(poiId);
    else newIds.delete(poiId);

    const newCheckins: CheckinListItem[] = next
      ? [
          {
            poiId,
            created_at: new Date().toISOString(),
            poi: null,
            source: "server",
          },
          ...prevCheckins.filter((c) => c.poiId !== poiId),
        ]
      : prevCheckins.filter((c) => c.poiId !== poiId);

    set({ checkinIds: newIds, checkins: newCheckins });

    try {
      const res = await fetch("/api/checkin", {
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
        set({ checkinIds: prevIds, checkins: prevCheckins });
        return false;
      }

      await get().fetchCheckins(true);
      return true;
    } catch (e) {
      logError("checkinStore", "toggleCheckin 请求异常。", e);
      set({ checkinIds: prevIds, checkins: prevCheckins });
      return false;
    }
  },
}));

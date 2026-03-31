import { describe, it, expect, vi, beforeEach } from "vitest";
import { useCheckinStore } from "../checkinStore";

vi.mock("@/lib/deviceId", () => ({
  getDeviceId: vi.fn(() => "test-device-id"),
}));

vi.mock("@/lib/logger", () => ({
  logInfo: vi.fn(),
  logWarn: vi.fn(),
  logError: vi.fn(),
}));

describe("checkinStore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset the store state
    useCheckinStore.setState({
      checkinIds: new Set(),
      checkins: [],
      loading: false,
      initialized: false,
    });
  });

  it("has correct initial state", () => {
    const state = useCheckinStore.getState();
    expect(state.checkinIds.size).toBe(0);
    expect(state.checkins).toEqual([]);
    expect(state.loading).toBe(false);
    expect(state.initialized).toBe(false);
  });

  it("getCheckinCount returns 0 initially", () => {
    const count = useCheckinStore.getState().getCheckinCount();
    expect(count).toBe(0);
  });

  it("isCheckedIn returns false for unknown POI", () => {
    const result = useCheckinStore.getState().isCheckedIn("999");
    expect(result).toBe(false);
  });

  it("fetchCheckins skips if already initialized", async () => {
    useCheckinStore.setState({ initialized: true });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await useCheckinStore.getState().fetchCheckins();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("fetchCheckins fetches data when not initialized", async () => {
    const mockResponse = {
      ok: true,
      json: async () => ({
        ok: true,
        checkins: [
          {
            poi_id: 1,
            created_at: "2025-01-01T00:00:00Z",
            poi: {
              id: 1,
              name: "测试地点",
              address: "测试地址",
              latitude: 31.23,
              longitude: 121.47,
              tags: ["夜景"],
            },
          },
        ],
      }),
    };
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(mockResponse as Response);

    await useCheckinStore.getState().fetchCheckins();

    const state = useCheckinStore.getState();
    expect(state.initialized).toBe(true);
    expect(state.checkins.length).toBe(1);
    expect(state.checkinIds.has("1")).toBe(true);
    expect(state.getCheckinCount()).toBe(1);
    expect(state.isCheckedIn("1")).toBe(true);

    fetchSpy.mockRestore();
  });

  it("toggleCheckin performs optimistic update then rolls back on failure", async () => {
    useCheckinStore.setState({ initialized: true });

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ ok: false, error: "Server error" }),
    } as Response);

    const ok = await useCheckinStore.getState().toggleCheckin("1");
    expect(ok).toBe(false);

    const state = useCheckinStore.getState();
    expect(state.isCheckedIn("1")).toBe(false);
    expect(state.checkins.length).toBe(0);

    fetchSpy.mockRestore();
  });

  it("toggleCheckin succeeds with valid server response", async () => {
    useCheckinStore.setState({ initialized: true });

    let callCount = 0;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : (input as Request).url;
      callCount++;

      if (url.includes("/api/checkin") && callCount === 1) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true, checkedIn: true }),
        } as Response;
      }

      // Refetch call
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          checkins: [
            {
              poi_id: 1,
              created_at: new Date().toISOString(),
              poi: {
                id: 1,
                name: "测试地点",
                address: "地址",
                latitude: 31.23,
                longitude: 121.47,
                tags: [],
              },
            },
          ],
        }),
      } as Response;
    });

    const ok = await useCheckinStore.getState().toggleCheckin("1");
    expect(ok).toBe(true);

    const state = useCheckinStore.getState();
    expect(state.isCheckedIn("1")).toBe(true);
    expect(state.getCheckinCount()).toBe(1);

    fetchSpy.mockRestore();
  });
});

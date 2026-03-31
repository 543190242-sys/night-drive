import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock Supabase before importing route
const mockFrom = vi.fn();
const mockSelect = vi.fn();
const mockEq = vi.fn();
const mockMaybeSingle = vi.fn();
const mockDelete = vi.fn();
const mockInsert = vi.fn();
const mockOrder = vi.fn();

function chainBuilder() {
  const chain = {
    select: mockSelect.mockReturnThis(),
    eq: mockEq.mockReturnThis(),
    maybeSingle: mockMaybeSingle,
    delete: mockDelete.mockReturnThis(),
    insert: mockInsert,
    order: mockOrder,
  };
  return chain;
}

vi.mock("@/lib/supabase", () => ({
  getSupabaseServerClient: vi.fn(),
  getPoiTableName: vi.fn(() => "poi"),
}));

vi.mock("@/lib/logger", () => ({
  logInfo: vi.fn(),
  logWarn: vi.fn(),
  logError: vi.fn(),
}));

import { POST, GET } from "../route";
import { getSupabaseServerClient } from "@/lib/supabase";

const mockedGetClient = vi.mocked(getSupabaseServerClient);

function makeRequest(body: unknown): Request {
  return new Request("http://localhost/api/checkin", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeGetRequest(params: Record<string, string>): Request {
  const url = new URL("http://localhost/api/checkin");
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  return new Request(url.toString(), { method: "GET" });
}

describe("POST /api/checkin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 when body is invalid JSON", async () => {
    const req = new Request("http://localhost/api/checkin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "not json",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.ok).toBe(false);
  });

  it("returns 400 when device_id is missing", async () => {
    const res = await POST(makeRequest({ poi_id: 1, action: "add" }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("device_id");
  });

  it("returns 400 when poi_id is invalid", async () => {
    const res = await POST(
      makeRequest({ poi_id: "abc", action: "add", device_id: "dev-123" }),
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("poi_id");
  });

  it("returns 400 when poi_id is zero or negative", async () => {
    const res = await POST(
      makeRequest({ poi_id: 0, action: "add", device_id: "dev-123" }),
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 when action is invalid", async () => {
    const res = await POST(
      makeRequest({ poi_id: 1, action: "toggle", device_id: "dev-123" }),
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("action");
  });

  it("returns 503 when Supabase is not configured", async () => {
    mockedGetClient.mockReturnValue(null);
    const res = await POST(
      makeRequest({ poi_id: 1, action: "add", device_id: "dev-123" }),
    );
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.ok).toBe(false);
  });

  it("returns 404 when POI does not exist for add action", async () => {
    const chain = chainBuilder();
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });
    mockedGetClient.mockReturnValue({ from: mockFrom.mockReturnValue(chain) } as never);

    const res = await POST(
      makeRequest({ poi_id: 999, action: "add", device_id: "dev-123" }),
    );
    expect(res.status).toBe(404);
  });
});

describe("GET /api/checkin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 when device_id is missing", async () => {
    const res = await GET(makeGetRequest({}));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("device_id");
  });

  it("returns 400 when poi_id is invalid", async () => {
    const res = await GET(makeGetRequest({ device_id: "dev-123", poi_id: "abc" }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("poi_id");
  });

  it("returns empty list when Supabase is not configured", async () => {
    mockedGetClient.mockReturnValue(null);
    const res = await GET(makeGetRequest({ device_id: "dev-123" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.checkins).toEqual([]);
    expect(json.count).toBe(0);
  });
});

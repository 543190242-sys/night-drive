import { NextResponse } from "next/server";
import { getPoiTableName, getSupabaseServerClient } from "@/lib/supabase";
import { logError, logInfo, logWarn } from "@/lib/logger";

type PoiRow = {
  id: number;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  city: string | null;
  tags: unknown;
  parking: boolean | null;
  night_view: number | null;
};

function normalizeTags(tags: unknown): string[] {
  if (Array.isArray(tags)) return tags.map((t) => String(t));
  return [];
}

function mapPoiRow(row: PoiRow) {
  return {
    id: row.id,
    name: row.name,
    address: row.address ?? "",
    latitude: row.latitude ?? 0,
    longitude: row.longitude ?? 0,
    city: row.city ?? undefined,
    tags: normalizeTags(row.tags),
    parking: row.parking ?? undefined,
    night_view: row.night_view != null ? row.night_view >= 3 : undefined,
  };
}

export async function POST(req: Request) {
  let body: { poi_id?: unknown; action?: unknown; device_id?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "请求体无效" }, { status: 400 });
  }

  const { poi_id: rawPoiId, action, device_id } = body;
  const deviceId =
    typeof device_id === "string" && device_id.trim().length > 0
      ? device_id.trim()
      : null;

  if (!deviceId) {
    return NextResponse.json({ ok: false, error: "缺少 device_id" }, { status: 400 });
  }

  const poiIdNum =
    typeof rawPoiId === "number"
      ? rawPoiId
      : typeof rawPoiId === "string"
        ? Number.parseInt(rawPoiId, 10)
        : NaN;

  if (!Number.isFinite(poiIdNum) || poiIdNum <= 0) {
    return NextResponse.json({ ok: false, error: "poi_id 无效" }, { status: 400 });
  }

  if (action !== "add" && action !== "remove") {
    return NextResponse.json(
      { ok: false, error: "action 须为 add 或 remove" },
      { status: 400 },
    );
  }

  const sb = getSupabaseServerClient();
  if (!sb) {
    logWarn("打卡接口", "Supabase 未配置，无法持久化。");
    return NextResponse.json({ ok: false, error: "数据库不可用" }, { status: 503 });
  }

  const poiTable = getPoiTableName();

  if (action === "add") {
    const { data: poiRow, error: poiErr } = await sb
      .from(poiTable)
      .select("id")
      .eq("id", poiIdNum)
      .maybeSingle();

    if (poiErr || !poiRow) {
      logWarn("打卡接口", "POI 不存在。", { poiId: poiIdNum, err: poiErr?.message });
      return NextResponse.json({ ok: false, error: "地点不存在" }, { status: 404 });
    }

    await sb
      .from("checkins")
      .delete()
      .eq("device_id", deviceId)
      .eq("poi_id", poiIdNum);

    const createdAt = new Date().toISOString();
    const { error: insertErr } = await sb.from("checkins").insert({
      device_id: deviceId,
      poi_id: poiIdNum,
      created_at: createdAt,
    });

    if (insertErr) {
      logError("打卡接口", "写入打卡失败。", insertErr);
      return NextResponse.json(
        { ok: false, error: insertErr.message ?? "写入失败" },
        { status: 500 },
      );
    }

    logInfo("打卡接口", "已添加打卡。", {
      deviceId: deviceId.slice(0, 8),
      poiId: poiIdNum,
    });
    return NextResponse.json({ ok: true, checkedIn: true, created_at: createdAt });
  }

  // action === "remove"
  const { error: delErr } = await sb
    .from("checkins")
    .delete()
    .eq("device_id", deviceId)
    .eq("poi_id", poiIdNum);

  if (delErr) {
    logError("打卡接口", "取消打卡失败。", delErr);
    return NextResponse.json(
      { ok: false, error: delErr.message ?? "删除失败" },
      { status: 500 },
    );
  }

  logInfo("打卡接口", "已取消打卡。", {
    deviceId: deviceId.slice(0, 8),
    poiId: poiIdNum,
  });
  return NextResponse.json({ ok: true, checkedIn: false });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const deviceId = url.searchParams.get("device_id")?.trim() ?? "";
  const poiIdParam = url.searchParams.get("poi_id");

  if (!deviceId) {
    return NextResponse.json({ ok: false, error: "缺少 device_id" }, { status: 400 });
  }

  const sb = getSupabaseServerClient();
  if (!sb) {
    return NextResponse.json({ ok: true, checkins: [], count: 0 });
  }

  if (poiIdParam) {
    const poiIdNum = Number.parseInt(poiIdParam, 10);
    if (!Number.isFinite(poiIdNum) || poiIdNum <= 0) {
      return NextResponse.json({ ok: false, error: "poi_id 无效" }, { status: 400 });
    }

    const { data, error } = await sb
      .from("checkins")
      .select("poi_id")
      .eq("device_id", deviceId)
      .eq("poi_id", poiIdNum)
      .maybeSingle();

    if (error) {
      logError("打卡接口", "查询单条打卡状态失败。", error);
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, checkedIn: !!data });
  }

  const { data, error } = await sb
    .from("checkins")
    .select(
      `
      poi_id,
      created_at,
      poi (
        id,
        name,
        address,
        latitude,
        longitude,
        city,
        tags,
        parking,
        night_view
      )
    `,
    )
    .eq("device_id", deviceId)
    .order("created_at", { ascending: false });

  if (error) {
    logError("打卡接口", "查询打卡列表失败。", error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  type Row = {
    poi_id: number;
    created_at: string;
    poi: PoiRow | PoiRow[] | null;
  };

  const rows = (data ?? []) as Row[];
  const checkins = rows
    .map((row) => {
      const raw = row.poi;
      const poi = Array.isArray(raw) ? raw[0] : raw;
      if (!poi) return null;
      return {
        poi_id: row.poi_id,
        created_at: row.created_at,
        poi: mapPoiRow(poi),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  logInfo("打卡接口", "返回打卡列表。", { count: checkins.length });
  return NextResponse.json({ ok: true, checkins, count: checkins.length });
}

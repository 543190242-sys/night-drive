import { NextResponse } from "next/server";
import { MOCK_POIS } from "@/lib/poi";
import { getSupabaseServerClient, getPoiTableName } from "@/lib/supabase";
import { logInfo, logWarn } from "@/lib/logger";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  logInfo("POI接口", "收到 /api/poi 请求。", { id });

  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase
      .from(getPoiTableName())
      .select("*")
      .eq("id", id)
      .single();

    if (data && !error) {
      logInfo("POI接口", "从 Supabase 获取 POI 成功。", { id });
      return NextResponse.json({ ok: true, poi: data, source: "supabase" });
    }
    logWarn("POI接口", "Supabase 查询失败，尝试本地数据。", {
      id,
      error: error?.message,
    });
  }

  const mock = MOCK_POIS.find((p) => p.id === id);
  if (mock) {
    logInfo("POI接口", "从本地 Mock 数据返回 POI。", { id });
    return NextResponse.json({ ok: true, poi: mock, source: "mock" });
  }

  logWarn("POI接口", "POI 不存在。", { id });
  return NextResponse.json(
    { ok: false, error: "地点不存在" },
    { status: 404 },
  );
}

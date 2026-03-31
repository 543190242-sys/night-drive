import { NextResponse } from "next/server";
import { logWarn } from "@/lib/logger";

export async function GET() {
  logWarn("搜索接口", "当前 /api/search 仍为占位实现。");
  return NextResponse.json(
    { ok: false, error: "Not implemented yet", hint: "Module: /api/search" },
    { status: 501 },
  );
}

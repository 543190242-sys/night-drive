import { createClient } from "@supabase/supabase-js";
import { logInfo, logWarn } from "@/lib/logger";

function extractProjectRef() {
  const rawProjectRef = process.env.SUPABASE_PROJECT_REF?.trim();
  if (rawProjectRef) return rawProjectRef;

  const rawUrl = process.env.SUPABASE_URL?.trim();
  if (!rawUrl) return undefined;

  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname === "mcp.supabase.com") {
      return parsed.searchParams.get("project_ref") ?? undefined;
    }

    const host = parsed.hostname.replace(".supabase.co", "");
    return host || undefined;
  } catch {
    return undefined;
  }
}

function resolveSupabaseUrl() {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  if (rawUrl && !rawUrl.includes("mcp.supabase.com")) {
    return rawUrl.replace(/\/$/, "");
  }

  const projectRef = extractProjectRef();
  if (!projectRef) return undefined;
  return `https://${projectRef}.supabase.co`;
}

export function getSupabaseServerClient() {
  const url = resolveSupabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

  if (!url) {
    logWarn("Supabase", "未找到 Supabase URL，无法连接数据库。");
    return null;
  }

  if (!key) {
    logWarn("Supabase", "未找到 Supabase Key，将回退到本地 POI 数据。", {
      url,
    });
    return null;
  }

  logInfo("Supabase", "已解析 Supabase 连接配置。", { url });
  return createClient(url, key, { auth: { persistSession: false } });
}

export function getPoiTableName() {
  return process.env.POI_TABLE?.trim() || "poi";
}

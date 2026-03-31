import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import axios from "axios";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const workspaceRoot = path.resolve(projectRoot, "..");
const defaultCsvPath = path.resolve(workspaceRoot, "文档", "Supabase Snippet POI Missing Coordinates.csv");
const defaultEnvPath = path.resolve(projectRoot, ".env.local");
const fallbackEnvPath = path.resolve(projectRoot, ".env");
const outputHeaders = [
  "id",
  "name",
  "address",
  "city",
  "latitude",
  "longitude",
  "geocode_status",
  "geocode_query",
  "geocode_round",
  "geocode_note",
];

function parseArgs(argv) {
  const options = {
    csvPath: defaultCsvPath,
    dryRun: false,
    limit: null,
    delayMs: 800,
    timeoutMs: 15000,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--dry-run") {
      options.dryRun = true;
      continue;
    }
    if (arg === "--csv" && argv[index + 1]) {
      options.csvPath = path.resolve(process.cwd(), argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg.startsWith("--csv=")) {
      options.csvPath = path.resolve(process.cwd(), arg.slice("--csv=".length));
      continue;
    }
    if (arg === "--limit" && argv[index + 1]) {
      options.limit = Number.parseInt(argv[index + 1], 10);
      index += 1;
      continue;
    }
    if (arg.startsWith("--limit=")) {
      options.limit = Number.parseInt(arg.slice("--limit=".length), 10);
      continue;
    }
    if (arg === "--delay-ms" && argv[index + 1]) {
      options.delayMs = Number.parseInt(argv[index + 1], 10);
      index += 1;
      continue;
    }
    if (arg.startsWith("--delay-ms=")) {
      options.delayMs = Number.parseInt(arg.slice("--delay-ms=".length), 10);
      continue;
    }
    if (arg === "--timeout-ms" && argv[index + 1]) {
      options.timeoutMs = Number.parseInt(argv[index + 1], 10);
      index += 1;
      continue;
    }
    if (arg.startsWith("--timeout-ms=")) {
      options.timeoutMs = Number.parseInt(arg.slice("--timeout-ms=".length), 10);
      continue;
    }
  }

  if (options.limit !== null && (!Number.isInteger(options.limit) || options.limit <= 0)) {
    throw new Error("--limit 必须是正整数。");
  }
  if (!Number.isInteger(options.delayMs) || options.delayMs < 0) {
    throw new Error("--delay-ms 必须是非负整数。");
  }
  if (!Number.isInteger(options.timeoutMs) || options.timeoutMs <= 0) {
    throw new Error("--timeout-ms 必须是正整数。");
  }

  return options;
}

async function loadEnvFile(filePath) {
  try {
    const content = await fs.readFile(filePath, "utf8");
    for (const rawLine of content.split(/\r?\n/u)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) {
        continue;
      }
      const separatorIndex = line.indexOf("=");
      if (separatorIndex === -1) {
        continue;
      }
      const key = line.slice(0, separatorIndex).trim();
      const value = line.slice(separatorIndex + 1).trim().replace(/^(['"])(.*)\1$/u, "$2");
      if (key && !process.env[key]) {
        process.env[key] = value;
      }
    }
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return;
    }
    throw error;
  }
}

function parseCsv(text) {
  const rows = [];
  let currentField = "";
  let currentRow = [];
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        currentField += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      currentRow.push(currentField);
      currentField = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        index += 1;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentField = "";
      currentRow = [];
      continue;
    }

    currentField += char;
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  if (rows.length === 0) {
    return [];
  }

  const [headerRow, ...dataRows] = rows;
  return dataRows
    .filter((row) => row.some((cell) => cell.trim() !== ""))
    .map((row) => {
      const record = {};
      headerRow.forEach((header, index) => {
        record[header] = row[index] ?? "";
      });
      return record;
    });
}

function escapeCsvField(value) {
  const stringValue = value === null || value === undefined ? "" : String(value);
  if (!/[",\n\r]/u.test(stringValue)) {
    return stringValue;
  }
  return `"${stringValue.replace(/"/gu, '""')}"`;
}

function stringifyCsv(records, headers) {
  const lines = [headers.join(",")];
  for (const record of records) {
    const line = headers.map((header) => escapeCsvField(record[header] ?? "")).join(",");
    lines.push(line);
  }
  return `${lines.join("\n")}\n`;
}

function normalizeText(value) {
  return String(value ?? "")
    .replace(/\u3000/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function cleanAddress(address) {
  return normalizeText(address).replace(/^(导航|定位)[：:]\s*/u, "");
}

function isGenericShanghaiLabel(city) {
  return /^(全市|市区|中环|中环沿线)$/u.test(normalizeText(city));
}

function shouldPrefixShanghai(city) {
  const normalizedCity = normalizeText(city);
  if (!normalizedCity) {
    return true;
  }
  if (/上海/u.test(normalizedCity)) {
    return false;
  }
  if (/(浙江|江苏|苏州|宁波|杭州|嘉兴|湖州|南京|无锡|常州)/u.test(normalizedCity)) {
    return false;
  }
  return true;
}

function deriveCityHint(city) {
  const normalizedCity = normalizeText(city);
  if (!normalizedCity) {
    return "上海";
  }
  if (isGenericShanghaiLabel(normalizedCity)) {
    return "上海";
  }
  if (/^(浙江|江苏|安徽|福建|江西|山东|河南|河北|湖北|湖南|广东|广西|四川|云南|贵州)/u.test(normalizedCity)) {
    return normalizedCity.slice(2).trim() || normalizedCity;
  }
  const firstSegment = normalizedCity.split(/[\/／]/u)[0]?.trim() || normalizedCity;
  if (shouldPrefixShanghai(firstSegment)) {
    return firstSegment || "上海";
  }
  return firstSegment;
}

function buildPrimaryQuery(city, target) {
  const normalizedCity = normalizeText(city);
  const normalizedTarget = normalizeText(target);
  const parts = [];

  if (shouldPrefixShanghai(normalizedCity) && !normalizedTarget.startsWith("上海")) {
    parts.push("上海");
  }
  if (normalizedCity && !isGenericShanghaiLabel(normalizedCity) && !normalizedTarget.includes(normalizedCity)) {
    parts.push(normalizedCity);
  }
  if (normalizedTarget) {
    parts.push(normalizedTarget);
  }

  return parts.join("");
}

function buildCandidateQueries(record) {
  const cleanedAddress = cleanAddress(record.address);
  const city = normalizeText(record.city);
  const name = normalizeText(record.name);
  const rawAddress = normalizeText(record.address);
  const cityHint = deriveCityHint(city);

  return [
    { round: "round_1_address", query: buildPrimaryQuery(city, cleanedAddress), cityHint, note: "city+cleaned_address" },
    { round: "round_2_name", query: buildPrimaryQuery(city, name), cityHint, note: "city+name" },
    { round: "round_2_raw", query: rawAddress, cityHint, note: "raw_address" },
  ].filter(
    (item, index, list) =>
      item.query &&
      list.findIndex((candidate) => candidate.query === item.query && candidate.cityHint === item.cityHint) === index,
  );
}

function isAcceptableGeocode(cityHint, payload) {
  if (!payload?.formatted_address) {
    return true;
  }

  if (payload.level === "省") {
    return false;
  }

  if (cityHint === "上海") {
    return payload.formatted_address.includes("上海");
  }

  if (/(区|县)$/u.test(cityHint)) {
    return payload.formatted_address.includes("上海");
  }

  const regionTokens = cityHint
    .split(/[\/／]/u)
    .flatMap((part) => part.split(/(?=市|区|县|省)/u))
    .map((part) => part.replace(/[省市区县]/gu, "").trim())
    .filter((part) => part.length >= 2);

  return regionTokens.some((token) => payload.formatted_address.includes(token)) || payload.formatted_address.includes("上海");
}

async function geocodeAddress(apiKey, query, cityHint, timeoutMs) {
  const response = await axios.get("https://restapi.amap.com/v3/geocode/geo", {
    params: {
      key: apiKey,
      address: query,
      city: cityHint,
    },
    timeout: timeoutMs,
  });

  const payload = response.data;
  if (payload?.status !== "1") {
    return {
      ok: false,
      status: "api_error",
      note: payload?.info || payload?.infocode || "高德接口返回失败状态",
    };
  }

  const geocode = payload?.geocodes?.[0];
  if (!geocode?.location) {
    return {
      ok: false,
      status: "not_found",
      note: "未返回 location",
    };
  }

  const [longitude, latitude] = String(geocode.location).split(",");
  if (!longitude || !latitude) {
    return {
      ok: false,
      status: "not_found",
      note: "location 格式无效",
    };
  }

  if (!isAcceptableGeocode(cityHint, geocode)) {
    return {
      ok: false,
      status: "not_found",
      note: `地理编码结果与城市上下文不匹配: ${geocode.formatted_address || "unknown"}`,
    };
  }

  return {
    ok: true,
    latitude,
    longitude,
    formattedAddress: geocode.formatted_address || "",
    level: geocode.level || "",
  };
}

function shouldRetryRateLimit(result) {
  return !result.ok && result.status === "api_error" && /LIMIT/u.test(result.note || "");
}

function sleep(ms) {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function mapRecordForOutput(record, result) {
  return {
    id: normalizeText(record.id),
    name: normalizeText(record.name),
    address: normalizeText(record.address),
    city: normalizeText(record.city),
    latitude: result.latitude ?? "",
    longitude: result.longitude ?? "",
    geocode_status: result.geocodeStatus,
    geocode_query: result.geocodeQuery,
    geocode_round: result.geocodeRound,
    geocode_note: result.geocodeNote,
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  await loadEnvFile(fallbackEnvPath);
  await loadEnvFile(defaultEnvPath);

  const apiKey = process.env.AMAP_WEATHER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("缺少 AMAP_WEATHER_API_KEY，无法调用高德地理编码。");
  }

  const rawCsv = await fs.readFile(options.csvPath, "utf8");
  const records = parseCsv(rawCsv);
  const targetRecords = options.limit ? records.slice(0, options.limit) : records;

  console.log(`[geocode] 文件: ${options.csvPath}`);
  console.log(`[geocode] 总记录数: ${records.length}`);
  console.log(`[geocode] 本次处理: ${targetRecords.length}`);
  console.log(`[geocode] 模式: ${options.dryRun ? "dry-run" : "write"}`);

  const outputRecords = [];
  let successCount = 0;
  let notFoundCount = 0;
  let errorCount = 0;

  for (let index = 0; index < targetRecords.length; index += 1) {
    const record = targetRecords[index];
    const candidates = buildCandidateQueries(record);
    let resolved = null;

    console.log(`[geocode] ${index + 1}/${targetRecords.length} id=${record.id} name=${record.name}`);

    for (const candidate of candidates) {
      try {
        let geocodeResult = await geocodeAddress(apiKey, candidate.query, candidate.cityHint, options.timeoutMs);
        if (shouldRetryRateLimit(geocodeResult)) {
          console.log(`  · 命中限流，等待后重试: ${candidate.query}`);
          await sleep(Math.max(options.delayMs, 1500));
          geocodeResult = await geocodeAddress(apiKey, candidate.query, candidate.cityHint, options.timeoutMs);
        }

        if (geocodeResult.ok) {
          resolved = {
            latitude: geocodeResult.latitude,
            longitude: geocodeResult.longitude,
            geocodeStatus: "success",
            geocodeQuery: candidate.query,
            geocodeRound: candidate.round,
            geocodeNote: [candidate.note, geocodeResult.level, geocodeResult.formattedAddress].filter(Boolean).join(" | "),
          };
          console.log(`  ✓ 命中 ${candidate.round}: ${candidate.query} -> ${geocodeResult.longitude},${geocodeResult.latitude}`);
          successCount += 1;
          break;
        }

        console.log(`  · 未命中 ${candidate.round}: ${candidate.query} (${geocodeResult.note})`);
        resolved = {
          latitude: "",
          longitude: "",
          geocodeStatus: geocodeResult.status,
          geocodeQuery: candidate.query,
          geocodeRound: candidate.round,
          geocodeNote: geocodeResult.note,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : "未知错误";
        console.log(`  ! 请求失败 ${candidate.round}: ${candidate.query} (${message})`);
        resolved = {
          latitude: "",
          longitude: "",
          geocodeStatus: "error",
          geocodeQuery: candidate.query,
          geocodeRound: candidate.round,
          geocodeNote: message,
        };
      }

      await sleep(options.delayMs);
    }

    if (!resolved) {
      resolved = {
        latitude: "",
        longitude: "",
        geocodeStatus: "not_found",
        geocodeQuery: "",
        geocodeRound: "",
        geocodeNote: "没有可用查询词",
      };
    }

    if (resolved.geocodeStatus === "not_found" || resolved.geocodeStatus === "api_error") {
      notFoundCount += 1;
    }
    if (resolved.geocodeStatus === "error") {
      errorCount += 1;
    }

    outputRecords.push(mapRecordForOutput(record, resolved));
  }

  if (options.limit && options.limit < records.length) {
    const untouchedRecords = records.slice(options.limit).map((record) =>
      mapRecordForOutput(record, {
        latitude: normalizeText(record.latitude),
        longitude: normalizeText(record.longitude),
        geocodeStatus: normalizeText(record.geocode_status) || "pending",
        geocodeQuery: normalizeText(record.geocode_query),
        geocodeRound: normalizeText(record.geocode_round),
        geocodeNote: normalizeText(record.geocode_note),
      }),
    );
    outputRecords.push(...untouchedRecords);
  }

  console.log(`[geocode] 成功: ${successCount}, 未命中: ${notFoundCount}, 异常: ${errorCount}`);

  if (options.dryRun) {
    console.log("[geocode] dry-run 模式，不会写回文件。");
    return;
  }

  const csvOutput = stringifyCsv(outputRecords, outputHeaders);
  const tempPath = `${options.csvPath}.tmp`;
  await fs.writeFile(tempPath, csvOutput, "utf8");
  await fs.rename(tempPath, options.csvPath);
  console.log(`[geocode] 已覆盖写回: ${options.csvPath}`);
}

main().catch((error) => {
  const message = error instanceof Error ? error.stack || error.message : String(error);
  console.error(`[geocode] 执行失败: ${message}`);
  process.exitCode = 1;
});

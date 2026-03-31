import axios from "axios";
import { logError, logInfo, logWarn } from "@/lib/logger";
import { inferTagsFromMessage } from "@/lib/tags";

export type AiRecommendInput = {
  message: string;
  weather?: string;
};

export type AiRecommendOutput = {
  intent: string;
  tags: string[];
  source: "deepseek" | "fallback";
};

export async function generateTagsFromMessage(
  input: AiRecommendInput,
): Promise<AiRecommendOutput> {
  const fallbackTags = inferTagsFromMessage(input.message);
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  const model = process.env.DEEPSEEK_MODEL?.trim() || "deepseek-chat";

  if (!apiKey) {
    logWarn("AI推荐", "未配置 DeepSeek API Key，使用规则标签兜底。", {
      message: input.message,
      fallbackTags,
    });
    return {
      intent: input.message,
      tags: fallbackTags,
      source: "fallback",
    };
  }

  try {
    logInfo("AI推荐", "开始调用 DeepSeek 解析用户意图。", {
      message: input.message,
      weather: input.weather,
      model,
    });

    const response = await axios.post(
      "https://api.deepseek.com/chat/completions",
      {
        model,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "你是夜游地点推荐系统的意图分析器。请只返回 JSON，对象结构固定为 {\"intent\":\"...\",\"tags\":[\"...\"]}。tags 必须是简洁中文标签，最多 6 个。",
          },
          {
            role: "user",
            content: `用户输入：${input.message}\n当前天气：${input.weather ?? "未知"}\n请提取用户夜游偏好标签。`,
          },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        timeout: 20000,
      },
    );

    const content = response.data?.choices?.[0]?.message?.content;
    const parsed = extractJson(content);
    const parsedTags = normalizeTags(parsed?.tags);
    const tags = parsedTags.length > 0 ? parsedTags : fallbackTags;

    logInfo("AI推荐", "DeepSeek 标签解析完成。", {
      intent: parsed?.intent,
      tags,
    });

    return {
      intent: typeof parsed?.intent === "string" ? parsed.intent : input.message,
      tags,
      source: "deepseek",
    };
  } catch (error) {
    logError("AI推荐", "DeepSeek 调用失败，使用规则标签兜底。", error);
    return {
      intent: input.message,
      tags: fallbackTags,
      source: "fallback",
    };
  }
}

function extractJson(raw: unknown) {
  if (typeof raw !== "string") return null;

  try {
    return JSON.parse(raw);
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start === -1 || end === -1 || end <= start) return null;

    try {
      return JSON.parse(raw.slice(start, end + 1));
    } catch {
      logWarn("AI推荐", "DeepSeek 返回内容无法直接解析为 JSON。", {
        raw,
      });
      return null;
    }
  }
}

function normalizeTags(value: unknown) {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 6);
}

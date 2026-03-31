type LogLevel = "info" | "warn" | "error";

function formatPrefix(scope: string, level: LogLevel) {
  const runtime = typeof window === "undefined" ? "服务端" : "客户端";
  const levelText =
    level === "info" ? "信息" : level === "warn" ? "警告" : "错误";
  return `[${runtime}][${scope}][${levelText}]`;
}

function formatPayload(payload?: unknown) {
  if (payload === undefined) return undefined;
  if (payload instanceof Error) {
    return {
      name: payload.name,
      message: payload.message,
      stack: payload.stack,
    };
  }
  return payload;
}

function emit(level: LogLevel, scope: string, message: string, payload?: unknown) {
  const prefix = formatPrefix(scope, level);
  const formattedPayload = formatPayload(payload);

  if (level === "warn") {
    console.warn(prefix, message, formattedPayload ?? "");
    return;
  }

  if (level === "error") {
    console.error(prefix, message, formattedPayload ?? "");
    return;
  }

  console.info(prefix, message, formattedPayload ?? "");
}

export function logInfo(scope: string, message: string, payload?: unknown) {
  emit("info", scope, message, payload);
}

export function logWarn(scope: string, message: string, payload?: unknown) {
  emit("warn", scope, message, payload);
}

export function logError(scope: string, message: string, payload?: unknown) {
  emit("error", scope, message, payload);
}

export function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return String(error);
}


type LogLevel = "info" | "warn" | "error";

const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|pin|authorization|cookie|apikey|api_key)/i;

export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) return value;

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...(process.env.NODE_ENV !== "production" && { stack: value.stack }),
    };
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, depth + 1));
  }

  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = redactSensitiveData(val, depth + 1);
      }
    }
    return out;
  }

  return value;
}

function emit(
  level: LogLevel,
  event: string,
  context?: Record<string, unknown>
): void {
  const payload = {
    level,
    event,
    timestamp: new Date().toISOString(),
    ...(context ? { context: redactSensitiveData(context) } : {}),
  };

  const sink =
    level === "error"
      ? console.error
      : level === "warn"
        ? console.warn
        : console.info;

  if (process.env.NODE_ENV === "production") {
    sink(JSON.stringify(payload));
  } else {
    sink(`[${level.toUpperCase()}] ${event}`, context ? redactSensitiveData(context) : "");
  }
}

export const logger = {
  info: (event: string, context?: Record<string, unknown>) =>
    emit("info", event, context),
  warn: (event: string, context?: Record<string, unknown>) =>
    emit("warn", event, context),
  error: (event: string, context?: Record<string, unknown>) =>
    emit("error", event, context),
};

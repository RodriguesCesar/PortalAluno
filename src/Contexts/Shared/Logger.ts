type LogLevel = "info" | "warn" | "error";

type LogMeta = Record<string, unknown>;

function serializeError(error: unknown): unknown {
  if (!(error instanceof Error)) {
    return error;
  }

  return {
    name: error.name,
    message: error.message,
    stack: error.stack
  };
}

function serializeMeta(meta?: LogMeta): LogMeta | undefined {
  if (!meta) return undefined;

  const serializedEntries = Object.entries(meta).map(([key, value]) => {
    if (value instanceof Error) {
      return [key, serializeError(value)] as const;
    }

    return [key, value] as const;
  });

  return Object.fromEntries(serializedEntries);
}

function writeLog(level: LogLevel, message: string, meta?: LogMeta): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(meta ? { meta: serializeMeta(meta) } : {})
  };

  const line = JSON.stringify(payload);

  if (level === "error") {
    console.error(line);
    return;
  }

  if (level === "warn") {
    console.warn(line);
    return;
  }

  console.log(line);
}

export const logger = {
  info(message: string, meta?: LogMeta): void {
    writeLog("info", message, meta);
  },
  warn(message: string, meta?: LogMeta): void {
    writeLog("warn", message, meta);
  },
  error(message: string, meta?: LogMeta): void {
    writeLog("error", message, meta);
  }
};

export type LogLevel = "info" | "warn" | "error";
export type LogMeta = Record<string, unknown>;

export interface Logger {
  info(event: string, meta?: LogMeta): void;
  warn(event: string, meta?: LogMeta): void;
  error(event: string, meta?: LogMeta): void;
}

export function createLogger(service: string): Logger {
  const write = (level: LogLevel, event: string, meta: LogMeta = {}) => {
    const error = meta.error instanceof Error
      ? { name: meta.error.name, message: meta.error.message, stack: meta.error.stack }
      : meta.error;
    const entry = {
      timestamp: new Date().toISOString(),
      service,
      level,
      event,
      ...meta,
      ...(error ? { error } : {})
    };
    const line = JSON.stringify(entry);
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  };

  return {
    info: (event, meta) => write("info", event, meta),
    warn: (event, meta) => write("warn", event, meta),
    error: (event, meta) => write("error", event, meta)
  };
}

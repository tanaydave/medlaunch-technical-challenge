export interface LogContext {
  requestId?: string;
  userId?: string;
  route?: string;
  [key: string]: unknown;
}

const write = (level: "INFO" | "ERROR", message: string, context?: LogContext): void => {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...context
  };
  console.log(JSON.stringify(entry));
};

export const logger = {
  info: (message: string, context?: LogContext): void => write("INFO", message, context),
  error: (message: string, context?: LogContext): void => write("ERROR", message, context)
};

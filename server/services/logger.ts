import pino from "pino";
import { config } from "../config/environment.js";
import { storage } from "../storage.js";
import { randomUUID } from "crypto";

const logger = pino({
  level: config.LOG_LEVEL,
  transport: config.NODE_ENV === "development" ? {
    target: "pino-pretty",
    options: {
      colorize: true,
      translateTime: "HH:MM:ss.l",
      ignore: "pid,hostname",
    }
  } : undefined,
});

export class Logger {
  private correlationId?: string;

  constructor(correlationId?: string) {
    this.correlationId = correlationId || randomUUID().slice(0, 8);
  }

  private async persistLog(level: string, message: string, metadata?: any) {
    try {
      await storage.createLog({
        level,
        correlationId: this.correlationId || null,
        message,
        metadata: metadata || null,
      });
    } catch (error) {
      // Don't fail the main operation if logging fails
      console.error("Failed to persist log:", error);
    }
  }

  info(message: string, metadata?: any) {
    const logData = { correlationId: this.correlationId, ...metadata };
    logger.info(logData, message);
    this.persistLog("info", message, metadata);
  }

  warn(message: string, metadata?: any) {
    const logData = { correlationId: this.correlationId, ...metadata };
    logger.warn(logData, message);
    this.persistLog("warning", message, metadata);
  }

  error(message: string, metadata?: any) {
    const logData = { correlationId: this.correlationId, ...metadata };
    logger.error(logData, message);
    this.persistLog("error", message, metadata);
  }

  success(message: string, metadata?: any) {
    const logData = { correlationId: this.correlationId, ...metadata };
    logger.info(logData, `SUCCESS: ${message}`);
    this.persistLog("success", message, metadata);
  }

  setCorrelationId(correlationId: string) {
    this.correlationId = correlationId;
  }

  getCorrelationId(): string {
    return this.correlationId || "";
  }
}

export const createLogger = (correlationId?: string) => new Logger(correlationId);
export const defaultLogger = new Logger();

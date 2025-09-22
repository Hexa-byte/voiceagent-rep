import { randomUUID } from "crypto";
import { storage } from "../storage.js";
import { Logger, createLogger } from "./logger.js";
import { CallSession, InsertCallSession } from "@shared/schema";

export interface SessionData {
  sessionId: string;
  phoneNumber: string;
  language: string;
  status: "active" | "idle" | "completed" | "error";
  startTime: Date;
  lastActivity?: string;
  metadata?: any;
  logger: Logger;
}

export class SessionManager {
  private sessions: Map<string, SessionData> = new Map();

  async createSession(phoneNumber: string, language: string = "en"): Promise<SessionData> {
    const sessionId = `SESSION_${randomUUID().slice(0, 8)}`;
    const logger = createLogger(sessionId.split("_")[1]);
    
    const sessionData: SessionData = {
      sessionId,
      phoneNumber,
      language,
      status: "active",
      startTime: new Date(),
      logger,
    };

    // Store in memory
    this.sessions.set(sessionId, sessionData);

    // Persist to storage
    const callSession: InsertCallSession = {
      sessionId,
      phoneNumber,
      language,
      status: "active",
      lastActivity: null,
      metadata: null,
    };

    await storage.createCallSession(callSession);

    logger.info(`New session created for ${phoneNumber}`, {
      sessionId,
      phoneNumber,
      language,
    });

    return sessionData;
  }

  async getSession(sessionId: string): Promise<SessionData | undefined> {
    return this.sessions.get(sessionId);
  }

  async updateSession(sessionId: string, updates: Partial<SessionData>): Promise<SessionData | undefined> {
    const session = this.sessions.get(sessionId);
    if (!session) return undefined;

    const updatedSession = { ...session, ...updates };
    this.sessions.set(sessionId, updatedSession);

    // Update in storage
    await storage.updateCallSession(sessionId, {
      status: updatedSession.status,
      lastActivity: updatedSession.lastActivity || null,
      metadata: updatedSession.metadata || null,
    });

    return updatedSession;
  }

  async endSession(sessionId: string, reason: string = "completed"): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    const duration = Math.floor((Date.now() - session.startTime.getTime()) / 1000);

    // Update session status
    session.status = reason === "error" ? "error" : "completed";
    session.logger.info(`Session ended: ${reason}`, { duration, reason });

    // Update in storage with end time and duration
    await storage.updateCallSession(sessionId, {
      status: session.status,
      endTime: new Date(),
      duration,
    });

    // Remove from memory
    this.sessions.delete(sessionId);
  }

  async getActiveSessions(): Promise<SessionData[]> {
    return Array.from(this.sessions.values()).filter(
      session => session.status === "active" || session.status === "idle"
    );
  }

  async getSessionCount(): Promise<number> {
    return this.sessions.size;
  }

  async updateActivity(sessionId: string, activity: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    session.lastActivity = activity;
    await this.updateSession(sessionId, { lastActivity: activity });
  }
}

export const sessionManager = new SessionManager();

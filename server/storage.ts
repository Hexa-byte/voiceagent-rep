import { type User, type InsertUser, type CallSession, type InsertCallSession, type SystemMetrics, type InsertSystemMetrics, type SystemLog, type InsertSystemLog, type SystemConfig, type InsertSystemConfig } from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  // Call Sessions
  getCallSession(sessionId: string): Promise<CallSession | undefined>;
  createCallSession(session: InsertCallSession): Promise<CallSession>;
  updateCallSession(sessionId: string, updates: Partial<CallSession>): Promise<CallSession | undefined>;
  deleteCallSession(sessionId: string): Promise<boolean>;
  getActiveCallSessions(): Promise<CallSession[]>;

  // System Metrics
  getLatestMetrics(): Promise<SystemMetrics | undefined>;
  createMetrics(metrics: InsertSystemMetrics): Promise<SystemMetrics>;

  // System Logs
  createLog(log: InsertSystemLog): Promise<SystemLog>;
  getLogs(limit?: number, level?: string): Promise<SystemLog[]>;

  // System Config
  getConfig(key: string): Promise<SystemConfig | undefined>;
  setConfig(config: InsertSystemConfig): Promise<SystemConfig>;
  getAllConfig(): Promise<SystemConfig[]>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private callSessions: Map<string, CallSession>;
  private systemMetrics: SystemMetrics[];
  private systemLogs: SystemLog[];
  private systemConfig: Map<string, SystemConfig>;

  constructor() {
    this.users = new Map();
    this.callSessions = new Map();
    this.systemMetrics = [];
    this.systemLogs = [];
    this.systemConfig = new Map();

    // Initialize default config
    this.initializeDefaultConfig();
  }

  private initializeDefaultConfig() {
    const defaultConfigs = [
      { key: "businessHours", value: "5-9PM dining, 9PM-2AM nightclub", description: "Business operating hours" },
      { key: "phoneNumber", value: "(312) 555-1234", description: "Primary business phone number" },
      { key: "maxConcurrentCalls", value: "10", description: "Maximum concurrent calls allowed" },
      { key: "systemPrompt", value: "You are a reservations concierge. Use tools for facts; never guess availability. Ask for one missing detail at a time. Keep replies under 2 sentences. Timezone: America/Chicago. Confirm date, time, party, name, phone before booking.", description: "System prompt for AI agent" },
    ];

    defaultConfigs.forEach(config => {
      const configEntry: SystemConfig = {
        id: randomUUID(),
        ...config,
        updatedAt: new Date(),
      };
      this.systemConfig.set(config.key, configEntry);
    });
  }

  // Users
  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  // Call Sessions
  async getCallSession(sessionId: string): Promise<CallSession | undefined> {
    return this.callSessions.get(sessionId);
  }

  async createCallSession(session: InsertCallSession): Promise<CallSession> {
    const id = randomUUID();
    const callSession: CallSession = {
      id,
      ...session,
      status: session.status || "active",
      startTime: new Date(),
      endTime: null,
      duration: null,
      metadata: session.metadata || null,
    };
    this.callSessions.set(session.sessionId, callSession);
    return callSession;
  }

  async updateCallSession(sessionId: string, updates: Partial<CallSession>): Promise<CallSession | undefined> {
    const session = this.callSessions.get(sessionId);
    if (!session) return undefined;

    const updated = { ...session, ...updates };
    this.callSessions.set(sessionId, updated);
    return updated;
  }

  async deleteCallSession(sessionId: string): Promise<boolean> {
    return this.callSessions.delete(sessionId);
  }

  async getActiveCallSessions(): Promise<CallSession[]> {
    return Array.from(this.callSessions.values()).filter(
      session => session.status === "active" || session.status === "idle"
    );
  }

  // System Metrics
  async getLatestMetrics(): Promise<SystemMetrics | undefined> {
    return this.systemMetrics[this.systemMetrics.length - 1];
  }

  async createMetrics(metrics: InsertSystemMetrics): Promise<SystemMetrics> {
    const id = randomUUID();
    const systemMetrics: SystemMetrics = {
      id,
      timestamp: new Date(),
      activeCalls: metrics.activeCalls || 0,
      avgResponseTime: metrics.avgResponseTime || 0,
      successRate: metrics.successRate || 0,
      totalSessions: metrics.totalSessions || 0,
    };
    this.systemMetrics.push(systemMetrics);
    
    // Keep only last 100 metrics entries
    if (this.systemMetrics.length > 100) {
      this.systemMetrics = this.systemMetrics.slice(-100);
    }
    
    return systemMetrics;
  }

  // System Logs
  async createLog(log: InsertSystemLog): Promise<SystemLog> {
    const id = randomUUID();
    const systemLog: SystemLog = {
      id,
      timestamp: new Date(),
      level: log.level,
      correlationId: log.correlationId || null,
      message: log.message,
      metadata: log.metadata || null,
    };
    this.systemLogs.push(systemLog);
    
    // Keep only last 1000 log entries
    if (this.systemLogs.length > 1000) {
      this.systemLogs = this.systemLogs.slice(-1000);
    }
    
    return systemLog;
  }

  async getLogs(limit: number = 50, level?: string): Promise<SystemLog[]> {
    let logs = [...this.systemLogs].reverse(); // Most recent first
    
    if (level && level !== "all") {
      logs = logs.filter(log => log.level === level);
    }
    
    return logs.slice(0, limit);
  }

  // System Config
  async getConfig(key: string): Promise<SystemConfig | undefined> {
    return this.systemConfig.get(key);
  }

  async setConfig(config: InsertSystemConfig): Promise<SystemConfig> {
    const existing = this.systemConfig.get(config.key);
    const systemConfig: SystemConfig = {
      id: existing?.id || randomUUID(),
      key: config.key,
      value: config.value,
      description: config.description || null,
      updatedAt: new Date(),
    };
    this.systemConfig.set(config.key, systemConfig);
    return systemConfig;
  }

  async getAllConfig(): Promise<SystemConfig[]> {
    return Array.from(this.systemConfig.values());
  }
}

export const storage = new MemStorage();

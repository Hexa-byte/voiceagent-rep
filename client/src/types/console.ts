export interface DashboardMetrics {
  activeCalls: number;
  avgResponseTime: number;
  successRate: number;
  totalSessions: number;
  timestamp?: string;
}

export interface ActiveCall {
  sessionId: string;
  phoneNumber: string;
  language: string;
  status: 'active' | 'idle' | 'completed' | 'error';
  duration: number;
  lastActivity: string;
}

export interface SystemLog {
  id: string;
  timestamp: Date;
  level: 'info' | 'warning' | 'error' | 'success';
  correlationId: string | null;
  message: string;
  metadata?: any;
}

export interface SystemConfig {
  id: string;
  key: string;
  value: string;
  description?: string;
  updatedAt: Date;
}

export interface DashboardUpdate {
  type: 'dashboard_update';
  data: {
    activeCalls: number;
    sessions: ActiveCall[];
    metrics: DashboardMetrics;
    logs: SystemLog[];
  };
}

export interface WebSocketMessage {
  type: string;
  data?: any;
}

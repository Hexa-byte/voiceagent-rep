import { useState, useEffect } from 'react';
import { useWebSocket } from '../hooks/use-websocket';
import { apiRequest } from '../lib/queryClient';
import { Sidebar } from '../components/sidebar';
import { Header } from '../components/header';
import { MetricsGrid } from '../components/metrics-grid';
import { ActiveCallsPanel } from '../components/active-calls-panel';
import { SystemMonitoring } from '../components/system-monitoring';
import { LogsViewer } from '../components/logs-viewer';
import { DashboardMetrics, ActiveCall, SystemLog, SystemConfig } from '../types/console';

export default function Dashboard() {
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    activeCalls: 0,
    avgResponseTime: 342,
    successRate: 9420,
    totalSessions: 1247,
  });
  
  const [activeCalls, setActiveCalls] = useState<ActiveCall[]>([]);
  const [logs, setLogs] = useState<SystemLog[]>([]);
  const [config, setConfig] = useState<SystemConfig[]>([]);
  const [systemStatus, setSystemStatus] = useState({
    uptime: '47h 23m',
    memory: '234MB',
  });

  const { isConnected, lastMessage } = useWebSocket('/ws');

  // Handle WebSocket messages
  useEffect(() => {
    if (lastMessage && lastMessage.type === 'dashboard_update') {
      const data = lastMessage.data;
      
      setMetrics(data.metrics);
      setActiveCalls(data.sessions);
      setLogs(data.logs);
    }
  }, [lastMessage]);

  // Load initial data
  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    try {
      const [metricsRes, configRes, logsRes] = await Promise.all([
        apiRequest('GET', '/api/metrics'),
        apiRequest('GET', '/api/config'),
        apiRequest('GET', '/api/logs?limit=20'),
      ]);

      const metricsData = await metricsRes.json();
      const configData = await configRes.json();
      const logsData = await logsRes.json();

      setMetrics(metricsData);
      setConfig(configData);
      setLogs(logsData);
    } catch (error) {
      console.error('Failed to load initial data:', error);
    }
  };

  const handleEndCall = async (sessionId: string) => {
    try {
      await apiRequest('POST', `/api/sessions/${sessionId}/end`);
      setActiveCalls(prev => prev.filter(call => call.sessionId !== sessionId));
    } catch (error) {
      console.error('Failed to end call:', error);
    }
  };

  const handleConfigUpdate = async (key: string, value: string) => {
    try {
      await apiRequest('POST', '/api/config', { key, value });
      setConfig(prev => prev.map(item => 
        item.key === key ? { ...item, value } : item
      ));
    } catch (error) {
      console.error('Failed to update config:', error);
    }
  };

  const handleLogLevelFilter = async (level: string) => {
    try {
      const response = await apiRequest('GET', `/api/logs?limit=50&level=${level}`);
      const logsData = await response.json();
      setLogs(logsData);
    } catch (error) {
      console.error('Failed to filter logs:', error);
    }
  };

  return (
    <div className="min-h-screen flex bg-background text-foreground" data-testid="dashboard">
      <Sidebar isConnected={isConnected} systemStatus={systemStatus} />
      
      <div className="flex-1 flex flex-col">
        <Header environment="Production" />
        
        <main className="flex-1 p-6 overflow-auto">
          <MetricsGrid metrics={metrics} />
          
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <ActiveCallsPanel calls={activeCalls} onEndCall={handleEndCall} />
            <SystemMonitoring config={config} onConfigUpdate={handleConfigUpdate} />
          </div>
          
          <LogsViewer logs={logs} onLevelFilter={handleLogLevelFilter} />
        </main>
      </div>
    </div>
  );
}

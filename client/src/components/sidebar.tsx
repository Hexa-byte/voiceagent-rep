import { useState } from 'react';

interface SidebarProps {
  isConnected: boolean;
  systemStatus: {
    uptime: string;
    memory: string;
  };
}

export function Sidebar({ isConnected, systemStatus }: SidebarProps) {
  const [activeTab, setActiveTab] = useState('dashboard');

  const navItems = [
    { id: 'dashboard', icon: 'fas fa-tachometer-alt', label: 'Dashboard' },
    { id: 'calls', icon: 'fas fa-phone-volume', label: 'Active Calls' },
    { id: 'logs', icon: 'fas fa-list-ul', label: 'Logs' },
    { id: 'config', icon: 'fas fa-cogs', label: 'Configuration' },
    { id: 'integrations', icon: 'fas fa-plug', label: 'Integrations' },
    { id: 'analytics', icon: 'fas fa-chart-line', label: 'Analytics' },
  ];

  return (
    <div className="w-64 bg-card border-r border-border flex flex-col" data-testid="sidebar">
      <div className="p-6 border-b border-border">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
            <i className="fas fa-phone text-primary-foreground"></i>
          </div>
          <div>
            <h1 className="text-lg font-semibold text-foreground">AI Concierge</h1>
            <p className="text-sm text-muted-foreground">Console v2.1.0</p>
          </div>
        </div>
      </div>
      
      <nav className="flex-1 p-4 space-y-2">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`w-full flex items-center space-x-3 px-3 py-2 rounded-md transition-colors text-left ${
              activeTab === item.id
                ? 'bg-accent text-accent-foreground font-medium'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
            data-testid={`nav-${item.id}`}
          >
            <i className={`${item.icon} w-5`}></i>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="p-4 border-t border-border">
        <div className="bg-muted rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-foreground">System Status</span>
            <div className="flex items-center space-x-1">
              <div 
                className={`w-2 h-2 rounded-full ${
                  isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'
                }`}
                data-testid="status-indicator"
              ></div>
              <span className="text-xs text-muted-foreground">
                {isConnected ? 'Online' : 'Offline'}
              </span>
            </div>
          </div>
          <div className="space-y-1 text-xs text-muted-foreground">
            <div className="flex justify-between">
              <span>Uptime</span>
              <span data-testid="system-uptime">{systemStatus.uptime}</span>
            </div>
            <div className="flex justify-between">
              <span>Memory</span>
              <span data-testid="system-memory">{systemStatus.memory}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

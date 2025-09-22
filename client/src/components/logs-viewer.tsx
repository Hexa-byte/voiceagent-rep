import { useState } from 'react';
import { SystemLog } from '../types/console';

interface LogsViewerProps {
  logs: SystemLog[];
  onLevelFilter: (level: string) => void;
}

export function LogsViewer({ logs, onLevelFilter }: LogsViewerProps) {
  const [selectedLevel, setSelectedLevel] = useState('all');
  const [isPaused, setIsPaused] = useState(false);

  const handleLevelChange = (level: string) => {
    setSelectedLevel(level);
    onLevelFilter(level);
  };

  const formatTimestamp = (timestamp: Date): string => {
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
    });
  };

  const getLevelBadgeClass = (level: string): string => {
    switch (level) {
      case 'info': return 'bg-primary/20 text-primary';
      case 'success': return 'bg-green-500/20 text-green-500';
      case 'warning': return 'bg-yellow-500/20 text-yellow-500';
      case 'error': return 'bg-red-500/20 text-red-500';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  const getLogEntryClass = (level: string): string => {
    const baseClass = 'log-entry p-4 border-b border-border hover:bg-muted/50 transition-colors';
    return `${baseClass} ${level}`;
  };

  return (
    <div className="mt-8 bg-card rounded-lg border border-border" data-testid="logs-viewer">
      <div className="p-6 border-b border-border">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-foreground">Real-time Logs</h3>
          <div className="flex items-center space-x-3">
            <select 
              className="px-3 py-1 bg-input border border-border rounded-md text-sm text-foreground"
              value={selectedLevel}
              onChange={(e) => handleLevelChange(e.target.value)}
              data-testid="select-log-level"
            >
              <option value="all">All Levels</option>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="error">Error</option>
              <option value="success">Success</option>
            </select>
            <button 
              onClick={() => setIsPaused(!isPaused)}
              className="px-3 py-1 text-xs bg-muted text-muted-foreground rounded-md hover:bg-secondary transition-colors"
              data-testid="button-pause-logs"
            >
              <i className={`fas fa-${isPaused ? 'play' : 'pause'} mr-1`}></i>
              {isPaused ? 'Resume' : 'Pause'}
            </button>
            <button 
              className="px-3 py-1 text-xs bg-muted text-muted-foreground rounded-md hover:bg-secondary transition-colors"
              data-testid="button-export-logs"
            >
              <i className="fas fa-download mr-1"></i>
              Export
            </button>
          </div>
        </div>
      </div>
      <div className="max-h-96 overflow-y-auto font-mono text-sm" data-testid="logs-container">
        {logs.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <i className="fas fa-file-alt text-4xl mb-4 opacity-50"></i>
            <p>No logs available</p>
          </div>
        ) : (
          logs.map((log) => (
            <div 
              key={log.id}
              className={getLogEntryClass(log.level)}
              data-testid={`log-entry-${log.id}`}
            >
              <div className="flex items-start space-x-3">
                <span className="text-muted-foreground shrink-0" data-testid={`log-timestamp-${log.id}`}>
                  {formatTimestamp(log.timestamp)}
                </span>
                <span className={`px-2 py-0.5 rounded text-xs font-medium shrink-0 uppercase ${getLevelBadgeClass(log.level)}`}>
                  {log.level}
                </span>
                {log.correlationId && (
                  <span className="text-primary text-xs bg-primary/10 px-2 py-0.5 rounded shrink-0" data-testid={`log-correlation-${log.id}`}>
                    {log.correlationId}
                  </span>
                )}
                <span className="text-foreground flex-1" data-testid={`log-message-${log.id}`}>
                  {log.message}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

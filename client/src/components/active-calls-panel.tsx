import { ActiveCall } from '../types/console';

interface ActiveCallsPanelProps {
  calls: ActiveCall[];
  onEndCall: (sessionId: string) => void;
}

export function ActiveCallsPanel({ calls, onEndCall }: ActiveCallsPanelProps) {
  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getStatusIndicator = (status: string): string => {
    switch (status) {
      case 'active': return 'status-active';
      case 'idle': return 'status-idle';
      case 'error': return 'status-error';
      default: return 'status-offline';
    }
  };

  const getProgressWidth = (status: string, duration: number): number => {
    switch (status) {
      case 'active': return Math.min((duration / 300) * 100, 100); // Max at 5 minutes
      case 'idle': return 15;
      case 'error': return 100;
      default: return 0;
    }
  };

  return (
    <div className="xl:col-span-2 bg-card rounded-lg border border-border" data-testid="active-calls-panel">
      <div className="p-6 border-b border-border">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-foreground">Active Calls</h3>
          <div className="flex items-center space-x-2">
            <span className="text-sm text-muted-foreground">Auto-refresh</span>
            <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center animate-pulse">
              <div className="w-2 h-2 bg-white rounded-full"></div>
            </div>
          </div>
        </div>
      </div>
      <div className="p-6">
        {calls.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground" data-testid="no-active-calls">
            <i className="fas fa-phone-slash text-4xl mb-4 opacity-50"></i>
            <p>No active calls</p>
          </div>
        ) : (
          <div className="space-y-4">
            {calls.map((call) => (
              <div 
                key={call.sessionId}
                className="flex items-center space-x-4 p-4 bg-muted rounded-lg fade-in"
                data-testid={`call-${call.sessionId}`}
              >
                <div className="flex items-center space-x-3">
                  <div className={`status-indicator ${getStatusIndicator(call.status)}`}></div>
                  <div>
                    <p className="font-medium text-foreground" data-testid={`call-session-${call.sessionId}`}>
                      {call.sessionId}
                    </p>
                    <p className="text-sm text-muted-foreground" data-testid={`call-phone-${call.sessionId}`}>
                      {call.phoneNumber}
                    </p>
                  </div>
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-foreground">{call.language}</span>
                    <span className="text-sm text-muted-foreground" data-testid={`call-duration-${call.sessionId}`}>
                      {formatDuration(call.duration)}
                    </span>
                  </div>
                  <div className="w-full bg-secondary rounded-full h-2">
                    <div 
                      className={`h-2 rounded-full transition-all duration-300 ${
                        call.status === 'active' ? 'bg-primary' : 
                        call.status === 'idle' ? 'bg-yellow-500' : 'bg-red-500'
                      }`}
                      style={{ width: `${getProgressWidth(call.status, call.duration)}%` }}
                    ></div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1" data-testid={`call-activity-${call.sessionId}`}>
                    {call.lastActivity}
                  </p>
                </div>
                <button 
                  onClick={() => onEndCall(call.sessionId)}
                  className="px-3 py-1 text-xs bg-destructive/10 text-destructive rounded-md hover:bg-destructive/20 transition-colors"
                  data-testid={`button-end-call-${call.sessionId}`}
                >
                  End Call
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

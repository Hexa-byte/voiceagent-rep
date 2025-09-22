interface HeaderProps {
  environment: string;
}

export function Header({ environment }: HeaderProps) {
  return (
    <header className="bg-card border-b border-border px-6 py-4" data-testid="header">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-foreground">Dashboard</h2>
          <p className="text-muted-foreground">Real-time monitoring and control panel</p>
        </div>
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2 bg-muted px-3 py-2 rounded-md">
            <i className="fas fa-server text-primary"></i>
            <span className="text-sm font-medium" data-testid="environment-badge">
              {environment}
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <button 
              className="p-2 text-muted-foreground hover:text-foreground transition-colors"
              data-testid="button-notifications"
            >
              <i className="fas fa-bell"></i>
            </button>
            <button 
              className="p-2 text-muted-foreground hover:text-foreground transition-colors"
              data-testid="button-refresh"
            >
              <i className="fas fa-sync-alt"></i>
            </button>
            <button 
              className="p-2 text-muted-foreground hover:text-foreground transition-colors"
              data-testid="button-profile"
            >
              <i className="fas fa-user-circle"></i>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

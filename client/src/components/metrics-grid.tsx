import { DashboardMetrics } from '../types/console';

interface MetricsGridProps {
  metrics: DashboardMetrics;
}

export function MetricsGrid({ metrics }: MetricsGridProps) {
  const metricCards = [
    {
      title: 'Active Calls',
      value: metrics.activeCalls.toString(),
      icon: 'fas fa-phone',
      iconBg: 'bg-primary/10',
      iconColor: 'text-primary',
      change: '+12%',
      changeText: 'vs last hour',
      trend: 'up',
      testId: 'metric-active-calls'
    },
    {
      title: 'Avg Response Time',
      value: `${metrics.avgResponseTime}ms`,
      icon: 'fas fa-clock',
      iconBg: 'bg-green-500/10',
      iconColor: 'text-green-500',
      change: '-8%',
      changeText: 'improved',
      trend: 'down',
      testId: 'metric-response-time'
    },
    {
      title: 'Success Rate',
      value: `${(metrics.successRate / 100).toFixed(1)}%`,
      icon: 'fas fa-check-circle',
      iconBg: 'bg-yellow-500/10',
      iconColor: 'text-yellow-500',
      change: '+2.1%',
      changeText: 'vs yesterday',
      trend: 'up',
      testId: 'metric-success-rate'
    },
    {
      title: 'Total Sessions',
      value: metrics.totalSessions.toLocaleString(),
      icon: 'fas fa-users',
      iconBg: 'bg-purple-500/10',
      iconColor: 'text-purple-500',
      change: '+18%',
      changeText: 'vs last week',
      trend: 'up',
      testId: 'metric-total-sessions'
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8" data-testid="metrics-grid">
      {metricCards.map((metric) => (
        <div 
          key={metric.testId}
          className="metric-card rounded-lg border border-border p-6"
          data-testid={metric.testId}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">{metric.title}</p>
              <p className="text-3xl font-bold text-foreground" data-testid={`${metric.testId}-value`}>
                {metric.value}
              </p>
            </div>
            <div className={`w-12 h-12 ${metric.iconBg} rounded-lg flex items-center justify-center`}>
              <i className={`${metric.icon} ${metric.iconColor} text-xl`}></i>
            </div>
          </div>
          <div className="mt-4 flex items-center text-sm">
            <i className={`fas fa-arrow-${metric.trend === 'up' ? 'up' : 'down'} text-green-500 mr-1`}></i>
            <span className="text-green-500 font-medium">{metric.change}</span>
            <span className="text-muted-foreground ml-1">{metric.changeText}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

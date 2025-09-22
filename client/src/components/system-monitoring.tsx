import { useState } from 'react';
import { SystemConfig } from '../types/console';

interface SystemMonitoringProps {
  config: SystemConfig[];
  onConfigUpdate: (key: string, value: string) => void;
}

export function SystemMonitoring({ config, onConfigUpdate }: SystemMonitoringProps) {
  const [configValues, setConfigValues] = useState<Record<string, string>>(() => {
    const values: Record<string, string> = {};
    config.forEach(item => {
      values[item.key] = item.value;
    });
    return values;
  });

  const [isUpdating, setIsUpdating] = useState(false);

  const handleConfigUpdate = async () => {
    setIsUpdating(true);
    
    try {
      // Update all changed config values
      const promises = Object.entries(configValues).map(([key, value]) => {
        const currentConfig = config.find(c => c.key === key);
        if (currentConfig && currentConfig.value !== value) {
          return onConfigUpdate(key, value);
        }
        return Promise.resolve();
      });
      
      await Promise.all(promises);
    } finally {
      setIsUpdating(false);
    }
  };

  const updateConfigValue = (key: string, value: string) => {
    setConfigValues(prev => ({ ...prev, [key]: value }));
  };

  const statusItems = [
    { label: 'System Prompt', status: 'active', key: 'systemPrompt' },
    { label: 'Twilio Connection', status: 'active', key: 'twilio' },
    { label: 'OpenAI Realtime', status: 'active', key: 'openai' },
    { label: 'Redis Cache', status: 'active', key: 'redis' },
  ];

  const functionItems = [
    { name: 'make_reservation', description: 'Booking system integration', status: 'active' },
    { name: 'get_availability', description: 'Real-time availability check', status: 'active' },
    { name: 'send_confirmation', description: 'SMS/Email notifications', status: 'active' },
  ];

  return (
    <div className="space-y-6" data-testid="system-monitoring">
      {/* Configuration Status */}
      <div className="bg-card rounded-lg border border-border">
        <div className="p-4 border-b border-border">
          <h3 className="text-lg font-semibold text-foreground">Configuration Status</h3>
        </div>
        <div className="p-4 space-y-4">
          {statusItems.map((item) => (
            <div key={item.key} className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{item.label}</span>
              <div className="flex items-center space-x-1">
                <div className={`status-indicator status-${item.status}`}></div>
                <span className="text-xs text-foreground capitalize">{item.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Configuration */}
      <div className="bg-card rounded-lg border border-border">
        <div className="p-4 border-b border-border">
          <h3 className="text-lg font-semibold text-foreground">Quick Configuration</h3>
        </div>
        <div className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">Business Hours</label>
            <input 
              type="text" 
              className="w-full px-3 py-2 bg-input border border-border rounded-md text-foreground text-sm"
              value={configValues.businessHours || ''}
              onChange={(e) => updateConfigValue('businessHours', e.target.value)}
              placeholder="5-9PM dining, 9PM-2AM nightclub"
              data-testid="input-business-hours"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">Phone Number</label>
            <input 
              type="text" 
              className="w-full px-3 py-2 bg-input border border-border rounded-md text-foreground text-sm"
              value={configValues.phoneNumber || ''}
              onChange={(e) => updateConfigValue('phoneNumber', e.target.value)}
              placeholder="(312) 555-1234"
              data-testid="input-phone-number"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">Max Concurrent Calls</label>
            <input 
              type="number" 
              className="w-full px-3 py-2 bg-input border border-border rounded-md text-foreground text-sm"
              value={configValues.maxConcurrentCalls || ''}
              onChange={(e) => updateConfigValue('maxConcurrentCalls', e.target.value)}
              data-testid="input-max-calls"
            />
          </div>
          <button 
            onClick={handleConfigUpdate}
            disabled={isUpdating}
            className="w-full px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors text-sm font-medium disabled:opacity-50"
            data-testid="button-update-config"
          >
            {isUpdating ? 'Updating...' : 'Update Configuration'}
          </button>
        </div>
      </div>

      {/* Function Calling Status */}
      <div className="bg-card rounded-lg border border-border">
        <div className="p-4 border-b border-border">
          <h3 className="text-lg font-semibold text-foreground">Function Calling</h3>
        </div>
        <div className="p-4 space-y-3">
          {functionItems.map((func) => (
            <div key={func.name} className="flex items-center justify-between p-3 bg-muted rounded-md">
              <div>
                <p className="text-sm font-medium text-foreground">{func.name}</p>
                <p className="text-xs text-muted-foreground">{func.description}</p>
              </div>
              <div className={`status-indicator status-${func.status}`}></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

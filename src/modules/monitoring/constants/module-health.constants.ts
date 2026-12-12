export const MONITORED_MODULES = [
  {
    name: 'system',
    label: 'System',
    configurable: false,
  },
  {
    name: 'community',
    label: 'Community',
    configurable: true,
  },
  {
    name: 'channel-automation',
    label: 'Channel Automation',
    configurable: true,
  },
  {
    name: 'voice',
    label: 'Voice Management',
    configurable: true,
  },
  {
    name: 'moderation',
    label: 'Moderation',
    configurable: true,
  },
  {
    name: 'ticket',
    label: 'Ticket & Support',
    configurable: true,
  },
  {
    name: 'monitoring',
    label: 'Monitoring',
    configurable: false,
  },
] as const;

export type MonitoredModule = (typeof MONITORED_MODULES)[number];
export type ConfigurationSource = 'discord' | 'internal' | 'system';

export interface ConfigurationActor {
  actorId: string | null;
  source: ConfigurationSource;
}

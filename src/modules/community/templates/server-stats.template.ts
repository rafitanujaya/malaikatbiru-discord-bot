export const SERVER_STATS_CATEGORY_NAME = '✦ COMMUNITY STATS';

export interface ServerStatsSnapshot {
  readonly adventurers: number;
  readonly bots: number;
}

const numberFormatter = new Intl.NumberFormat('en-US');

export function createAdventurersChannelName(count: number): string {
  return `「💙」Adventurers: ${numberFormatter.format(count)}`;
}

export function createBotsChannelName(count: number): string {
  return `「🤖」Bots: ${numberFormatter.format(count)}`;
}

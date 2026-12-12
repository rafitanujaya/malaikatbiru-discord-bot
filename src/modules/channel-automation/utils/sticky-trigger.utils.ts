import type { ChannelAutomationState } from '../../../infrastructure/database/schema/index.js';

import type { StickyMessageConfig } from '../schemas/channel-automation-config.schema.js';

export function shouldRefreshSticky(
  state: ChannelAutomationState,
  config: StickyMessageConfig,
  now: number = Date.now(),
): boolean {
  if (!config.enabled || !config.message) {
    return false;
  }

  if (!state.stickyMessageId || !state.stickyLastPostedAt) {
    return true;
  }

  const thresholdReached = state.stickyMessageCount >= config.messageThreshold;

  const elapsedMs = now - state.stickyLastPostedAt.getTime();

  const cooldownReached = elapsedMs >= config.cooldownSeconds * 1000;

  return thresholdReached && cooldownReached;
}

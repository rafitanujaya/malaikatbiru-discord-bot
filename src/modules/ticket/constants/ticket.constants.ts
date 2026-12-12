export const TICKET_MODULE_NAME = 'ticket';

export const TICKET_CATEGORIES = [
  'general_support',
  'member_report',
  'moderation_appeal',
  'bug_report',
  'feedback',
] as const;

export const TICKET_STATUSES = ['open', 'closed'] as const;

export const TICKET_PROVISIONING_STATUSES = [
  'pending',
  'ready',
  'failed',
  'unknown',
  'deleted',
] as const;

export const TICKET_ACTIONS = ['claim', 'unclaim', 'close'] as const;

export const TICKET_LIMITS = {
  MIN_SUBJECT_LENGTH: 5,
  MAX_SUBJECT_LENGTH: 100,
  MIN_DESCRIPTION_LENGTH: 10,
  MAX_DESCRIPTION_LENGTH: 1500,
  DEFAULT_ACTIVE_TICKETS_PER_MEMBER: 1,
  MAX_ACTIVE_TICKETS_PER_MEMBER: 5,
  DEFAULT_ACTIVE_TICKETS_PER_GUILD: 30,
  MAX_ACTIVE_TICKETS_PER_GUILD: 40,
  MAX_STAFF_ROLES: 10,
  CREATION_COOLDOWN_MS: 60_000,
  SESSION_TTL_MS: 5 * 60 * 1000,
} as const;

export const TICKET_COMPONENT_IDS = {
  CATEGORY_SELECT: 'ticket:category-select',
  CREATE_MODAL: 'ticket:create-modal',
  CLAIM_BUTTON: 'ticket:claim',
  UNCLAIM_BUTTON: 'ticket:unclaim',
  CLOSE_BUTTON: 'ticket:close',
  CONFIRM_CLOSE_BUTTON: 'ticket:confirm-close',
  CANCEL_CLOSE_BUTTON: 'ticket:cancel-close',
  SUBJECT_INPUT: 'ticket:subject',
  DESCRIPTION_INPUT: 'ticket:description',
} as const;
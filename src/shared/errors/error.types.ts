export type ErrorCategory =
  | 'VALIDATION'
  | 'PERMISSION'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMIT'
  | 'EXTERNAL_SERVICE'
  | 'INTERNAL';

export interface AppErrorOptions {
  code: string;
  category: ErrorCategory;
  message: string;
  userMessage?: string;
  cause?: unknown;
}

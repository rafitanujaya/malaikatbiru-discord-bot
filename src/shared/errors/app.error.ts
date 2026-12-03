import type {
  AppErrorOptions,
  ErrorCategory,
} from './error.types.ts';

export class AppError extends Error {
  readonly code: string;
  readonly category: ErrorCategory;
  readonly userMessage: string | undefined;

  constructor(options: AppErrorOptions) {
    super(options.message, {
      cause: options.cause,
    });

    this.name = 'AppError';
    this.code = options.code;
    this.category = options.category;
    this.userMessage = options.userMessage;
  }
}
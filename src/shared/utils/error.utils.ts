import { AppError } from '../errors/app.error.js';

const DEFAULT_ERROR_MESSAGE =
  'Something went wrong. Please try again.';

export function getUserErrorMessage(
  error: unknown,
): string {
  if (error instanceof AppError) {
    return error.userMessage ?? DEFAULT_ERROR_MESSAGE;
  }

  return DEFAULT_ERROR_MESSAGE;
}

export function serializeError(error: unknown) {
  if (error instanceof AppError) {
    return {
      name: error.name,
      code: error.code,
      category: error.category,
      message: error.message,
    };
  }

  if (error instanceof Error) {
    return {
      name: error.name,
      code: 'UNEXPECTED_ERROR',
      category: 'INTERNAL',
    };
  }

  return {
    name: 'UnknownError',
    code: 'UNKNOWN_ERROR',
    category: 'INTERNAL',
  };
}
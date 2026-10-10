import { ERROR_STATUS, type ApiError, type ErrorCode } from '@jasdev/contracts';

/** An error that maps directly onto the standard `{ error: { code, message, requestId } }` body. */
export class HttpError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'HttpError';
    this.code = code;
    this.status = ERROR_STATUS[code];
  }
}

export function errorBody(code: ErrorCode, message: string, requestId: string): ApiError {
  return { error: { code, message, requestId } };
}

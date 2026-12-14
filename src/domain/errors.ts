export type DomainErrorCode =
  | 'INVALID_CONFIG'
  | 'FORBIDDEN_SECRET_ENV'
  | 'HTML_INJECTION_REJECTED'
  | 'CONTROL_CHAR_REJECTED'
  | 'INVALID_FORMAT'
  | 'OUT_OF_RANGE'
  | 'SENSITIVE_DATA_FORBIDDEN'
  | 'STORAGE_UNAVAILABLE'
  | 'STORAGE_QUOTA_EXCEEDED'
  | 'STORAGE_CORRUPTED'
  | 'STORAGE_PAYLOAD_TOO_LARGE';

export class DomainError extends Error {
  public readonly code: DomainErrorCode;
  public readonly field?: string;
  public readonly recoverable: boolean;
  public readonly timestamp: string;

  constructor(
    code: DomainErrorCode,
    message: string,
    options?: {field?: string; recoverable?: boolean; cause?: unknown},
  ) {
    super(message, options?.cause !== undefined ? {cause: options.cause} : undefined);
    this.name = 'DomainError';
    this.code = code;
    this.field = options?.field;
    this.recoverable = options?.recoverable ?? true;
    this.timestamp = new Date().toISOString();
  }
}

export class ConfigurationError extends DomainError {
  constructor(
    code: Extract<DomainErrorCode, 'INVALID_CONFIG' | 'FORBIDDEN_SECRET_ENV'>,
    message: string,
    field?: string,
  ) {
    super(code, message, {field, recoverable: false});
    this.name = 'ConfigurationError';
  }
}

export class ValidationError extends DomainError {
  constructor(
    code: Extract<
      DomainErrorCode,
      | 'HTML_INJECTION_REJECTED'
      | 'CONTROL_CHAR_REJECTED'
      | 'INVALID_FORMAT'
      | 'OUT_OF_RANGE'
      | 'SENSITIVE_DATA_FORBIDDEN'
    >,
    message: string,
    field?: string,
  ) {
    super(code, message, {field, recoverable: true});
    this.name = 'ValidationError';
  }
}

export class StorageDomainError extends DomainError {
  public readonly scope: 'localStorage' | 'sessionStorage';

  constructor(
    code: Extract<
      DomainErrorCode,
      | 'STORAGE_UNAVAILABLE'
      | 'STORAGE_QUOTA_EXCEEDED'
      | 'STORAGE_CORRUPTED'
      | 'STORAGE_PAYLOAD_TOO_LARGE'
    >,
    scope: 'localStorage' | 'sessionStorage',
    message: string,
    cause?: unknown,
  ) {
    super(code, message, {recoverable: true, cause});
    this.name = 'StorageDomainError';
    this.scope = scope;
  }
}

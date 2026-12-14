import {ConfigurationError, ValidationError} from '../domain/errors';

const NEWLINE_AND_TAB_REGEX = /[\r\n\t]+/g;
const CONTROL_CHARS_REGEX = /[\x00-\x1F\x7F]+/g;
const HTML_ANGLE_BRACKETS_REGEX = /[<>]/;

const FORBIDDEN_VITE_SECRET_PATTERN =
  /(SECRET|API_KEY|PRIVATE_KEY|ACCESS_KEY|TOKEN|PASSWORD|PASSCODE|CREDENTIAL|AUTH_KEY|SIGNING_KEY)/i;

const SENSITIVE_STORAGE_KEY_PATTERN =
  /^(ssn|social_?security|diagnosis|diagnoses|icd10|prescription|rx|mrn|medical_?record|insurance_?(id|number)|dob|date_?of_birth|password|passcode|pin|secret|token|jwt|bearer|api_?key|auth_?token|session_?token)$/i;

export function stripControlAndCrlf(value: string): string {
  return value
    .replace(NEWLINE_AND_TAB_REGEX, ' ')
    .replace(CONTROL_CHARS_REGEX, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function hasControlOrCrlf(value: string): boolean {
  return /[\x00-\x1F\x7F\r\n]/.test(value);
}

export function assertNoHtmlAngleBrackets(value: string, fieldName: string): void {
  if (HTML_ANGLE_BRACKETS_REGEX.test(value)) {
    throw new ValidationError(
      'HTML_INJECTION_REJECTED',
      `Field "${fieldName}" cannot contain HTML angle brackets (< or >).`,
      fieldName,
    );
  }
}

export interface TextSanitizeOptions {
  minLength?: number;
  maxLength: number;
  allowEmpty?: boolean;
  rejectControlChars?: boolean;
  pattern?: RegExp;
  patternMessage?: string;
}

export function sanitizeAndValidateText(
  rawValue: unknown,
  fieldName: string,
  options: TextSanitizeOptions,
): string {
  if (typeof rawValue !== 'string') {
    throw new ValidationError('INVALID_FORMAT', `Field "${fieldName}" must be a string.`, fieldName);
  }

  if (options.rejectControlChars && hasControlOrCrlf(rawValue)) {
    throw new ValidationError(
      'CONTROL_CHAR_REJECTED',
      `Field "${fieldName}" contains prohibited control or newline characters.`,
      fieldName,
    );
  }

  assertNoHtmlAngleBrackets(rawValue, fieldName);

  const cleaned = stripControlAndCrlf(rawValue);

  if (!options.allowEmpty && cleaned.length === 0) {
    throw new ValidationError('INVALID_FORMAT', `Field "${fieldName}" is required.`, fieldName);
  }

  if (options.minLength !== undefined && cleaned.length > 0 && cleaned.length < options.minLength) {
    throw new ValidationError(
      'OUT_OF_RANGE',
      `Field "${fieldName}" must be at least ${options.minLength} characters.`,
      fieldName,
    );
  }

  if (cleaned.length > options.maxLength) {
    throw new ValidationError(
      'OUT_OF_RANGE',
      `Field "${fieldName}" must be at most ${options.maxLength} characters.`,
      fieldName,
    );
  }

  if (options.pattern && cleaned.length > 0 && !options.pattern.test(cleaned)) {
    throw new ValidationError(
      'INVALID_FORMAT',
      options.patternMessage ?? `Field "${fieldName}" has an invalid format.`,
      fieldName,
    );
  }

  return cleaned;
}

export function isForbiddenSecretEnvName(key: string): boolean {
  return key.startsWith('VITE_') && FORBIDDEN_VITE_SECRET_PATTERN.test(key);
}

export function assertNoSecretViteEnvKeys(envRecord: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(envRecord)) {
    if (isForbiddenSecretEnvName(key) && value !== undefined && String(value).trim() !== '') {
      throw new ConfigurationError(
        'FORBIDDEN_SECRET_ENV',
        `Secret-like client environment variable "${key}" is prohibited in VITE_* scope.`,
        key,
      );
    }
  }
}

export function assertNoSensitiveStorageKeys(payload: unknown, path = 'root'): void {
  if (payload === null || typeof payload !== 'object') {
    return;
  }

  if (Array.isArray(payload)) {
    payload.forEach((item, idx) => assertNoSensitiveStorageKeys(item, `${path}[${idx}]`));
    return;
  }

  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (SENSITIVE_STORAGE_KEY_PATTERN.test(key)) {
      throw new ValidationError(
        'SENSITIVE_DATA_FORBIDDEN',
        `Sensitive medical or authentication key "${key}" is forbidden in web storage.`,
        `${path}.${key}`,
      );
    }
    assertNoSensitiveStorageKeys(value, `${path}.${key}`);
  }
}

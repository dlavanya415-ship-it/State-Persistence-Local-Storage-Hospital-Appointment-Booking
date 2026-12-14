import {CLINIC_BY_ID} from '../data/hospitalCatalog';
import {ConfigurationError} from '../domain/errors';
import {assertNoSecretViteEnvKeys, sanitizeAndValidateText} from '../lib/security';

export interface AppConfig {
  appName: string;
  supportPhone: string;
  maxBookmarks: number;
  maxStorageBytes: number;
  defaultClinicId: string;
  enableDiagnostics: boolean;
}

const DEFAULT_CONFIG: AppConfig = {
  appName: 'Meridian Health',
  supportPhone: '+1 (800) 555-0194',
  maxBookmarks: 24,
  maxStorageBytes: 32768,
  defaultClinicId: 'all',
  enableDiagnostics: true,
};

function parsePositiveInt(
  raw: unknown,
  field: string,
  min: number,
  max: number,
  fallback: number,
): number {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return fallback;
  }
  const str = String(raw).trim();
  if (!/^\d+$/.test(str)) {
    throw new ConfigurationError(
      'INVALID_CONFIG',
      `Configuration "${field}" must be a positive integer (received "${str}").`,
      field,
    );
  }
  const parsed = Number.parseInt(str, 10);
  if (parsed < min || parsed > max) {
    throw new ConfigurationError(
      'INVALID_CONFIG',
      `Configuration "${field}" must be between ${min} and ${max}.`,
      field,
    );
  }
  return parsed;
}

function parseBooleanFlag(raw: unknown, field: string, fallback: boolean): boolean {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return fallback;
  }
  const normalized = String(raw).trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  throw new ConfigurationError(
    'INVALID_CONFIG',
    `Configuration "${field}" must be "true" or "false".`,
    field,
  );
}

export function parseAppConfig(envSource: Record<string, unknown>): AppConfig {
  assertNoSecretViteEnvKeys(envSource);

  const rawAppName = envSource.VITE_APP_NAME;
  let appName = DEFAULT_CONFIG.appName;
  if (rawAppName !== undefined && String(rawAppName).trim() !== '') {
    try {
      appName = sanitizeAndValidateText(String(rawAppName), 'VITE_APP_NAME', {
        minLength: 2,
        maxLength: 60,
        rejectControlChars: true,
      });
    } catch (err) {
      throw new ConfigurationError(
        'INVALID_CONFIG',
        err instanceof Error ? err.message : 'Invalid VITE_APP_NAME.',
        'VITE_APP_NAME',
      );
    }
  }

  const rawSupportPhone = envSource.VITE_HOSPITAL_SUPPORT_PHONE;
  let supportPhone = DEFAULT_CONFIG.supportPhone;
  if (rawSupportPhone !== undefined && String(rawSupportPhone).trim() !== '') {
    try {
      supportPhone = sanitizeAndValidateText(
        String(rawSupportPhone),
        'VITE_HOSPITAL_SUPPORT_PHONE',
        {
          minLength: 7,
          maxLength: 32,
          rejectControlChars: true,
          pattern: /^[+\d()\s-]+$/,
          patternMessage: 'VITE_HOSPITAL_SUPPORT_PHONE contains disallowed characters.',
        },
      );
    } catch (err) {
      throw new ConfigurationError(
        'INVALID_CONFIG',
        err instanceof Error ? err.message : 'Invalid VITE_HOSPITAL_SUPPORT_PHONE.',
        'VITE_HOSPITAL_SUPPORT_PHONE',
      );
    }
  }

  const maxBookmarks = parsePositiveInt(
    envSource.VITE_MAX_BOOKMARKS,
    'VITE_MAX_BOOKMARKS',
    1,
    100,
    DEFAULT_CONFIG.maxBookmarks,
  );

  const maxStorageBytes = parsePositiveInt(
    envSource.VITE_MAX_STORAGE_BYTES,
    'VITE_MAX_STORAGE_BYTES',
    1024,
    524288,
    DEFAULT_CONFIG.maxStorageBytes,
  );

  const rawDefaultClinic = envSource.VITE_DEFAULT_CLINIC_ID;
  let defaultClinicId = DEFAULT_CONFIG.defaultClinicId;
  if (rawDefaultClinic !== undefined && String(rawDefaultClinic).trim() !== '') {
    const candidate = String(rawDefaultClinic).trim();
    if (candidate !== 'all' && !CLINIC_BY_ID.has(candidate)) {
      throw new ConfigurationError(
        'INVALID_CONFIG',
        `Configuration "VITE_DEFAULT_CLINIC_ID" references unknown clinic "${candidate}".`,
        'VITE_DEFAULT_CLINIC_ID',
      );
    }
    defaultClinicId = candidate;
  }

  const enableDiagnostics = parseBooleanFlag(
    envSource.VITE_ENABLE_DIAGNOSTICS,
    'VITE_ENABLE_DIAGNOSTICS',
    DEFAULT_CONFIG.enableDiagnostics,
  );

  return Object.freeze({
    appName,
    supportPhone,
    maxBookmarks,
    maxStorageBytes,
    defaultClinicId,
    enableDiagnostics,
  });
}

function getRuntimeEnv(): Record<string, unknown> {
  try {
    return (import.meta as unknown as {env?: Record<string, unknown>}).env ?? {};
  } catch {
    return {};
  }
}

export const appConfig: AppConfig = parseAppConfig(getRuntimeEnv());

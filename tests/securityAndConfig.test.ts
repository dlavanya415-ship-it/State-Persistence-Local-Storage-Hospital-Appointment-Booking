import {describe, expect, it} from 'vitest';
import {parseAppConfig} from '../src/config/appConfig';
import {ConfigurationError, ValidationError} from '../src/domain/errors';
import {
  assertNoSensitiveStorageKeys,
  isForbiddenSecretEnvName,
  sanitizeAndValidateText,
  stripControlAndCrlf,
} from '../src/lib/security';
import {
  createDefaultBookingDraft,
  createDefaultFilters,
  validateBookingDraft,
  validateDirectoryFilters,
} from '../src/lib/validation';

describe('Security sanitization, HTML/CRLF defenses, and configuration checks', () => {
  it('strips CRLF and ASCII control characters from search filters and draft notes', () => {
    expect(stripControlAndCrlf('Cardio\x00\x07logy  Clinic\r\n\t')).toBe('Cardiology Clinic');

    const cleanedFilters = validateDirectoryFilters({
      ...createDefaultFilters(),
      searchQuery: 'Dr.\r\nJenkins\x1B[31m',
    });
    expect(cleanedFilters.searchQuery).toBe('Dr. Jenkins[31m');

    const cleanedDraft = validateBookingDraft({
      ...createDefaultBookingDraft(),
      schedulingNote: 'Needs\r\nwheelchair access\x00',
    });
    expect(cleanedDraft.schedulingNote).toBe('Needs wheelchair access');
  });

  it('rejects HTML angle brackets (< and >) in text inputs and stored payloads', () => {
    expect(() =>
      sanitizeAndValidateText('<script>alert(1)</script>', 'patientName', {maxLength: 80}),
    ).toThrowError(ValidationError);

    expect(() =>
      validateDirectoryFilters({
        ...createDefaultFilters(),
        searchQuery: '<img src=x onerror=alert(1)>',
      }),
    ).toThrowError(ValidationError);

    expect(() =>
      validateBookingDraft({
        ...createDefaultBookingDraft(),
        patientName: 'Jane <b>Doe</b>',
      }),
    ).toThrowError(ValidationError);
  });

  it('blocks sensitive medical and authentication keys from web storage payloads', () => {
    const sensitivePayloads = [
      {ssn: '123-45-6789'},
      {nested: {diagnosis: 'Hypertension'}},
      {token: 'eyJhbGciOiJIUzI1NiJ9'},
      {password: 'hunter2'},
      {mrn: 'MRN-9921'},
    ];

    for (const payload of sensitivePayloads) {
      expect(() => assertNoSensitiveStorageKeys(payload)).toThrowError(ValidationError);
    }
  });

  it('validates externalized VITE_* config and rejects invalid values or secret-like keys', () => {
    const valid = parseAppConfig({
      VITE_APP_NAME: 'Meridian Health',
      VITE_HOSPITAL_SUPPORT_PHONE: '+1 (800) 555-0194',
      VITE_MAX_BOOKMARKS: '16',
      VITE_MAX_STORAGE_BYTES: '16384',
      VITE_DEFAULT_CLINIC_ID: 'north-pavilion',
      VITE_ENABLE_DIAGNOSTICS: 'true',
    });

    expect(valid.maxBookmarks).toBe(16);
    expect(valid.defaultClinicId).toBe('north-pavilion');

    expect(() =>
      parseAppConfig({
        VITE_MAX_BOOKMARKS: '-5',
      }),
    ).toThrowError(ConfigurationError);

    expect(() =>
      parseAppConfig({
        VITE_APP_NAME: '<script>Meridian</script>',
      }),
    ).toThrowError(ConfigurationError);

    expect(() =>
      parseAppConfig({
        VITE_DEFAULT_CLINIC_ID: 'unknown-campus',
      }),
    ).toThrowError(ConfigurationError);

    expect(isForbiddenSecretEnvName('VITE_API_SECRET')).toBe(true);
    expect(isForbiddenSecretEnvName('VITE_AUTH_TOKEN')).toBe(true);
    expect(isForbiddenSecretEnvName('VITE_APP_NAME')).toBe(false);

    expect(() =>
      parseAppConfig({
        VITE_PRIVATE_API_KEY: 'sk-test-12345',
      }),
    ).toThrowError(ConfigurationError);
  });
});

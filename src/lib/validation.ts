import {CLINIC_BY_ID, DOCTOR_BY_ID, SPECIALTIES} from '../data/hospitalCatalog';
import {ValidationError} from '../domain/errors';
import type {
  AppointmentVisitType,
  BookmarkState,
  BookingDraft,
  DirectoryFilters,
  SortOption,
  Specialty,
  VisitCategory,
  VisitMode,
} from '../domain/types';
import {assertNoSensitiveStorageKeys, sanitizeAndValidateText} from './security';

const VISIT_MODES: VisitMode[] = ['all', 'in-person', 'telehealth'];
const APPOINTMENT_VISIT_TYPES: AppointmentVisitType[] = ['in-person', 'telehealth'];
const SORT_OPTIONS: SortOption[] = ['next-available', 'rating', 'experience'];
const VISIT_CATEGORIES: VisitCategory[] = [
  'new-consultation',
  'follow-up',
  'annual-wellness',
  'second-opinion',
  'lab-review',
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_ALLOWED_PATTERN = /^[+\d()\s-]+$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const FILTER_ALLOWED_KEYS = new Set([
  'schemaVersion',
  'searchQuery',
  'specialty',
  'clinicId',
  'visitMode',
  'availableTodayOnly',
  'bookmarkedOnly',
  'sortBy',
]);

const BOOKMARK_ALLOWED_KEYS = new Set(['schemaVersion', 'doctorIds', 'clinicIds', 'updatedAt']);

const DRAFT_ALLOWED_KEYS = new Set([
  'schemaVersion',
  'doctorId',
  'clinicId',
  'slotId',
  'appointmentDate',
  'visitType',
  'visitCategory',
  'patientName',
  'patientEmail',
  'patientPhone',
  'schedulingNote',
  'consentConfirmed',
  'updatedAt',
]);

function assertPlainObjectWithExactKeys(
  raw: unknown,
  allowedKeys: Set<string>,
  label: string,
): Record<string, unknown> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('INVALID_FORMAT', `${label} must be a JSON object.`);
  }
  assertNoSensitiveStorageKeys(raw, label);

  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!allowedKeys.has(key)) {
      throw new ValidationError('INVALID_FORMAT', `Unexpected key "${key}" in ${label}.`, key);
    }
  }
  if (obj.schemaVersion !== 1) {
    throw new ValidationError(
      'INVALID_FORMAT',
      `${label} has unsupported schemaVersion "${String(obj.schemaVersion)}".`,
      'schemaVersion',
    );
  }
  return obj;
}

export function createDefaultFilters(defaultClinicId = 'all'): DirectoryFilters {
  return {
    schemaVersion: 1,
    searchQuery: '',
    specialty: 'all',
    clinicId: defaultClinicId === 'all' || CLINIC_BY_ID.has(defaultClinicId) ? defaultClinicId : 'all',
    visitMode: 'all',
    availableTodayOnly: false,
    bookmarkedOnly: false,
    sortBy: 'next-available',
  };
}

export function createDefaultBookmarks(): BookmarkState {
  return {
    schemaVersion: 1,
    doctorIds: [],
    clinicIds: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultBookingDraft(): BookingDraft {
  return {
    schemaVersion: 1,
    doctorId: '',
    clinicId: '',
    slotId: '',
    appointmentDate: '',
    visitType: 'in-person',
    visitCategory: 'new-consultation',
    patientName: '',
    patientEmail: '',
    patientPhone: '',
    schedulingNote: '',
    consentConfirmed: false,
    updatedAt: new Date().toISOString(),
  };
}

export function validateDirectoryFilters(raw: unknown): DirectoryFilters {
  const obj = assertPlainObjectWithExactKeys(raw, FILTER_ALLOWED_KEYS, 'DirectoryFilters');

  const searchQuery = sanitizeAndValidateText(obj.searchQuery ?? '', 'searchQuery', {
    maxLength: 80,
    allowEmpty: true,
  });

  const specialty = obj.specialty as Specialty | 'all';
  if (specialty !== 'all' && !SPECIALTIES.includes(specialty)) {
    throw new ValidationError(
      'INVALID_FORMAT',
      `Unknown specialty filter "${String(obj.specialty)}".`,
      'specialty',
    );
  }

  const clinicId = sanitizeAndValidateText(obj.clinicId ?? 'all', 'clinicId', {
    maxLength: 60,
    allowEmpty: false,
  });
  if (clinicId !== 'all' && !CLINIC_BY_ID.has(clinicId)) {
    throw new ValidationError('INVALID_FORMAT', `Unknown clinicId "${clinicId}".`, 'clinicId');
  }

  const visitMode = obj.visitMode as VisitMode;
  if (!VISIT_MODES.includes(visitMode)) {
    throw new ValidationError('INVALID_FORMAT', `Invalid visitMode "${String(obj.visitMode)}".`, 'visitMode');
  }

  if (typeof obj.availableTodayOnly !== 'boolean') {
    throw new ValidationError(
      'INVALID_FORMAT',
      'availableTodayOnly must be a boolean.',
      'availableTodayOnly',
    );
  }

  if (typeof obj.bookmarkedOnly !== 'boolean') {
    throw new ValidationError(
      'INVALID_FORMAT',
      'bookmarkedOnly must be a boolean.',
      'bookmarkedOnly',
    );
  }

  const sortBy = obj.sortBy as SortOption;
  if (!SORT_OPTIONS.includes(sortBy)) {
    throw new ValidationError('INVALID_FORMAT', `Invalid sortBy "${String(obj.sortBy)}".`, 'sortBy');
  }

  return {
    schemaVersion: 1,
    searchQuery,
    specialty,
    clinicId,
    visitMode,
    availableTodayOnly: obj.availableTodayOnly,
    bookmarkedOnly: obj.bookmarkedOnly,
    sortBy,
  };
}

export function validateBookmarkState(raw: unknown, maxBookmarks: number): BookmarkState {
  const obj = assertPlainObjectWithExactKeys(raw, BOOKMARK_ALLOWED_KEYS, 'BookmarkState');

  if (!Array.isArray(obj.doctorIds) || !Array.isArray(obj.clinicIds)) {
    throw new ValidationError('INVALID_FORMAT', 'Bookmark ID collections must be arrays.');
  }

  const doctorIds: string[] = [];
  const seenDoctors = new Set<string>();
  for (const id of obj.doctorIds) {
    const cleanId = sanitizeAndValidateText(id, 'doctorIds', {maxLength: 64, allowEmpty: false});
    if (!DOCTOR_BY_ID.has(cleanId)) {
      throw new ValidationError('INVALID_FORMAT', `Unknown bookmarked doctor "${cleanId}".`, 'doctorIds');
    }
    if (!seenDoctors.has(cleanId)) {
      seenDoctors.add(cleanId);
      doctorIds.push(cleanId);
    }
  }

  const clinicIds: string[] = [];
  const seenClinics = new Set<string>();
  for (const id of obj.clinicIds) {
    const cleanId = sanitizeAndValidateText(id, 'clinicIds', {maxLength: 64, allowEmpty: false});
    if (!CLINIC_BY_ID.has(cleanId)) {
      throw new ValidationError('INVALID_FORMAT', `Unknown bookmarked clinic "${cleanId}".`, 'clinicIds');
    }
    if (!seenClinics.has(cleanId)) {
      seenClinics.add(cleanId);
      clinicIds.push(cleanId);
    }
  }

  if (doctorIds.length + clinicIds.length > maxBookmarks) {
    throw new ValidationError(
      'OUT_OF_RANGE',
      `Total bookmarks (${doctorIds.length + clinicIds.length}) exceed configured limit of ${maxBookmarks}.`,
      'bookmarks',
    );
  }

  const updatedAt = sanitizeAndValidateText(
    obj.updatedAt ?? new Date().toISOString(),
    'updatedAt',
    {maxLength: 40, allowEmpty: false},
  );
  if (Number.isNaN(Date.parse(updatedAt))) {
    throw new ValidationError('INVALID_FORMAT', 'updatedAt must be a valid ISO timestamp.', 'updatedAt');
  }

  return {
    schemaVersion: 1,
    doctorIds,
    clinicIds,
    updatedAt,
  };
}

export function validateBookingDraft(
  raw: unknown,
  options?: {strictSubmission?: boolean},
): BookingDraft {
  const strict = options?.strictSubmission ?? false;
  const obj = assertPlainObjectWithExactKeys(raw, DRAFT_ALLOWED_KEYS, 'BookingDraft');

  const doctorId = sanitizeAndValidateText(obj.doctorId ?? '', 'doctorId', {
    maxLength: 64,
    allowEmpty: !strict,
  });
  if (doctorId && !DOCTOR_BY_ID.has(doctorId)) {
    throw new ValidationError('INVALID_FORMAT', `Unknown doctorId "${doctorId}".`, 'doctorId');
  }

  const clinicId = sanitizeAndValidateText(obj.clinicId ?? '', 'clinicId', {
    maxLength: 64,
    allowEmpty: !strict,
  });
  if (clinicId && !CLINIC_BY_ID.has(clinicId)) {
    throw new ValidationError('INVALID_FORMAT', `Unknown clinicId "${clinicId}".`, 'clinicId');
  }

  const slotId = sanitizeAndValidateText(obj.slotId ?? '', 'slotId', {
    maxLength: 64,
    allowEmpty: !strict,
  });

  if (slotId && doctorId) {
    const doctor = DOCTOR_BY_ID.get(doctorId);
    if (!doctor?.slots.some((s) => s.id === slotId)) {
      throw new ValidationError(
        'INVALID_FORMAT',
        `Slot "${slotId}" is not available for selected doctor.`,
        'slotId',
      );
    }
  }

  const appointmentDate = sanitizeAndValidateText(obj.appointmentDate ?? '', 'appointmentDate', {
    maxLength: 16,
    allowEmpty: !strict,
    pattern: ISO_DATE_PATTERN,
    patternMessage: 'Appointment date must be in YYYY-MM-DD format.',
  });

  const visitType = obj.visitType as AppointmentVisitType;
  if (!APPOINTMENT_VISIT_TYPES.includes(visitType)) {
    throw new ValidationError(
      'INVALID_FORMAT',
      `Invalid visitType "${String(obj.visitType)}".`,
      'visitType',
    );
  }

  const visitCategory = obj.visitCategory as VisitCategory;
  if (!VISIT_CATEGORIES.includes(visitCategory)) {
    throw new ValidationError(
      'INVALID_FORMAT',
      `Invalid visitCategory "${String(obj.visitCategory)}".`,
      'visitCategory',
    );
  }

  const patientName = sanitizeAndValidateText(obj.patientName ?? '', 'patientName', {
    minLength: strict ? 2 : undefined,
    maxLength: 80,
    allowEmpty: !strict,
  });

  const patientEmail = sanitizeAndValidateText(obj.patientEmail ?? '', 'patientEmail', {
    maxLength: 120,
    allowEmpty: !strict,
    pattern: EMAIL_PATTERN,
    patternMessage: 'Please enter a valid email address (e.g. name@example.com).',
  });

  const patientPhone = sanitizeAndValidateText(obj.patientPhone ?? '', 'patientPhone', {
    maxLength: 24,
    allowEmpty: !strict,
    pattern: PHONE_ALLOWED_PATTERN,
    patternMessage: 'Phone number may only include digits, spaces, +, -, and parentheses.',
  });
  if (patientPhone) {
    const digitCount = patientPhone.replace(/\D/g, '').length;
    if (digitCount < 7 || digitCount > 15) {
      throw new ValidationError(
        'OUT_OF_RANGE',
        'Phone number must contain between 7 and 15 digits.',
        'patientPhone',
      );
    }
  }

  const schedulingNote = sanitizeAndValidateText(obj.schedulingNote ?? '', 'schedulingNote', {
    maxLength: 160,
    allowEmpty: true,
  });

  if (typeof obj.consentConfirmed !== 'boolean') {
    throw new ValidationError(
      'INVALID_FORMAT',
      'consentConfirmed must be a boolean.',
      'consentConfirmed',
    );
  }
  if (strict && !obj.consentConfirmed) {
    throw new ValidationError(
      'INVALID_FORMAT',
      'Please confirm the non-emergency scheduling acknowledgment before submitting.',
      'consentConfirmed',
    );
  }

  const updatedAt = sanitizeAndValidateText(
    obj.updatedAt ?? new Date().toISOString(),
    'updatedAt',
    {maxLength: 40, allowEmpty: false},
  );
  if (Number.isNaN(Date.parse(updatedAt))) {
    throw new ValidationError('INVALID_FORMAT', 'updatedAt must be a valid ISO timestamp.', 'updatedAt');
  }

  return {
    schemaVersion: 1,
    doctorId,
    clinicId,
    slotId,
    appointmentDate,
    visitType,
    visitCategory,
    patientName,
    patientEmail,
    patientPhone,
    schedulingNote,
    consentConfirmed: obj.consentConfirmed,
    updatedAt,
  };
}

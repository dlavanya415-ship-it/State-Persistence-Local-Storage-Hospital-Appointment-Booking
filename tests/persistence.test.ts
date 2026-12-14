import {describe, expect, it} from 'vitest';
import {StorageDomainError, ValidationError} from '../src/domain/errors';
import {PersistenceService, STORAGE_KEYS, type StorageLike} from '../src/lib/storage';
import {
  createDefaultBookmarks,
  createDefaultBookingDraft,
  createDefaultFilters,
  validateBookingDraft,
} from '../src/lib/validation';

function createMemoryStorageMock(): StorageLike & {store: Map<string, string>} {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

describe('PersistenceService: localStorage & sessionStorage', () => {
  it('persists and reloads valid directory filters and bookmarks in localStorage', () => {
    const localMock = createMemoryStorageMock();
    const sessionMock = createMemoryStorageMock();

    const writer = new PersistenceService({
      localBackend: localMock,
      sessionBackend: sessionMock,
      maxBookmarks: 10,
      maxStorageBytes: 32768,
    });

    const filters = {
      ...createDefaultFilters(),
      searchQuery: 'Cardiology',
      specialty: 'Cardiology' as const,
      clinicId: 'north-pavilion',
      visitMode: 'telehealth' as const,
      availableTodayOnly: true,
      bookmarkedOnly: true,
      sortBy: 'rating' as const,
    };

    const bookmarks = {
      ...createDefaultBookmarks(),
      doctorIds: ['dr-sarah-jenkins', 'dr-marcus-vance'],
      clinicIds: ['north-pavilion'],
    };

    writer.saveFilters(filters);
    writer.saveBookmarks(bookmarks);

    // Simulate page reload in a new service instance sharing the same localStorage
    const reader = new PersistenceService({
      localBackend: localMock,
      sessionBackend: createMemoryStorageMock(),
      maxBookmarks: 10,
      maxStorageBytes: 32768,
    });

    const loadedFilters = reader.loadFilters();
    const loadedBookmarks = reader.loadBookmarks();

    expect(loadedFilters.warning).toBeUndefined();
    expect(loadedFilters.value).toEqual(filters);
    expect(loadedBookmarks.warning).toBeUndefined();
    expect(loadedBookmarks.value.doctorIds).toEqual(['dr-sarah-jenkins', 'dr-marcus-vance']);
    expect(loadedBookmarks.value.clinicIds).toEqual(['north-pavilion']);
  });

  it('persists tab-scoped booking drafts in sessionStorage independently of localStorage', () => {
    const sharedLocal = createMemoryStorageMock();
    const tabASession = createMemoryStorageMock();
    const tabBSession = createMemoryStorageMock();

    const tabA = new PersistenceService({
      localBackend: sharedLocal,
      sessionBackend: tabASession,
    });
    const tabB = new PersistenceService({
      localBackend: sharedLocal,
      sessionBackend: tabBSession,
    });

    const draftA = {
      ...createDefaultBookingDraft(),
      doctorId: 'dr-sarah-jenkins',
      clinicId: 'north-pavilion',
      slotId: 'sj-0930',
      appointmentDate: '2026-12-14',
      visitType: 'telehealth' as const,
      patientName: 'Jordan Alvarez',
      patientEmail: 'jordan@example.com',
      patientPhone: '555-234-8910',
      schedulingNote: 'Morning callback preferred',
      consentConfirmed: true,
    };

    tabA.saveBookingDraft(draftA);

    // Tab A reloads its draft; Tab B remains completely isolated
    expect(tabA.loadBookingDraft().value.patientName).toBe('Jordan Alvarez');
    expect(tabB.loadBookingDraft().value.patientName).toBe('');
    expect(sharedLocal.store.has(STORAGE_KEYS.BOOKING_DRAFT)).toBe(false);
  });

  it('recovers safely from corrupted JSON, wrong schemaVersion, or unknown IDs', () => {
    const localMock = createMemoryStorageMock();
    const sessionMock = createMemoryStorageMock();

    localMock.setItem(STORAGE_KEYS.FILTERS, '{corrupted-json');
    localMock.setItem(
      STORAGE_KEYS.BOOKMARKS,
      JSON.stringify({
        schemaVersion: 99,
        doctorIds: ['unknown-doctor'],
        clinicIds: [],
        updatedAt: new Date().toISOString(),
      }),
    );
    sessionMock.setItem(
      STORAGE_KEYS.BOOKING_DRAFT,
      JSON.stringify({
        schemaVersion: 1,
        unexpectedInjectedKey: true,
      }),
    );

    const service = new PersistenceService({
      localBackend: localMock,
      sessionBackend: sessionMock,
    });

    const filtersRes = service.loadFilters();
    const bookmarksRes = service.loadBookmarks();
    const draftRes = service.loadBookingDraft();

    expect(filtersRes.warning?.code).toBe('STORAGE_CORRUPTED');
    expect(filtersRes.value).toEqual(createDefaultFilters());
    expect(localMock.getItem(STORAGE_KEYS.FILTERS)).toBeNull();

    expect(bookmarksRes.warning?.code).toBe('STORAGE_CORRUPTED');
    expect(bookmarksRes.value.doctorIds).toEqual([]);

    expect(draftRes.warning?.code).toBe('STORAGE_CORRUPTED');
    expect(draftRes.value.doctorId).toBe('');
  });

  it('falls back safely to in-memory storage when QuotaExceededError or SecurityError occurs', () => {
    const quotaFailingStorage: StorageLike = {
      getItem: (key: string) => (key === '__meridian_storage_probe__' ? '1' : null),
      setItem: (key: string) => {
        if (key === '__meridian_storage_probe__') return;
        const err = new Error('QuotaExceededError: Storage full');
        err.name = 'QuotaExceededError';
        throw err;
      },
      removeItem: () => {},
    };

    const unavailableStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError: Storage disabled');
      },
      setItem: () => {
        throw new Error('SecurityError: Storage disabled');
      },
      removeItem: () => {},
    };

    const service = new PersistenceService({
      localBackend: quotaFailingStorage,
      sessionBackend: unavailableStorage,
    });

    const writeResult = service.saveFilters({
      ...createDefaultFilters(),
      searchQuery: 'Neurology',
    });

    expect(writeResult.warning).toBeInstanceOf(StorageDomainError);
    expect(writeResult.warning?.code).toBe('STORAGE_QUOTA_EXCEEDED');

    // In-memory fallback retains saved data even after quota failure
    expect(service.loadFilters().value.searchQuery).toBe('Neurology');

    // Unavailable sessionStorage starts in memory-fallback and still saves drafts
    service.saveBookingDraft({
      ...createDefaultBookingDraft(),
      patientName: 'Morgan Lee',
    });
    expect(service.loadBookingDraft().value.patientName).toBe('Morgan Lee');

    const snapshot = service.getDiagnosticsSnapshot();
    expect(snapshot.localStorageMode).toBe('memory-fallback');
    expect(snapshot.sessionStorageMode).toBe('memory-fallback');
    expect(snapshot.timings.read.count).toBeGreaterThan(0);
    expect(snapshot.timings.write.count).toBeGreaterThan(0);
    expect(snapshot.timings.validate.count).toBeGreaterThan(0);
  });

  it('rejects oversized payloads exceeding configured maxStorageBytes', () => {
    const localMock = createMemoryStorageMock();
    const sessionMock = createMemoryStorageMock();
    const service = new PersistenceService({
      localBackend: localMock,
      sessionBackend: sessionMock,
      maxStorageBytes: 180,
    });

    expect(() =>
      service.saveBookingDraft({
        ...createDefaultBookingDraft(),
        patientName: 'A'.repeat(70),
        schedulingNote: 'B'.repeat(150),
      }),
    ).toThrowError(StorageDomainError);
  });

  it('validates strict submission fields before confirming appointment', () => {
    const incomplete = createDefaultBookingDraft();
    expect(() => validateBookingDraft(incomplete, {strictSubmission: true})).toThrowError(
      ValidationError,
    );

    const complete = {
      ...createDefaultBookingDraft(),
      doctorId: 'dr-claire-bennett',
      clinicId: 'family-wing',
      slotId: 'cb-0845',
      appointmentDate: '2026-12-14',
      visitType: 'in-person' as const,
      patientName: 'Taylor Brooks',
      patientEmail: 'taylor.brooks@example.com',
      patientPhone: '(555) 987-6543',
      consentConfirmed: true,
    };

    const validated = validateBookingDraft(complete, {strictSubmission: true});
    expect(validated.patientName).toBe('Taylor Brooks');
  });
});

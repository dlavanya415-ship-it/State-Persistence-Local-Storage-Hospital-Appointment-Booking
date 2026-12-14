import {appConfig} from '../config/appConfig';
import {StorageDomainError} from '../domain/errors';
import type {
  BookmarkState,
  BookingDraft,
  DirectoryFilters,
  StorageBackendMode,
  StorageDiagnosticEvent,
  StorageDiagnosticsSnapshot,
} from '../domain/types';
import {assertNoSensitiveStorageKeys} from './security';
import {TimingRecorder} from './timing';
import {
  createDefaultBookmarks,
  createDefaultBookingDraft,
  createDefaultFilters,
  validateBookmarkState,
  validateBookingDraft,
  validateDirectoryFilters,
} from './validation';

export const STORAGE_KEYS = {
  FILTERS: 'meridian.hospital.filters.v1',
  BOOKMARKS: 'meridian.hospital.bookmarks.v1',
  BOOKING_DRAFT: 'meridian.hospital.bookingDraft.v1',
} as const;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SafeStorageOptions {
  scope: 'localStorage' | 'sessionStorage';
  backend?: StorageLike | null;
  maxBytesPerKey: number;
  timing: TimingRecorder;
  onEvent?: (event: StorageDiagnosticEvent) => void;
}

function getUtf8ByteLength(value: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(value).byteLength;
  }
  return value.length * 2;
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {name?: string; code?: number; message?: string};
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014 ||
    Boolean(e.message && /quota/i.test(e.message))
  );
}

export class SafeStorageAdapter {
  private readonly scope: 'localStorage' | 'sessionStorage';
  private readonly maxBytesPerKey: number;
  private readonly timing: TimingRecorder;
  private readonly onEvent?: (event: StorageDiagnosticEvent) => void;
  private readonly memoryFallback = new Map<string, string>();
  private backend: StorageLike | null;
  private mode: StorageBackendMode = 'web-storage';

  constructor(options: SafeStorageOptions) {
    this.scope = options.scope;
    this.maxBytesPerKey = options.maxBytesPerKey;
    this.timing = options.timing;
    this.onEvent = options.onEvent;
    this.backend = options.backend ?? null;

    if (!this.backend) {
      this.mode = 'memory-fallback';
      this.recordEvent(
        'STORAGE_UNAVAILABLE',
        `${this.scope} is unavailable in this environment; using in-memory fallback.`,
      );
      return;
    }

    if (!this.probeBackend(this.backend)) {
      this.backend = null;
      this.mode = 'memory-fallback';
    }
  }

  private probeBackend(storage: StorageLike): boolean {
    const probeKey = '__meridian_storage_probe__';
    try {
      storage.setItem(probeKey, '1');
      const readBack = storage.getItem(probeKey);
      storage.removeItem(probeKey);
      if (readBack !== '1') {
        throw new Error('Probe mismatch');
      }
      return true;
    } catch (err) {
      const code = isQuotaError(err) ? 'STORAGE_QUOTA_EXCEEDED' : 'STORAGE_UNAVAILABLE';
      this.recordEvent(
        code,
        `${this.scope} probe failed (${err instanceof Error ? err.message : 'access denied'}); switched to memory fallback.`,
      );
      return false;
    }
  }

  private recordEvent(code: string, message: string): void {
    this.onEvent?.({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      scope: this.scope,
      code,
      message,
    });
  }

  public getMode(): StorageBackendMode {
    return this.mode;
  }

  public readRaw(key: string): string | null {
    return this.timing.measure('read', () => {
      if (this.mode === 'web-storage' && this.backend) {
        try {
          return this.backend.getItem(key);
        } catch (err) {
          this.mode = 'memory-fallback';
          this.backend = null;
          this.recordEvent(
            'STORAGE_UNAVAILABLE',
            `${this.scope} read failed (${err instanceof Error ? err.message : 'unknown'}); fell back to memory.`,
          );
          return this.memoryFallback.get(key) ?? null;
        }
      }
      return this.memoryFallback.get(key) ?? null;
    });
  }

  public writeRaw(key: string, serialized: string): StorageDomainError | null {
    const byteLength = getUtf8ByteLength(serialized);
    if (byteLength > this.maxBytesPerKey) {
      const err = new StorageDomainError(
        'STORAGE_PAYLOAD_TOO_LARGE',
        this.scope,
        `Payload for "${key}" (${byteLength} bytes) exceeds limit of ${this.maxBytesPerKey} bytes.`,
      );
      this.recordEvent(err.code, err.message);
      throw err;
    }

    return this.timing.measure('write', () => {
      this.memoryFallback.set(key, serialized);

      if (this.mode === 'web-storage' && this.backend) {
        try {
          this.backend.setItem(key, serialized);
          return null;
        } catch (err) {
          const code = isQuotaError(err) ? 'STORAGE_QUOTA_EXCEEDED' : 'STORAGE_UNAVAILABLE';
          const domainErr = new StorageDomainError(
            code,
            this.scope,
            `${this.scope} write failed (${err instanceof Error ? err.message : 'unknown'}). Keeping data safely in memory.`,
            err,
          );
          this.mode = 'memory-fallback';
          this.recordEvent(domainErr.code, domainErr.message);
          return domainErr;
        }
      }

      return null;
    });
  }

  public remove(key: string): void {
    this.memoryFallback.delete(key);
    if (this.mode === 'web-storage' && this.backend) {
      try {
        this.backend.removeItem(key);
      } catch {
        this.mode = 'memory-fallback';
      }
    }
  }

  public getBytesForKeys(keys: string[]): number {
    return keys.reduce((total, key) => {
      const val =
        this.mode === 'web-storage' && this.backend
          ? (() => {
              try {
                return this.backend.getItem(key);
              } catch {
                return this.memoryFallback.get(key) ?? null;
              }
            })()
          : (this.memoryFallback.get(key) ?? null);
      return total + (val ? getUtf8ByteLength(val) : 0);
    }, 0);
  }
}

export interface PersistenceServiceOptions {
  localBackend?: StorageLike | null;
  sessionBackend?: StorageLike | null;
  maxBookmarks?: number;
  maxStorageBytes?: number;
  defaultClinicId?: string;
}

function resolveBrowserStorage(kind: 'localStorage' | 'sessionStorage'): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    return window[kind] ?? null;
  } catch {
    return null;
  }
}

export class PersistenceService {
  private readonly maxBookmarks: number;
  private readonly maxStorageBytes: number;
  private readonly defaultClinicId: string;
  private readonly timing = new TimingRecorder();
  private readonly events: StorageDiagnosticEvent[] = [];
  private readonly localAdapter: SafeStorageAdapter;
  private readonly sessionAdapter: SafeStorageAdapter;

  constructor(options?: PersistenceServiceOptions) {
    this.maxBookmarks = options?.maxBookmarks ?? appConfig.maxBookmarks;
    this.maxStorageBytes = options?.maxStorageBytes ?? appConfig.maxStorageBytes;
    this.defaultClinicId = options?.defaultClinicId ?? appConfig.defaultClinicId;

    const pushEvent = (event: StorageDiagnosticEvent) => {
      this.events.unshift(event);
      if (this.events.length > 25) {
        this.events.length = 25;
      }
    };

    this.localAdapter = new SafeStorageAdapter({
      scope: 'localStorage',
      backend:
        options && 'localBackend' in options
          ? options.localBackend
          : resolveBrowserStorage('localStorage'),
      maxBytesPerKey: this.maxStorageBytes,
      timing: this.timing,
      onEvent: pushEvent,
    });

    this.sessionAdapter = new SafeStorageAdapter({
      scope: 'sessionStorage',
      backend:
        options && 'sessionBackend' in options
          ? options.sessionBackend
          : resolveBrowserStorage('sessionStorage'),
      maxBytesPerKey: this.maxStorageBytes,
      timing: this.timing,
      onEvent: pushEvent,
    });
  }

  private pushDiagnostic(
    scope: 'localStorage' | 'sessionStorage',
    code: string,
    message: string,
  ): void {
    this.events.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      scope,
      code,
      message,
    });
    if (this.events.length > 25) {
      this.events.length = 25;
    }
  }

  private loadAndValidate<T>(
    adapter: SafeStorageAdapter,
    scope: 'localStorage' | 'sessionStorage',
    key: string,
    validator: (parsed: unknown) => T,
    fallbackFactory: () => T,
  ): {value: T; warning?: StorageDomainError} {
    const raw = adapter.readRaw(key);
    if (!raw) {
      return {value: fallbackFactory()};
    }

    try {
      const value = this.timing.measure('validate', () => {
        const parsed: unknown = JSON.parse(raw);
        assertNoSensitiveStorageKeys(parsed, key);
        return validator(parsed);
      });
      return {value};
    } catch (err) {
      adapter.remove(key);
      const corruptionErr = new StorageDomainError(
        'STORAGE_CORRUPTED',
        scope,
        `Corrupted or invalid payload detected in ${scope} ("${key}"). Restored safe defaults.`,
        err,
      );
      this.pushDiagnostic(scope, corruptionErr.code, corruptionErr.message);
      return {value: fallbackFactory(), warning: corruptionErr};
    }
  }

  public loadFilters(): {value: DirectoryFilters; warning?: StorageDomainError} {
    return this.loadAndValidate(
      this.localAdapter,
      'localStorage',
      STORAGE_KEYS.FILTERS,
      validateDirectoryFilters,
      () => createDefaultFilters(this.defaultClinicId),
    );
  }

  public saveFilters(filters: DirectoryFilters): {
    value: DirectoryFilters;
    warning?: StorageDomainError | null;
  } {
    const validated = this.timing.measure('validate', () => {
      assertNoSensitiveStorageKeys(filters, 'filters');
      return validateDirectoryFilters(filters);
    });
    const serialized = JSON.stringify(validated);
    const warning = this.localAdapter.writeRaw(STORAGE_KEYS.FILTERS, serialized);
    return {value: validated, warning};
  }

  public loadBookmarks(): {value: BookmarkState; warning?: StorageDomainError} {
    return this.loadAndValidate(
      this.localAdapter,
      'localStorage',
      STORAGE_KEYS.BOOKMARKS,
      (parsed) => validateBookmarkState(parsed, this.maxBookmarks),
      createDefaultBookmarks,
    );
  }

  public saveBookmarks(bookmarks: BookmarkState): {
    value: BookmarkState;
    warning?: StorageDomainError | null;
  } {
    const validated = this.timing.measure('validate', () => {
      assertNoSensitiveStorageKeys(bookmarks, 'bookmarks');
      return validateBookmarkState(bookmarks, this.maxBookmarks);
    });
    const serialized = JSON.stringify(validated);
    const warning = this.localAdapter.writeRaw(STORAGE_KEYS.BOOKMARKS, serialized);
    return {value: validated, warning};
  }

  public loadBookingDraft(): {value: BookingDraft; warning?: StorageDomainError} {
    return this.loadAndValidate(
      this.sessionAdapter,
      'sessionStorage',
      STORAGE_KEYS.BOOKING_DRAFT,
      (parsed) => validateBookingDraft(parsed, {strictSubmission: false}),
      createDefaultBookingDraft,
    );
  }

  public saveBookingDraft(draft: BookingDraft): {
    value: BookingDraft;
    warning?: StorageDomainError | null;
  } {
    const validated = this.timing.measure('validate', () => {
      assertNoSensitiveStorageKeys(draft, 'bookingDraft');
      return validateBookingDraft(draft, {strictSubmission: false});
    });
    const serialized = JSON.stringify(validated);
    const warning = this.sessionAdapter.writeRaw(STORAGE_KEYS.BOOKING_DRAFT, serialized);
    return {value: validated, warning};
  }

  public clearBookingDraft(): void {
    this.sessionAdapter.remove(STORAGE_KEYS.BOOKING_DRAFT);
  }

  public resetLocalPreferences(): void {
    this.localAdapter.remove(STORAGE_KEYS.FILTERS);
    this.localAdapter.remove(STORAGE_KEYS.BOOKMARKS);
  }

  public getDiagnosticsSnapshot(): StorageDiagnosticsSnapshot {
    return {
      localStorageMode: this.localAdapter.getMode(),
      sessionStorageMode: this.sessionAdapter.getMode(),
      localBytesUsed: this.localAdapter.getBytesForKeys([
        STORAGE_KEYS.FILTERS,
        STORAGE_KEYS.BOOKMARKS,
      ]),
      sessionBytesUsed: this.sessionAdapter.getBytesForKeys([STORAGE_KEYS.BOOKING_DRAFT]),
      maxBytesPerKey: this.maxStorageBytes,
      timings: this.timing.snapshot(),
      recentEvents: [...this.events],
    };
  }
}

export const defaultPersistenceService = new PersistenceService();

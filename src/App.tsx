import {AlertTriangle, Bookmark, Building2, Search, ShieldCheck, SlidersHorizontal, X} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {BookingDraftPanel} from './components/BookingDraftPanel';
import {ClinicDirectory} from './components/ClinicDirectory';
import {DiagnosticsModal} from './components/DiagnosticsModal';
import {DoctorCard} from './components/DoctorCard';
import {Header} from './components/Header';
import {appConfig} from './config/appConfig';
import {
  CLINICS,
  CLINIC_BY_ID,
  DOCTORS,
  DOCTOR_BY_ID,
  HERO_PAVILION_IMAGE,
  SPECIALTIES,
} from './data/hospitalCatalog';
import {StorageDomainError, ValidationError} from './domain/errors';
import type {
  AppointmentConfirmation,
  AppointmentSlot,
  BookmarkState,
  BookingDraft,
  DirectoryFilters,
  SortOption,
  Specialty,
  VisitMode,
} from './domain/types';
import {assertNoHtmlAngleBrackets, stripControlAndCrlf} from './lib/security';
import {defaultPersistenceService, STORAGE_KEYS} from './lib/storage';
import {
  createDefaultBookmarks,
  createDefaultBookingDraft,
  createDefaultFilters,
  validateBookmarkState,
  validateBookingDraft,
  validateDirectoryFilters,
} from './lib/validation';

function sanitizeInteractiveField(rawValue: string, fieldName: string): {
  clean: string;
  error?: string;
} {
  try {
    assertNoHtmlAngleBrackets(rawValue, fieldName);
    const cleaned = rawValue.replace(/[\x00-\x1F\x7F\r\n]+/g, ' ');
    return {clean: cleaned};
  } catch (err) {
    return {
      clean: rawValue,
      error: err instanceof Error ? err.message : 'Invalid characters detected.',
    };
  }
}

export default function App() {
  const [initialLocal] = useState(() => defaultPersistenceService.loadFilters());
  const [initialBookmarks] = useState(() => defaultPersistenceService.loadBookmarks());
  const [initialDraft] = useState(() => defaultPersistenceService.loadBookingDraft());

  const [filters, setFilters] = useState<DirectoryFilters>(initialLocal.value);
  const [searchInput, setSearchInput] = useState<string>(initialLocal.value.searchQuery);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [bookmarks, setBookmarks] = useState<BookmarkState>(initialBookmarks.value);
  const [bookmarkLimitNotice, setBookmarkLimitNotice] = useState<string | null>(null);

  const [draft, setDraft] = useState<BookingDraft>(initialDraft.value);
  const [draftErrors, setDraftErrors] = useState<
    Partial<Record<keyof BookingDraft | 'form', string>>
  >({});
  const [confirmation, setConfirmation] = useState<AppointmentConfirmation | null>(null);

  const [storageWarning, setStorageWarning] = useState<string | null>(() => {
    const warnings = [
      initialLocal.warning?.message,
      initialBookmarks.warning?.message,
      initialDraft.warning?.message,
    ].filter(Boolean);
    return warnings.length > 0 ? warnings[0] ?? null : null;
  });

  const [heroImageError, setHeroImageError] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [diagnosticsTick, setDiagnosticsTick] = useState(0);

  const refreshDiagnostics = () => setDiagnosticsTick((n) => n + 1);

  const diagnosticsSnapshot = useMemo(() => {
    void diagnosticsTick;
    return defaultPersistenceService.getDiagnosticsSnapshot();
  }, [diagnosticsTick]);

  // Cross-tab synchronization for localStorage filters & bookmarks (validated before applying)
  useEffect(() => {
    const handleStorageEvent = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage || !event.newValue) return;
      try {
        if (event.key === STORAGE_KEYS.FILTERS) {
          const parsed: unknown = JSON.parse(event.newValue);
          const validated = validateDirectoryFilters(parsed);
          setFilters(validated);
          setSearchInput(validated.searchQuery);
        } else if (event.key === STORAGE_KEYS.BOOKMARKS) {
          const parsed: unknown = JSON.parse(event.newValue);
          const validated = validateBookmarkState(parsed, appConfig.maxBookmarks);
          setBookmarks(validated);
        }
      } catch {
        setStorageWarning(
          'Ignored an invalid cross-tab localStorage payload during synchronization.',
        );
      }
      refreshDiagnostics();
    };

    window.addEventListener('storage', handleStorageEvent);
    return () => window.removeEventListener('storage', handleStorageEvent);
  }, []);

  const persistFilters = (next: DirectoryFilters) => {
    setFilters(next);
    try {
      const result = defaultPersistenceService.saveFilters(next);
      if (result.warning) {
        setStorageWarning(result.warning.message);
      }
    } catch (err) {
      if (err instanceof StorageDomainError || err instanceof ValidationError) {
        setStorageWarning(err.message);
      }
    }
    refreshDiagnostics();
  };

  const persistBookmarks = (next: BookmarkState) => {
    setBookmarks(next);
    try {
      const result = defaultPersistenceService.saveBookmarks(next);
      if (result.warning) {
        setStorageWarning(result.warning.message);
      }
    } catch (err) {
      if (err instanceof StorageDomainError || err instanceof ValidationError) {
        setStorageWarning(err.message);
      }
    }
    refreshDiagnostics();
  };

  const persistDraft = (next: BookingDraft) => {
    setDraft(next);
    try {
      const result = defaultPersistenceService.saveBookingDraft(next);
      if (result.warning) {
        setStorageWarning(result.warning.message);
      }
    } catch (err) {
      if (err instanceof StorageDomainError || err instanceof ValidationError) {
        setStorageWarning(err.message);
      }
    }
    refreshDiagnostics();
  };

  const handleSearchChange = (raw: string) => {
    const {clean, error} = sanitizeInteractiveField(raw, 'searchQuery');
    setSearchInput(clean);
    if (error) {
      setSearchError(error);
      return;
    }
    setSearchError(null);
    const normalized = stripControlAndCrlf(clean);
    if (normalized.length > 80) {
      setSearchError('Search query cannot exceed 80 characters.');
      return;
    }
    persistFilters({...filters, searchQuery: normalized});
  };

  const handleResetFilters = () => {
    const defaults = createDefaultFilters(appConfig.defaultClinicId);
    setSearchInput('');
    setSearchError(null);
    persistFilters(defaults);
  };

  const handleToggleDoctorBookmark = (doctorId: string) => {
    setBookmarkLimitNotice(null);
    const exists = bookmarks.doctorIds.includes(doctorId);
    if (!exists && bookmarks.doctorIds.length + bookmarks.clinicIds.length >= appConfig.maxBookmarks) {
      setBookmarkLimitNotice(
        `Bookmark limit reached (${appConfig.maxBookmarks} saved items). Remove an item to save another.`,
      );
      return;
    }

    const nextDoctorIds = exists
      ? bookmarks.doctorIds.filter((id) => id !== doctorId)
      : [...bookmarks.doctorIds, doctorId];

    persistBookmarks({
      ...bookmarks,
      doctorIds: nextDoctorIds,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleClinicBookmark = (clinicId: string) => {
    setBookmarkLimitNotice(null);
    const exists = bookmarks.clinicIds.includes(clinicId);
    if (!exists && bookmarks.doctorIds.length + bookmarks.clinicIds.length >= appConfig.maxBookmarks) {
      setBookmarkLimitNotice(
        `Bookmark limit reached (${appConfig.maxBookmarks} saved items). Remove an item to save another.`,
      );
      return;
    }

    const nextClinicIds = exists
      ? bookmarks.clinicIds.filter((id) => id !== clinicId)
      : [...bookmarks.clinicIds, clinicId];

    persistBookmarks({
      ...bookmarks,
      clinicIds: nextClinicIds,
      updatedAt: new Date().toISOString(),
    });
  };

  const scrollToBookingPanel = () => {
    const el = document.getElementById('booking-panel');
    el?.scrollIntoView({behavior: 'smooth', block: 'start'});
  };

  const handleSelectDoctorSlot = (
    doctor: (typeof DOCTORS)[number],
    slot: AppointmentSlot,
  ) => {
    setConfirmation(null);
    const compatibleVisitType = slot.visitTypes.includes(draft.visitType)
      ? draft.visitType
      : slot.visitTypes[0];

    const nextDraft: BookingDraft = {
      ...draft,
      doctorId: doctor.id,
      clinicId: doctor.clinicId,
      slotId: slot.id,
      appointmentDate: slot.date,
      visitType: compatibleVisitType,
      updatedAt: new Date().toISOString(),
    };

    setDraftErrors((prev) => ({
      ...prev,
      doctorId: undefined,
      slotId: undefined,
      form: undefined,
    }));
    persistDraft(nextDraft);
  };

  const handleUpdateDraftSlot = (slot: AppointmentSlot) => {
    const compatibleVisitType = slot.visitTypes.includes(draft.visitType)
      ? draft.visitType
      : slot.visitTypes[0];
    setDraftErrors((prev) => ({...prev, slotId: undefined, form: undefined}));
    persistDraft({
      ...draft,
      slotId: slot.id,
      appointmentDate: slot.date,
      visitType: compatibleVisitType,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleUpdateDraftField = <K extends keyof BookingDraft>(
    field: K,
    value: BookingDraft[K],
  ) => {
    if (typeof value === 'string') {
      const {clean, error} = sanitizeInteractiveField(value, String(field));
      if (error) {
        setDraft((prev) => ({...prev, [field]: clean}));
        setDraftErrors((prev) => ({...prev, [field]: error}));
        return;
      }

      setDraftErrors((prev) => ({...prev, [field]: undefined, form: undefined}));
      const next: BookingDraft = {
        ...draft,
        [field]: clean,
        updatedAt: new Date().toISOString(),
      };
      try {
        // Validate partial draft structure before saving to sessionStorage
        validateBookingDraft(
          {
            ...next,
            patientName: stripControlAndCrlf(next.patientName),
            patientEmail: stripControlAndCrlf(next.patientEmail),
            patientPhone: stripControlAndCrlf(next.patientPhone),
            schedulingNote: stripControlAndCrlf(next.schedulingNote),
          },
          {strictSubmission: false},
        );
        persistDraft(next);
      } catch (err) {
        setDraft(next);
        if (err instanceof ValidationError) {
          setDraftErrors((prev) => ({
            ...prev,
            [err.field ?? field]: err.message,
          }));
        }
      }
      return;
    }

    setDraftErrors((prev) => ({...prev, [field]: undefined, form: undefined}));
    persistDraft({
      ...draft,
      [field]: value,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleClearDraft = () => {
    const fresh = createDefaultBookingDraft();
    setDraft(fresh);
    setDraftErrors({});
    defaultPersistenceService.clearBookingDraft();
    refreshDiagnostics();
  };

  const handleSubmitBooking = (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const validated = validateBookingDraft(draft, {strictSubmission: true});
      const doctor = DOCTOR_BY_ID.get(validated.doctorId);
      const clinic = CLINIC_BY_ID.get(validated.clinicId);
      const slot = doctor?.slots.find((s) => s.id === validated.slotId);

      if (!doctor || !clinic || !slot) {
        setDraftErrors({form: 'Please select a valid specialist and appointment time slot.'});
        return;
      }

      const codeSuffix = Math.random().toString(36).slice(2, 6).toUpperCase();
      setConfirmation({
        confirmationCode: `MH-${validated.appointmentDate.replaceAll('-', '')}-${codeSuffix}`,
        doctorName: doctor.name,
        doctorCredentials: doctor.credentials,
        specialty: doctor.specialty,
        clinicName: clinic.name,
        clinicAddress: clinic.addressLine,
        appointmentDate: validated.appointmentDate,
        slotDisplayTime: slot.displayTime,
        visitType: validated.visitType,
        visitCategory: validated.visitCategory,
        patientName: validated.patientName,
        patientEmail: validated.patientEmail,
        patientPhone: validated.patientPhone,
        submittedAt: new Date().toISOString(),
      });

      setDraftErrors({});
      setDraft(createDefaultBookingDraft());
      defaultPersistenceService.clearBookingDraft();
      refreshDiagnostics();
    } catch (err) {
      if (err instanceof ValidationError) {
        const targetField = (err.field as keyof BookingDraft | undefined) ?? 'form';
        setDraftErrors({[targetField]: err.message});
      } else {
        setDraftErrors({form: 'Unable to validate booking request. Please review your entries.'});
      }
    }
  };

  const handleResetLocalStorage = () => {
    defaultPersistenceService.resetLocalPreferences();
    const defaults = createDefaultFilters(appConfig.defaultClinicId);
    const emptyBookmarks = createDefaultBookmarks();
    setFilters(defaults);
    setSearchInput('');
    setSearchError(null);
    setBookmarks(emptyBookmarks);
    setBookmarkLimitNotice(null);
    refreshDiagnostics();
  };

  const filteredDoctors = useMemo(() => {
    const q = filters.searchQuery.toLowerCase();

    const list = DOCTORS.filter((doc) => {
      if (filters.specialty !== 'all' && doc.specialty !== filters.specialty) return false;
      if (filters.clinicId !== 'all' && doc.clinicId !== filters.clinicId) return false;
      if (filters.availableTodayOnly && doc.nextAvailableLabel !== 'Today') return false;
      if (filters.bookmarkedOnly && !bookmarks.doctorIds.includes(doc.id)) return false;
      if (
        filters.visitMode !== 'all' &&
        !doc.slots.some((s) => s.visitTypes.includes(filters.visitMode as 'in-person' | 'telehealth'))
      ) {
        return false;
      }

      if (q) {
        const clinic = CLINIC_BY_ID.get(doc.clinicId);
        const haystack = [
          doc.name,
          doc.specialty,
          doc.bio,
          clinic?.name ?? '',
          clinic?.campus ?? '',
          ...doc.languages,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (filters.sortBy === 'rating') return b.rating - a.rating;
      if (filters.sortBy === 'experience') return b.yearsExperience - a.yearsExperience;
      const aToday = a.nextAvailableLabel === 'Today' ? 0 : 1;
      const bToday = b.nextAvailableLabel === 'Today' ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;
      return a.avgWaitMinutes - b.avgWaitMinutes;
    });
  }, [filters, bookmarks.doctorIds]);

  const savedDoctors = useMemo(
    () => DOCTORS.filter((d) => bookmarks.doctorIds.includes(d.id)),
    [bookmarks.doctorIds],
  );

  const savedClinics = useMemo(
    () => CLINICS.filter((c) => bookmarks.clinicIds.includes(c.id)),
    [bookmarks.clinicIds],
  );

  return (
    <div id="top" className="min-h-screen bg-slate-50 text-slate-900">
      <Header appName={appConfig.appName} onJumpToBooking={scrollToBookingPanel} />

      {storageWarning && (
        <div
          role="status"
          className="border-b border-amber-200 bg-amber-50 px-6 py-3 text-xs text-amber-950"
        >
          <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{storageWarning}</span>
            </div>
            <button
              type="button"
              onClick={() => setStorageWarning(null)}
              aria-label="Dismiss storage notice"
              className="rounded p-1 text-amber-800 hover:bg-amber-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1280px] px-6 pb-20 pt-10">
        {/* Hero Split */}
        <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-8 lg:col-span-6">
            <div>
              <p className="text-xs font-medium tracking-wide text-teal-800">
                Meridian Regional Hospital Network
              </p>
              <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-slate-900 text-balance lg:text-[44px] lg:leading-[1.12]">
                Schedule specialist care across four regional clinics.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                Search board-certified physicians, bookmark preferred providers and campuses across
                visits, and prepare your appointment request in an isolated tab draft.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                href="#directory"
                className="inline-flex min-h-[44px] items-center rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap transition-colors duration-150 hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                Browse Specialists
              </a>
              <a
                href="#saved"
                className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-800 whitespace-nowrap transition-colors duration-150 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                View Saved ({bookmarks.doctorIds.length + bookmarks.clinicIds.length})
              </a>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 lg:col-span-6">
            {!heroImageError ? (
              <img
                src={HERO_PAVILION_IMAGE}
                alt="Sunlit architectural atrium inside Meridian Health North Pavilion"
                referrerPolicy="no-referrer"
                onError={() => setHeroImageError(true)}
                className="h-64 w-full object-cover lg:h-full lg:min-h-[340px]"
              />
            ) : (
              <div className="flex h-64 w-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-teal-50 p-8 text-center lg:h-full lg:min-h-[340px]">
                <Building2 className="h-10 w-10 text-teal-800" aria-hidden="true" />
                <p className="mt-3 font-display text-base font-semibold text-slate-900">
                  Meridian Health North Pavilion
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Outpatient Specialty Clinics · Same-Day &amp; Telehealth Care
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Full-Width 4-Column Summary Strip Below Hero */}
        <section
          aria-label="Hospital network summary"
          className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4"
        >
          <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {CLINICS.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">Regional Clinic Campuses</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {DOCTORS.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">Board-Certified Specialists</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">6–14 min</p>
            <p className="mt-0.5 text-xs text-slate-600">Typical Clinic Wait Time</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {bookmarks.doctorIds.length + bookmarks.clinicIds.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">Saved Providers &amp; Clinics</p>
          </div>
        </section>

        {/* Filter Bar (localStorage persisted) */}
        <section
          id="directory"
          aria-label="Specialist filters"
          className="scroll-mt-24 mt-10 rounded-xl border border-slate-200 bg-white p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Find a Specialist
              </h2>
              <span className="text-xs text-slate-500">
                · Filters auto-saved to localStorage
              </span>
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              className="min-h-[36px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              Reset Filters
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <label htmlFor="filter-search" className="sr-only">
                Search physician, specialty, or language
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="filter-search"
                  type="search"
                  value={searchInput}
                  maxLength={80}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Search doctor, specialty, or language..."
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
                />
              </div>
              {searchError && (
                <p role="alert" className="mt-1 text-xs text-red-700">
                  {searchError}
                </p>
              )}
            </div>

            <div className="md:col-span-3">
              <label htmlFor="filter-specialty" className="sr-only">
                Specialty
              </label>
              <select
                id="filter-specialty"
                value={filters.specialty}
                onChange={(e) =>
                  persistFilters({...filters, specialty: e.target.value as Specialty | 'all'})
                }
                className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                <option value="all">All Specialties</option>
                {SPECIALTIES.map((spec) => (
                  <option key={spec} value={spec}>
                    {spec}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="filter-clinic" className="sr-only">
                Clinic Campus
              </label>
              <select
                id="filter-clinic"
                value={filters.clinicId}
                onChange={(e) => persistFilters({...filters, clinicId: e.target.value})}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                <option value="all">All Clinic Campuses</option>
                {CLINICS.map((clinic) => (
                  <option key={clinic.id} value={clinic.id}>
                    {clinic.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="filter-sort" className="sr-only">
                Sort specialists
              </label>
              <select
                id="filter-sort"
                value={filters.sortBy}
                onChange={(e) =>
                  persistFilters({...filters, sortBy: e.target.value as SortOption})
                }
                className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                <option value="next-available">Sort: Earliest</option>
                <option value="rating">Sort: Rating</option>
                <option value="experience">Sort: Experience</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div
              role="group"
              aria-label="Visit mode filter"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
            >
              {(
                [
                  {id: 'all', label: 'All Visits'},
                  {id: 'in-person', label: 'In-Person'},
                  {id: 'telehealth', label: 'Telehealth'},
                ] as {id: VisitMode; label: string}[]
              ).map((tab) => {
                const active = filters.visitMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => persistFilters({...filters, visitMode: tab.id})}
                    className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700">
              <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={filters.availableTodayOnly}
                  onChange={(e) =>
                    persistFilters({...filters, availableTodayOnly: e.target.checked})
                  }
                  className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                />
                <span>Available Today</span>
              </label>

              <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={filters.bookmarkedOnly}
                  onChange={(e) =>
                    persistFilters({...filters, bookmarkedOnly: e.target.checked})
                  }
                  className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                />
                <span>Saved Specialists Only</span>
              </label>
            </div>
          </div>
        </section>

        {bookmarkLimitNotice && (
          <div
            role="alert"
            className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950"
          >
            <span>{bookmarkLimitNotice}</span>
            <button
              type="button"
              onClick={() => setBookmarkLimitNotice(null)}
              className="rounded px-2 py-1 font-medium hover:bg-amber-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Main 2-Column Workspace: Directory + Sticky Tab-Scoped Booking Draft */}
        <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="flex items-baseline justify-between">
              <p className="text-sm text-slate-600">
                Showing{' '}
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {filteredDoctors.length}
                </span>{' '}
                {filteredDoctors.length === 1 ? 'specialist' : 'specialists'}
              </p>
            </div>

            {filteredDoctors.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  No specialists match the active filters
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
                  Try widening your specialty, campus, or availability criteria to see all open
                  appointment slots.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-5 min-h-[40px] rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800"
                >
                  Reset All Filters
                </button>
              </div>
            ) : (
              filteredDoctors.map((doctor) => (
                <DoctorCard
                  key={doctor.id}
                  doctor={doctor}
                  clinic={CLINIC_BY_ID.get(doctor.clinicId)}
                  isBookmarked={bookmarks.doctorIds.includes(doctor.id)}
                  selectedDoctorId={draft.doctorId}
                  selectedSlotId={draft.slotId}
                  onToggleBookmark={handleToggleDoctorBookmark}
                  onSelectSlot={handleSelectDoctorSlot}
                />
              ))
            )}

            <ClinicDirectory
              clinics={CLINICS}
              bookmarkedClinicIds={bookmarks.clinicIds}
              activeClinicId={filters.clinicId}
              onToggleClinicBookmark={handleToggleClinicBookmark}
              onFilterByClinic={(clinicId) => {
                persistFilters({...filters, clinicId});
                document.getElementById('directory')?.scrollIntoView({behavior: 'smooth'});
              }}
            />

            {/* Saved Bookmarks Section */}
            <section id="saved" className="scroll-mt-24 pt-12">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
                Saved Doctors &amp; Clinics
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Persisted in localStorage so your preferred care team remains ready when you return.
              </p>

              {savedDoctors.length === 0 && savedClinics.length === 0 ? (
                <div className="mt-5 rounded-xl border border-slate-200 bg-white p-8 text-center">
                  <Bookmark className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
                  <p className="mt-2 font-display text-base font-semibold text-slate-900">
                    No saved doctors or clinics yet
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    Use the Save button on any specialist or clinic card to keep them handy here.
                  </p>
                </div>
              ) : (
                <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {savedDoctors.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-semibold text-slate-900">
                          {doc.name}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-600">
                          {doc.specialty} · {CLINIC_BY_ID.get(doc.clinicId)?.campus}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {doc.slots[0] && (
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectDoctorSlot(doc, doc.slots[0]);
                              scrollToBookingPanel();
                            }}
                            className="min-h-[36px] rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap hover:bg-teal-800"
                          >
                            Select
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleDoctorBookmark(doc.id)}
                          className="min-h-[36px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}

                  {savedClinics.map((clinic) => (
                    <div
                      key={clinic.id}
                      className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-semibold text-slate-900">
                          {clinic.name}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-600">
                          {clinic.campus} · {clinic.hours}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => persistFilters({...filters, clinicId: clinic.id})}
                          className="min-h-[36px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800 whitespace-nowrap hover:bg-slate-50"
                        >
                          Filter
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleClinicBookmark(clinic.id)}
                          className="min-h-[36px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Privacy & Storage Architecture Section */}
            <section
              id="persistence"
              className="scroll-mt-24 pt-12"
            >
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-teal-800">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Browser Storage &amp; Input Security</span>
                    </div>
                    <h2 className="mt-1.5 font-display text-xl font-semibold text-slate-900">
                      Data Boundaries &amp; Safe Storage Fallback
                    </h2>
                    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
                      Filters and provider bookmarks persist in <code className="font-mono text-xs">localStorage</code>{' '}
                      across sessions, while in-progress booking forms remain isolated per browser
                      tab in <code className="font-mono text-xs">sessionStorage</code>. Every payload
                      undergoes schema verification, control-character stripping, HTML angle-bracket
                      rejection, and sensitive-field blocking—automatically falling back to memory if
                      browser storage is full or disabled.
                    </p>
                  </div>

                  {appConfig.enableDiagnostics && (
                    <button
                      type="button"
                      onClick={() => {
                        refreshDiagnostics();
                        setDiagnosticsOpen(true);
                      }}
                      className="min-h-[40px] shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-900 whitespace-nowrap transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                    >
                      Storage Diagnostics
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>

          <div className="lg:sticky lg:top-24 lg:col-span-4">
            <BookingDraftPanel
              draft={draft}
              fieldErrors={draftErrors}
              confirmation={confirmation}
              onUpdateField={handleUpdateDraftField}
              onSelectSlot={handleUpdateDraftSlot}
              onClearDraft={handleClearDraft}
              onSubmitBooking={handleSubmitBooking}
              onDismissConfirmation={() => setConfirmation(null)}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            {appConfig.appName} · Patient Scheduling Desk:{' '}
            <span className="font-mono text-slate-700 tabular-nums">{appConfig.supportPhone}</span>
          </p>
          <p>
            Non-emergency outpatient scheduling only. For urgent care, dial your local emergency
            number.
          </p>
        </div>
      </footer>

      <DiagnosticsModal
        open={diagnosticsOpen}
        snapshot={diagnosticsSnapshot}
        onClose={() => setDiagnosticsOpen(false)}
        onResetLocal={handleResetLocalStorage}
      />
    </div>
  );
}

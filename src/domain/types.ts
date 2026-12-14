export type Specialty =
  | 'Cardiology'
  | 'Neurology'
  | 'Pediatrics'
  | 'Orthopedics'
  | 'Dermatology'
  | 'Internal Medicine';

export type VisitMode = 'all' | 'in-person' | 'telehealth';
export type AppointmentVisitType = 'in-person' | 'telehealth';
export type SortOption = 'next-available' | 'rating' | 'experience';

export type VisitCategory =
  | 'new-consultation'
  | 'follow-up'
  | 'annual-wellness'
  | 'second-opinion'
  | 'lab-review';

export interface Clinic {
  id: string;
  name: string;
  campus: string;
  addressLine: string;
  phone: string;
  hours: string;
  parkingNote: string;
  departments: Specialty[];
}

export interface AppointmentSlot {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM (24h)
  displayTime: string;
  visitTypes: AppointmentVisitType[];
  durationMinutes: number;
}

export interface Doctor {
  id: string;
  name: string;
  credentials: string;
  specialty: Specialty;
  clinicId: string;
  yearsExperience: number;
  rating: number;
  reviewCount: number;
  nextAvailableLabel: string;
  avgWaitMinutes: number;
  languages: string[];
  acceptingNewPatients: boolean;
  portraitUrl?: string;
  initials: string;
  avatarTone: string;
  bio: string;
  slots: AppointmentSlot[];
}

export interface DirectoryFilters {
  schemaVersion: 1;
  searchQuery: string;
  specialty: Specialty | 'all';
  clinicId: string;
  visitMode: VisitMode;
  availableTodayOnly: boolean;
  bookmarkedOnly: boolean;
  sortBy: SortOption;
}

export interface BookmarkState {
  schemaVersion: 1;
  doctorIds: string[];
  clinicIds: string[];
  updatedAt: string;
}

export interface BookingDraft {
  schemaVersion: 1;
  doctorId: string;
  clinicId: string;
  slotId: string;
  appointmentDate: string;
  visitType: AppointmentVisitType;
  visitCategory: VisitCategory;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  schedulingNote: string;
  consentConfirmed: boolean;
  updatedAt: string;
}

export interface AppointmentConfirmation {
  confirmationCode: string;
  doctorName: string;
  doctorCredentials: string;
  specialty: Specialty;
  clinicName: string;
  clinicAddress: string;
  appointmentDate: string;
  slotDisplayTime: string;
  visitType: AppointmentVisitType;
  visitCategory: VisitCategory;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  submittedAt: string;
}

export type StorageBackendMode = 'web-storage' | 'memory-fallback';

export type TimingOperation = 'read' | 'write' | 'validate';

export interface TimingStats {
  count: number;
  lastMs: number;
  avgMs: number;
  minMs: number;
  maxMs: number;
}

export interface StorageDiagnosticEvent {
  id: string;
  timestamp: string;
  scope: 'localStorage' | 'sessionStorage';
  code: string;
  message: string;
}

export interface StorageDiagnosticsSnapshot {
  localStorageMode: StorageBackendMode;
  sessionStorageMode: StorageBackendMode;
  localBytesUsed: number;
  sessionBytesUsed: number;
  maxBytesPerKey: number;
  timings: Record<TimingOperation, TimingStats>;
  recentEvents: StorageDiagnosticEvent[];
}

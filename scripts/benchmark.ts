import {performance} from 'node:perf_hooks';
import {PersistenceService, type StorageLike} from '../src/lib/storage';
import {
  createDefaultBookmarks,
  createDefaultBookingDraft,
  createDefaultFilters,
} from '../src/lib/validation';

function createBenchmarkStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, val) => {
      map.set(key, val);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

const ITERATIONS = 1000;
const service = new PersistenceService({
  localBackend: createBenchmarkStorage(),
  sessionBackend: createBenchmarkStorage(),
});

const sampleFilters = {
  ...createDefaultFilters(),
  searchQuery: 'Cardiology North Pavilion',
  specialty: 'Cardiology' as const,
  clinicId: 'north-pavilion',
  visitMode: 'telehealth' as const,
  availableTodayOnly: true,
};

const sampleBookmarks = {
  ...createDefaultBookmarks(),
  doctorIds: ['dr-sarah-jenkins', 'dr-marcus-vance', 'dr-claire-bennett'],
  clinicIds: ['north-pavilion', 'family-wing'],
};

const sampleDraft = {
  ...createDefaultBookingDraft(),
  doctorId: 'dr-sarah-jenkins',
  clinicId: 'north-pavilion',
  slotId: 'sj-0930',
  appointmentDate: '2026-12-14',
  visitType: 'in-person' as const,
  patientName: 'Jordan Alvarez',
  patientEmail: 'jordan.alvarez@example.com',
  patientPhone: '(555) 234-8910',
  schedulingNote: 'Morning callback preferred',
  consentConfirmed: true,
};

const totalStart = performance.now();

for (let i = 0; i < ITERATIONS; i += 1) {
  service.saveFilters(sampleFilters);
  service.loadFilters();
  service.saveBookmarks(sampleBookmarks);
  service.loadBookmarks();
  service.saveBookingDraft(sampleDraft);
  service.loadBookingDraft();
}

const totalMs = performance.now() - totalStart;
const snapshot = service.getDiagnosticsSnapshot();

console.log(
  JSON.stringify(
    {
      iterationsPerFlow: ITERATIONS,
      totalOpsMeasured:
        snapshot.timings.read.count +
        snapshot.timings.write.count +
        snapshot.timings.validate.count,
      totalWallClockMs: Number(totalMs.toFixed(2)),
      timings: snapshot.timings,
    },
    null,
    2,
  ),
);

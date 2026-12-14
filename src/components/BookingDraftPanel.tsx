import {AlertCircle, CalendarCheck, CheckCircle2, ShieldCheck, Trash2} from 'lucide-react';
import React from 'react';
import {CLINIC_BY_ID, DOCTOR_BY_ID} from '../data/hospitalCatalog';
import type {
  AppointmentConfirmation,
  AppointmentSlot,
  AppointmentVisitType,
  BookingDraft,
  VisitCategory,
} from '../domain/types';

interface BookingDraftPanelProps {
  draft: BookingDraft;
  fieldErrors: Partial<Record<keyof BookingDraft | 'form', string>>;
  confirmation: AppointmentConfirmation | null;
  onUpdateField: <K extends keyof BookingDraft>(field: K, value: BookingDraft[K]) => void;
  onSelectSlot: (slot: AppointmentSlot) => void;
  onClearDraft: () => void;
  onSubmitBooking: (event: React.FormEvent) => void;
  onDismissConfirmation: () => void;
}

const VISIT_CATEGORY_OPTIONS: {value: VisitCategory; label: string}[] = [
  {value: 'new-consultation', label: 'New Consultation'},
  {value: 'follow-up', label: 'Follow-Up Visit'},
  {value: 'annual-wellness', label: 'Annual Wellness Check'},
  {value: 'second-opinion', label: 'Second Opinion'},
  {value: 'lab-review', label: 'Routine Lab Review'},
];

export const BookingDraftPanel: React.FC<BookingDraftPanelProps> = ({
  draft,
  fieldErrors,
  confirmation,
  onUpdateField,
  onSelectSlot,
  onClearDraft,
  onSubmitBooking,
  onDismissConfirmation,
}) => {
  const selectedDoctor = draft.doctorId ? DOCTOR_BY_ID.get(draft.doctorId) : undefined;
  const selectedClinic = draft.clinicId ? CLINIC_BY_ID.get(draft.clinicId) : undefined;
  const selectedSlot = selectedDoctor?.slots.find((s) => s.id === draft.slotId);

  if (confirmation) {
    return (
      <aside
        id="booking-panel"
        aria-label="Appointment Confirmation"
        className="rounded-xl border border-emerald-300 bg-white p-6"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Appointment Request Confirmed
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Your tab draft has been cleared from sessionStorage and your reservation receipt is
              ready below.
            </p>
          </div>
        </div>

        <dl className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-500">Confirmation</dt>
            <dd className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
              {confirmation.confirmationCode}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-500">Physician</dt>
            <dd className="font-medium text-slate-900 text-right">
              {confirmation.doctorName} · {confirmation.specialty}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-500">Clinic</dt>
            <dd className="text-slate-800 text-right">{confirmation.clinicName}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-500">Date &amp; Time</dt>
            <dd className="font-mono text-xs font-medium text-slate-900 tabular-nums">
              {confirmation.appointmentDate} · {confirmation.slotDisplayTime}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-500">Visit Format</dt>
            <dd className="capitalize text-slate-800">{confirmation.visitType}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-500">Patient</dt>
            <dd className="text-slate-800 text-right">{confirmation.patientName}</dd>
          </div>
        </dl>

        <button
          type="button"
          onClick={onDismissConfirmation}
          className="mt-6 min-h-[40px] w-full rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Schedule Another Visit
        </button>
      </aside>
    );
  }

  const hasDraftActivity = Boolean(
    draft.doctorId ||
      draft.patientName ||
      draft.patientEmail ||
      draft.patientPhone ||
      draft.schedulingNote,
  );

  return (
    <aside
      id="booking-panel"
      aria-label="Tab-Scoped Booking Draft"
      className="scroll-mt-24 rounded-xl border border-slate-200 bg-white p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Appointment Booking Draft
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Saved in this browser tab only (sessionStorage)
          </p>
        </div>

        {hasDraftActivity && (
          <button
            type="button"
            onClick={onClearDraft}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 whitespace-nowrap transition-colors duration-150 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear Draft
          </button>
        )}
      </div>

      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
        {selectedDoctor ? (
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-display text-sm font-semibold text-slate-900">
                {selectedDoctor.name}
              </p>
              <span className="text-xs font-medium text-teal-800">{selectedDoctor.specialty}</span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {selectedClinic?.name ?? 'Meridian Clinic'} · {selectedClinic?.addressLine}
            </p>
            <div className="mt-3">
              <label
                htmlFor="draft-slot-select"
                className="block text-xs font-medium text-slate-700"
              >
                Selected Time Slot
              </label>
              <select
                id="draft-slot-select"
                value={draft.slotId}
                onChange={(e) => {
                  const found = selectedDoctor.slots.find((s) => s.id === e.target.value);
                  if (found) onSelectSlot(found);
                }}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                <option value="">Choose an available time</option>
                {selectedDoctor.slots.map((slot) => (
                  <option key={slot.id} value={slot.id}>
                    {slot.date} · {slot.displayTime} ({slot.durationMinutes} min)
                  </option>
                ))}
              </select>
            </div>
            {fieldErrors.slotId && (
              <p role="alert" className="mt-1.5 text-xs text-red-700">
                {fieldErrors.slotId}
              </p>
            )}
          </div>
        ) : (
          <div className="flex items-start gap-2.5 text-xs text-slate-600">
            <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
            <p>
              Select any available time slot from a physician card to link a provider and campus to
              this tab&apos;s booking draft.
            </p>
          </div>
        )}
        {fieldErrors.doctorId && (
          <p role="alert" className="mt-1.5 text-xs text-red-700">
            {fieldErrors.doctorId}
          </p>
        )}
      </div>

      <form onSubmit={onSubmitBooking} noValidate className="mt-5 space-y-4">
        <div>
          <span className="block text-xs font-medium text-slate-700">Visit Format</span>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
            {(['in-person', 'telehealth'] as AppointmentVisitType[]).map((mode) => {
              const supported = selectedSlot ? selectedSlot.visitTypes.includes(mode) : true;
              const active = draft.visitType === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={!supported}
                  onClick={() => onUpdateField('visitType', mode)}
                  className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  } ${!supported ? 'cursor-not-allowed opacity-45' : ''}`}
                >
                  {mode === 'in-person' ? 'In-Person' : 'Telehealth'}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="visit-category" className="block text-xs font-medium text-slate-700">
            Visit Type
          </label>
          <select
            id="visit-category"
            value={draft.visitCategory}
            onChange={(e) => onUpdateField('visitCategory', e.target.value as VisitCategory)}
            className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
          >
            {VISIT_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="patient-name" className="block text-xs font-medium text-slate-700">
            Full Name
          </label>
          <input
            id="patient-name"
            type="text"
            autoComplete="name"
            maxLength={80}
            value={draft.patientName}
            onChange={(e) => onUpdateField('patientName', e.target.value)}
            placeholder="Jordan Alvarez"
            className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
          />
          {fieldErrors.patientName && (
            <p role="alert" className="mt-1 text-xs text-red-700">
              {fieldErrors.patientName}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="patient-email" className="block text-xs font-medium text-slate-700">
            Confirmation Email
          </label>
          <input
            id="patient-email"
            type="email"
            autoComplete="email"
            maxLength={120}
            value={draft.patientEmail}
            onChange={(e) => onUpdateField('patientEmail', e.target.value)}
            placeholder="jordan.alvarez@example.com"
            className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
          />
          {fieldErrors.patientEmail && (
            <p role="alert" className="mt-1 text-xs text-red-700">
              {fieldErrors.patientEmail}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="patient-phone" className="block text-xs font-medium text-slate-700">
            Callback Phone
          </label>
          <input
            id="patient-phone"
            type="tel"
            autoComplete="tel"
            maxLength={24}
            value={draft.patientPhone}
            onChange={(e) => onUpdateField('patientPhone', e.target.value)}
            placeholder="(555) 234-8910"
            className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
          />
          {fieldErrors.patientPhone && (
            <p role="alert" className="mt-1 text-xs text-red-700">
              {fieldErrors.patientPhone}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="scheduling-note" className="block text-xs font-medium text-slate-700">
            Accessibility or Scheduling Note (Optional)
          </label>
          <textarea
            id="scheduling-note"
            rows={2}
            maxLength={160}
            value={draft.schedulingNote}
            onChange={(e) => onUpdateField('schedulingNote', e.target.value)}
            placeholder="Interpreter preference or wheelchair access request"
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
          />
          <p className="mt-1 text-[11px] leading-snug text-slate-500">
            Do not enter medical diagnoses, SSNs, insurance IDs, or passwords.
          </p>
          {fieldErrors.schedulingNote && (
            <p role="alert" className="mt-1 text-xs text-red-700">
              {fieldErrors.schedulingNote}
            </p>
          )}
        </div>

        <label className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-600">
          <input
            type="checkbox"
            checked={draft.consentConfirmed}
            onChange={(e) => onUpdateField('consentConfirmed', e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
          />
          <span>
            I confirm this is a non-emergency scheduling request and accept standard clinic arrival
            guidelines.
          </span>
        </label>
        {fieldErrors.consentConfirmed && (
          <p role="alert" className="text-xs text-red-700">
            {fieldErrors.consentConfirmed}
          </p>
        )}

        {fieldErrors.form && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{fieldErrors.form}</span>
          </div>
        )}

        <button
          type="submit"
          className="min-h-[44px] w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Confirm Appointment
        </button>

        <div className="flex items-center gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden="true" />
          <span>Sanitized and schema-checked before saving to sessionStorage.</span>
        </div>
      </form>
    </aside>
  );
};

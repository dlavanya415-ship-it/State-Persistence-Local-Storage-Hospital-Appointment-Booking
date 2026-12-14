import {Bookmark, Clock, MapPin, Video} from 'lucide-react';
import React, {useState} from 'react';
import type {AppointmentSlot, Clinic, Doctor} from '../domain/types';

interface DoctorCardProps {
  doctor: Doctor;
  clinic: Clinic | undefined;
  isBookmarked: boolean;
  selectedSlotId: string;
  selectedDoctorId: string;
  onToggleBookmark: (doctorId: string) => void;
  onSelectSlot: (doctor: Doctor, slot: AppointmentSlot) => void;
}

export const DoctorCard: React.FC<DoctorCardProps> = ({
  doctor,
  clinic,
  isBookmarked,
  selectedSlotId,
  selectedDoctorId,
  onToggleBookmark,
  onSelectSlot,
}) => {
  const [imageError, setImageError] = useState(false);
  const isDoctorSelected = selectedDoctorId === doctor.id;

  return (
    <article
      className={`rounded-xl border bg-white p-6 transition-colors duration-150 ${
        isDoctorSelected
          ? 'border-teal-700 ring-1 ring-teal-700/20'
          : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          {doctor.portraitUrl && !imageError ? (
            <img
              src={doctor.portraitUrl}
              alt={`${doctor.name}, ${doctor.specialty}`}
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 object-cover object-top"
            />
          ) : (
            <div
              aria-hidden="true"
              className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-xl font-display text-lg font-semibold ${doctor.avatarTone}`}
            >
              {doctor.initials}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                {doctor.name}
              </h3>
              <span className="text-sm font-medium text-slate-500">{doctor.credentials}</span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
              <span className="font-medium text-teal-800">{doctor.specialty}</span>
              <span aria-hidden="true">·</span>
              <span>{clinic?.name ?? 'Meridian Clinic'}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{doctor.yearsExperience} yrs experience</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {doctor.rating.toFixed(1)} ({doctor.reviewCount} reviews)
              </span>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{doctor.bio}</p>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {clinic?.campus ?? 'Main Campus'}
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                Avg wait {doctor.avgWaitMinutes} min
              </span>
              <span>Languages: {doctor.languages.join(', ')}</span>
              {!doctor.acceptingNewPatients && (
                <span className="font-medium text-amber-800">Existing patients only</span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleBookmark(doctor.id)}
          aria-pressed={isBookmarked}
          aria-label={isBookmarked ? `Remove ${doctor.name} from saved` : `Save ${doctor.name}`}
          className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 self-start rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
            isBookmarked
              ? 'border-teal-700 bg-teal-50 text-teal-900 hover:bg-teal-100'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
          }`}
        >
          <Bookmark
            className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-teal-700 text-teal-700' : 'text-slate-500'}`}
            aria-hidden="true"
          />
          {isBookmarked ? 'Saved' : 'Save'}
        </button>
      </div>

      <div className="mt-5 border-t border-slate-100 pt-4">
        <div className="mb-2.5 flex items-center justify-between text-xs text-slate-500">
          <span className="font-medium text-slate-700">
            Next opening: {doctor.nextAvailableLabel}
          </span>
          <span>Select a time to populate your tab draft</span>
        </div>

        <div className="flex flex-wrap gap-2">
          {doctor.slots.map((slot) => {
            const isSlotSelected = isDoctorSelected && selectedSlotId === slot.id;
            const hasTelehealth = slot.visitTypes.includes('telehealth');
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => onSelectSlot(doctor, slot)}
                aria-pressed={isSlotSelected}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                  isSlotSelected
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-teal-700/50 hover:bg-teal-50/60'
                }`}
              >
                <span className="font-mono tabular-nums">{slot.date.slice(5)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{slot.displayTime}</span>
                {hasTelehealth && (
                  <Video
                    className={`h-3.5 w-3.5 ${isSlotSelected ? 'text-teal-100' : 'text-teal-700'}`}
                    aria-label="Telehealth available"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </article>
  );
};

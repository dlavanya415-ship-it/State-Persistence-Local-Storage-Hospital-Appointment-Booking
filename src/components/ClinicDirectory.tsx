import {Bookmark, Building2, Clock, MapPin, Phone} from 'lucide-react';
import React from 'react';
import type {Clinic} from '../domain/types';

interface ClinicDirectoryProps {
  clinics: Clinic[];
  bookmarkedClinicIds: string[];
  activeClinicId: string;
  onToggleClinicBookmark: (clinicId: string) => void;
  onFilterByClinic: (clinicId: string) => void;
}

export const ClinicDirectory: React.FC<ClinicDirectoryProps> = ({
  clinics,
  bookmarkedClinicIds,
  activeClinicId,
  onToggleClinicBookmark,
  onFilterByClinic,
}) => {
  return (
    <section id="clinics" className="scroll-mt-24 pt-12">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Hospital Clinics &amp; Campuses
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Bookmark preferred locations for faster filtering across sessions.
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        {clinics.map((clinic) => {
          const isSaved = bookmarkedClinicIds.includes(clinic.id);
          const isFiltered = activeClinicId === clinic.id;
          return (
            <div
              key={clinic.id}
              className={`flex flex-col justify-between rounded-xl border bg-white p-6 ${
                isFiltered ? 'border-teal-700' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-teal-800">
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{clinic.campus}</span>
                    </div>
                    <h3 className="mt-1 font-display text-lg font-semibold text-slate-900">
                      {clinic.name}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleClinicBookmark(clinic.id)}
                    aria-pressed={isSaved}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                      isSaved
                        ? 'border-teal-700 bg-teal-50 text-teal-900 hover:bg-teal-100'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Bookmark
                      className={`h-3.5 w-3.5 ${isSaved ? 'fill-teal-700 text-teal-700' : 'text-slate-500'}`}
                      aria-hidden="true"
                    />
                    {isSaved ? 'Saved' : 'Save Clinic'}
                  </button>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <p className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{clinic.addressLine}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="tabular-nums">{clinic.hours}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="font-mono tabular-nums">{clinic.phone}</span>
                  </p>
                </div>

                <p className="mt-3 text-xs text-slate-500">
                  Departments: {clinic.departments.join(' · ')}
                </p>
                <p className="mt-1 text-xs text-slate-500">Parking: {clinic.parkingNote}</p>
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => onFilterByClinic(isFiltered ? 'all' : clinic.id)}
                  className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-800 whitespace-nowrap transition-colors duration-150 hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                >
                  {isFiltered ? 'Show All Campuses' : 'Filter Specialists Here'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

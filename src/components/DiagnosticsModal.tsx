import {X} from 'lucide-react';
import React from 'react';
import type {StorageDiagnosticsSnapshot} from '../domain/types';

interface DiagnosticsModalProps {
  open: boolean;
  snapshot: StorageDiagnosticsSnapshot;
  onClose: () => void;
  onResetLocal: () => void;
}

export const DiagnosticsModal: React.FC<DiagnosticsModalProps> = ({
  open,
  snapshot,
  onClose,
  onResetLocal,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="diagnostics-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="diagnostics-title" className="font-display text-lg font-semibold text-slate-900">
              Storage &amp; Validation Diagnostics
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Live execution timing and storage fallback state measured in this browser session.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close diagnostics"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">localStorage (Filters &amp; Bookmarks)</p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
              {snapshot.localStorageMode === 'web-storage'
                ? 'Active (Browser localStorage)'
                : 'In-Memory Fallback'}
            </p>
            <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
              Used: {snapshot.localBytesUsed} / {snapshot.maxBytesPerKey} bytes per key
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">sessionStorage (Tab Booking Draft)</p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
              {snapshot.sessionStorageMode === 'web-storage'
                ? 'Active (Browser sessionStorage)'
                : 'In-Memory Fallback'}
            </p>
            <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
              Used: {snapshot.sessionBytesUsed} / {snapshot.maxBytesPerKey} bytes per key
            </p>
          </div>
        </div>

        <div className="mt-6">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Measured Operation Latency (ms)
          </h3>
          <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Operation</th>
                  <th className="px-3 py-2 text-right font-medium">Calls</th>
                  <th className="px-3 py-2 text-right font-medium">Last (ms)</th>
                  <th className="px-3 py-2 text-right font-medium">Avg (ms)</th>
                  <th className="px-3 py-2 text-right font-medium">Max (ms)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-slate-800">
                {(['read', 'write', 'validate'] as const).map((op) => {
                  const row = snapshot.timings[op];
                  return (
                    <tr key={op}>
                      <td className="px-3 py-2 font-sans font-medium capitalize text-slate-900">
                        {op}
                      </td>
                      <td className="px-3 py-2 text-right">{row.count}</td>
                      <td className="px-3 py-2 text-right">{row.lastMs.toFixed(3)}</td>
                      <td className="px-3 py-2 text-right">{row.avgMs.toFixed(3)}</td>
                      <td className="px-3 py-2 text-right">{row.maxMs.toFixed(3)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-6">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Recovery &amp; Fallback Log
          </h3>
          {snapshot.recentEvents.length === 0 ? (
            <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              No storage errors or fallback transitions recorded in this session.
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {snapshot.recentEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="font-semibold">
                      {ev.scope} · {ev.code}
                    </span>
                    <span>{ev.timestamp}</span>
                  </div>
                  <p className="mt-1">{ev.message}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onResetLocal}
            className="min-h-[40px] rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            Reset Local Filters &amp; Bookmarks
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

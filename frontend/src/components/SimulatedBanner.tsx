'use client';

import React from 'react';
import { ShieldAlert } from 'lucide-react';

export function SimulatedBanner() {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-950"
    >
      <div className="flex items-center gap-2">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
        <span>
          <strong>Simulated Environment:</strong> All balances, transfers, statements, and disputes
          use simulated data. No real funds or banking credentials are used.
        </span>
      </div>
      <span className="rounded bg-amber-200/80 px-2 py-0.5 text-xs font-medium text-amber-900">
        SIMULATED MODE
      </span>
    </div>
  );
}
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Report = {
  id: string;
  title: string;
  periodStart: string;
  periodEnd: string;
  createdAt: string;
  summaryJson: Record<string, unknown>;
};

export default function ReportsPage() {
  const params = useParams<{ id: string }>();
  const [items, setItems] = useState<Report[]>([]);
  const [active, setActive] = useState<Report | null>(null);
  const [error, setError] = useState('');

  async function load() {
    setItems(await api<Report[]>(`/reports/workspace/${params.id}`));
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, [params.id]);

  async function generate() {
    setError('');
    try {
      const r = await api<Report>(`/reports/workspace/${params.id}/monthly`, {
        method: 'POST',
      });
      setActive(r);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  const summary = active?.summaryJson as {
    metrics?: {
      growth?: number;
      reach?: number;
      engagement?: number;
      ctr?: number;
      roiEstimate?: number;
    };
    totals?: { views?: number; likes?: number; comments?: number };
  };

  return (
    <DashboardShell>
      <div className="animate-rise max-w-3xl space-y-6">
        <div>
          <Link href={`/workspaces/${params.id}`} className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline">
            ← Client CRM
          </Link>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-5">
            <div>
              <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
                Client Reports
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Monthly PDF-ready summaries: growth, reach, engagement, ROI.
              </p>
            </div>
            <button
              type="button"
              onClick={() => generate()}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
            >
              Generate This Month
            </button>
          </div>
        </div>
        {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-2">
            {items.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setActive(r)}
                className={`block w-full rounded-2xl border p-4 text-left text-xs transition-all ${
                  active?.id === r.id
                    ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/40 shadow-xs'
                    : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="font-bold text-slate-900 dark:text-white">{r.title}</div>
                <div className="mt-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  {new Date(r.createdAt).toLocaleString()}
                </div>
              </button>
            ))}
            {!items.length && (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-6 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
                No reports generated yet.
              </div>
            )}
          </div>
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-xs shadow-sm space-y-4">
            {!active && <p className="text-slate-400 dark:text-slate-500 font-medium">Select or generate a report on the left.</p>}
            {active && (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">{active.title}</h2>
                  <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {new Date(active.periodStart).toLocaleDateString()} –{' '}
                    {new Date(active.periodEnd).toLocaleDateString()}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Stat
                    label="Views"
                    value={String(summary?.totals?.views ?? 0)}
                  />
                  <Stat
                    label="Reach"
                    value={String(summary?.metrics?.reach ?? 0)}
                  />
                  <Stat
                    label="Growth"
                    value={`${Math.round((summary?.metrics?.growth ?? 0) * 100)}%`}
                  />
                  <Stat
                    label="Engagement"
                    value={`${((summary?.metrics?.engagement ?? 0) * 100).toFixed(1)}%`}
                  />
                  <Stat
                    label="CTR"
                    value={`${((summary?.metrics?.ctr ?? 0) * 100).toFixed(1)}%`}
                  />
                  <Stat
                    label="ROI Est."
                    value={(summary?.metrics?.roiEstimate ?? 0).toFixed(1)}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Print / Save PDF Report
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200/60 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3.5">
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
      <div className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">{value}</div>
    </div>
  );
}

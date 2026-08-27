'use client';

import { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type QueueRow = {
  id: string;
  status: string;
  platform: string;
  scheduledAt: string | null;
  contentItem: { id: string; title: string; statusKey: string };
  workspace: { id: string; clientName: string };
};

export default function PublishingPage() {
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  function load() {
    api<QueueRow[]>('/publishing/queue')
      .then(setRows)
      .catch((e: Error) => setError(e.message));
  }

  useEffect(() => {
    load();
  }, []);

  async function schedule(id: string) {
    const when = new Date(Date.now() + 5 * 60_000).toISOString();
    setBusy(id);
    try {
      await api(`/publishing/queue/${id}/schedule`, {
        method: 'PATCH',
        body: JSON.stringify({ scheduledAt: when }),
      });
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function retry(id: string) {
    setBusy(id);
    try {
      await api(`/publishing/queue/${id}/retry`, { method: 'POST' });
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <DashboardShell>
      <div className="animate-rise space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">Publishing queue</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Items ready from workflow — schedule or retry delivery.
          </p>
        </div>
        {error ? (
          <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
        ) : null}
        <div className="space-y-2">
          {rows.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 shadow-xs"
            >
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">{r.contentItem.title}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {r.workspace.clientName} · <span className="font-semibold text-teal-600 dark:text-teal-400">{r.platform}</span> · {r.status}
                  {r.scheduledAt
                    ? ` · ${new Date(r.scheduledAt).toLocaleString()}`
                    : ''}
                </div>
              </div>
              <div className="flex gap-2">
                {r.status === 'pending' || r.status === 'failed' ? (
                  <button
                    type="button"
                    disabled={busy === r.id}
                    onClick={() => schedule(r.id)}
                    className="rounded-xl bg-teal-600 hover:bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50 transition-colors"
                  >
                    Schedule +5m
                  </button>
                ) : null}
                {r.status === 'failed' ? (
                  <button
                    type="button"
                    disabled={busy === r.id}
                    onClick={() => retry(r.id)}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                  >
                    Retry
                  </button>
                ) : null}
              </div>
            </div>
          ))}
          {!rows.length && !error ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 px-4 py-10 text-center text-sm text-slate-400 dark:text-slate-500">
              Queue is empty.
            </div>
          ) : null}
        </div>
      </div>
    </DashboardShell>
  );
}

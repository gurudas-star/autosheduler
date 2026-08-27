'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type ContentRow = {
  id: string;
  title: string;
  statusKey: string;
  platform: string | null;
  workspace: { id: string; clientName: string };
};

export default function ContentListPage() {
  const [rows, setRows] = useState<ContentRow[]>([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    api<ContentRow[]>(`/content?${params.toString()}`)
      .then(setRows)
      .catch((e: Error) => setError(e.message));
  }, [q]);

  return (
    <DashboardShell>
      <div className="animate-rise space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">Content pipeline</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Workflow content items across your clients.
          </p>
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search title / caption…"
          className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 outline-none ring-teal-500/30 focus:ring-2 focus:border-teal-500"
        />
        {error ? (
          <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
        ) : null}
        <div className="space-y-2">
          {rows.map((r) => (
            <Link
              key={r.id}
              href={`/content/${r.id}`}
              className="block rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 hover:border-teal-500/50 dark:hover:border-teal-500/50 transition-colors shadow-xs"
            >
              <div className="font-semibold text-slate-900 dark:text-white">{r.title}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {r.workspace.clientName} · <span className="font-medium text-teal-600 dark:text-teal-400">{r.statusKey}</span>
                {r.platform ? ` · ${r.platform}` : ''}
              </div>
            </Link>
          ))}
          {!rows.length && !error ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 px-4 py-10 text-center text-sm text-slate-400 dark:text-slate-500">
              No content matched.
            </div>
          ) : null}
        </div>
      </div>
    </DashboardShell>
  );
}

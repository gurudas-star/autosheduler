'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

export default function NewWorkspacePage() {
  const router = useRouter();
  const [error, setError] = useState('');

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const ws = await api<{ id: string }>('/workspaces', {
        method: 'POST',
        body: JSON.stringify({
          clientName: String(fd.get('clientName')),
          timezone: String(fd.get('timezone') || 'UTC'),
          requiresApproval: fd.get('requiresApproval') === 'on',
        }),
      });
      localStorage.setItem('af_workspace', ws.id);
      router.push(`/workspaces/${ws.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <DashboardShell>
      <div className="animate-rise space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">New Workspace</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create a dedicated workspace for a new client or internal brand campaign.
          </p>
        </div>

        <form
          onSubmit={onSubmit}
          className="max-w-lg space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
        >
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Client / Brand Name
            <input
              name="clientName"
              required
              placeholder="e.g. Acme Corp"
              className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
            />
          </label>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Timezone
            <input
              name="timezone"
              defaultValue="Asia/Kolkata"
              className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-teal-500"
            />
          </label>
          <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 pt-1">
            <input name="requiresApproval" type="checkbox" defaultChecked className="rounded accent-teal-600" />
            Require client approval before publishing
          </label>
          {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
          <button
            type="submit"
            className="rounded-xl bg-teal-600 hover:bg-teal-700 px-6 py-3 text-xs font-bold text-white shadow-xs transition-colors"
          >
            Create Workspace
          </button>
        </form>
      </div>
    </DashboardShell>
  );
}

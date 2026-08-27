'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type ClientUser = {
  id: string;
  email: string;
  name: string;
  createdAt: string;
};

export default function WorkspaceClientsPage() {
  const params = useParams<{ id: string }>();
  const [clients, setClients] = useState<ClientUser[]>([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const portalUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/client/login`
      : 'http://localhost:3000/client/login';

  async function load() {
    const list = await api<ClientUser[]>(
      `/workspaces/${params.id}/client-users`,
    );
    setClients(list);
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, [params.id]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setMsg('');
    const fd = new FormData(e.currentTarget);
    try {
      const created = await api<{ email: string; portalUrl: string }>(
        `/workspaces/${params.id}/client-users`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: String(fd.get('name')),
            email: String(fd.get('email')),
            password: String(fd.get('password')),
          }),
        },
      );
      setMsg(
        `Client created. Share portal ${created.portalUrl} with email ${created.email} and the password you set.`,
      );
      (e.target as HTMLFormElement).reset();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <DashboardShell>
      <div className="animate-rise space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">Client Logins</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create email/password access for this brand’s reviewers. They sign in at{' '}
            <a href={portalUrl} className="text-teal-600 dark:text-teal-400 font-bold underline" target="_blank" rel="noreferrer">
              {portalUrl}
            </a>{' '}
            to approve/reject posts.
          </p>
        </div>

        <form
          onSubmit={onSubmit}
          className="max-w-lg space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
        >
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Name
            <input
              name="name"
              required
              placeholder="e.g. Sarah Jenkins (Client Manager)"
              className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
            />
          </label>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Email (Login ID)
            <input
              name="email"
              type="email"
              required
              placeholder="sarah@clientbrand.com"
              className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
            />
          </label>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Password (Min 8 Characters)
            <input
              name="password"
              type="password"
              minLength={8}
              required
              placeholder="••••••••"
              className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-mono text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
            />
          </label>
          <button
            type="submit"
            className="rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
          >
            Create Client Login
          </button>
        </form>

        {msg && <div className="rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50 dark:bg-teal-950/40 p-4 text-xs font-bold text-teal-600 dark:text-teal-400">{msg}</div>}
        {error && <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</div>}

        <div className="space-y-3">
          {clients.map((c) => (
            <div
              key={c.id}
              className="flex justify-between items-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs shadow-sm"
            >
              <div>
                <strong className="text-slate-900 dark:text-white font-bold">{c.name}</strong> · <span className="text-slate-500 dark:text-slate-400">{c.email}</span>
              </div>
              <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Created {new Date(c.createdAt).toLocaleDateString()}
              </div>
            </div>
          ))}
          {!clients.length && (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-6 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
              No client logins created yet.
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}

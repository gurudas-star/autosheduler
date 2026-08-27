'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Note = {
  id: string;
  type: string;
  message: string;
  read: boolean;
  createdAt: string;
  post?: {
    id: string;
    status: string;
    workspaceId: string;
    workspace: { clientName: string };
  } | null;
};

function actionFor(n: Note) {
  if (n.type.includes('failed') && n.post) {
    return {
      label: 'Retry / open workspace',
      href: `/workspaces/${n.post.workspaceId}`,
    };
  }
  if (n.type.includes('approval') && n.post) {
    return {
      label: 'Open calendar',
      href: '/calendar',
    };
  }
  if (n.type.includes('token') || n.message.toLowerCase().includes('token')) {
    return { label: 'Reconnect accounts', href: '/dashboard' };
  }
  return null;
}

export default function NotificationsPage() {
  const [items, setItems] = useState<Note[]>([]);
  const [error, setError] = useState('');

  async function load() {
    const rows = await api<Note[]>('/notifications');
    setItems(rows);
  }

  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : 'Failed'));
  }, []);

  async function markOne(id: string) {
    await api(`/notifications/${id}/read`, { method: 'PATCH' });
    await load();
  }

  async function markAll() {
    await api('/notifications/read-all', { method: 'PATCH' });
    await load();
  }

  return (
    <DashboardShell>
      <div className="animate-rise max-w-3xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
              Notifications
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Approvals, publish failures, and account health — one place.
            </p>
          </div>
          <button
            type="button"
            onClick={() => markAll().catch(() => undefined)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Mark all read
          </button>
        </div>

        {error && <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="space-y-2.5">
          {items.map((n) => {
            const action = actionFor(n);
            return (
              <div
                key={n.id}
                className={`rounded-2xl border border-slate-200/80 dark:border-slate-800 px-5 py-4 transition-all ${
                  n.read
                    ? 'bg-slate-50/50 dark:bg-slate-900/40 text-slate-600 dark:text-slate-400'
                    : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{n.message}</div>
                    <div className="mt-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      <span className="font-bold text-teal-600 dark:text-teal-400 uppercase">{n.type}</span>
                      {n.post?.workspace?.clientName
                        ? ` · ${n.post.workspace.clientName}`
                        : ''}
                      {' · '}
                      {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {action && (
                      <Link
                        href={action.href}
                        className="rounded-xl bg-teal-600 hover:bg-teal-700 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-colors"
                      >
                        {action.label}
                      </Link>
                    )}
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => markOne(n.id).catch(() => undefined)}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {!items.length && (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 px-4 py-10 text-center text-sm text-slate-400 dark:text-slate-500">
              No notifications yet. Failed publishes and approval decisions land here.
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}

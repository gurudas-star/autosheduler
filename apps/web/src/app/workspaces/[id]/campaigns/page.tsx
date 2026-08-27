'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Campaign = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  startDate: string | null;
  endDate: string | null;
  _count: { posts: number };
  posts: Array<{
    id: string;
    status: string;
    scheduledAt: string | null;
    targets: Array<{ platform: string }>;
  }>;
};

export default function CampaignsPage() {
  const params = useParams<{ id: string }>();
  const [items, setItems] = useState<Campaign[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setItems(await api<Campaign[]>(`/campaigns/workspace/${params.id}`));
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, [params.id]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api('/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: params.id,
          name,
          description: description || undefined,
        }),
      });
      setName('');
      setDescription('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function duplicate(id: string) {
    await api(`/campaigns/${id}/duplicate`, { method: 'POST' });
    await load();
  }

  return (
    <DashboardShell>
      <div className="animate-rise max-w-3xl space-y-6">
        <div>
          <Link href={`/workspaces/${params.id}`} className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline">
            ← Client CRM
          </Link>
          <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">Campaigns</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Group posts by campaign. Duplicate next year in one click.
          </p>
        </div>

        <form
          onSubmit={onCreate}
          className="space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Campaign name (e.g. Christmas Promo)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
            required
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Campaign description & objectives..."
            rows={2}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
          />
          {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
          <button
            type="submit"
            className="rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
          >
            Create Campaign
          </button>
        </form>

        <div className="space-y-4">
          {items.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-display text-xl font-bold text-slate-900 dark:text-white">{c.name}</div>
                  <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                    {c._count.posts} posts · <span className="font-bold text-teal-600 dark:text-teal-400 capitalize">{c.status}</span>
                  </p>
                  {c.description && (
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{c.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => duplicate(c.id).catch(() => undefined)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Duplicate (+1 year)
                </button>
              </div>
              <div className="space-y-1.5">
                {c.posts.slice(0, 8).map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold capitalize text-slate-700 dark:text-slate-300"
                  >
                    {p.status.replace('_', ' ')} ·{' '}
                    {p.targets.map((t) => t.platform).join(', ')} ·{' '}
                    {p.scheduledAt
                      ? new Date(p.scheduledAt).toLocaleDateString()
                      : 'unscheduled'}
                  </div>
                ))}
                {!c.posts.length && (
                  <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                    No posts attached yet.
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardShell>
  );
}

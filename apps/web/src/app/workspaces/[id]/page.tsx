'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Crm = {
  id: string;
  clientName: string;
  timezone: string;
  requiresApproval: boolean;
  industry: string | null;
  tone: string | null;
  competitors: string | null;
  notes: string | null;
  brandVoice: string | null;
  packageName: string | null;
  brandColorsJson: Record<string, string>;
  socialAccounts: Array<{
    id: string;
    platform: string;
    displayName: string | null;
    status: string;
  }>;
  members: Array<{
    role: string;
    user: { id: string; name: string; email: string; role: string };
  }>;
  progress: {
    publishedThisMonth: number;
    reels: { done: number; limit: number };
    posts: { done: number; limit: number };
    shorts: { done: number; limit: number };
  };
  _count: {
    posts: number;
    campaigns: number;
    invoices: number;
    vaultItems: number;
    tasks: number;
  };
};

type Post = {
  id: string;
  status: string;
  scheduledAt: string | null;
  targets: Array<{ platform: string; publishStatus: string }>;
};

export default function ClientCrmPage() {
  const params = useParams<{ id: string }>();
  const [crm, setCrm] = useState<Crm | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);

  const load = useCallback(async () => {
    if (!params.id) return;
    localStorage.setItem('af_workspace', params.id);
    const [c, p] = await Promise.all([
      api<Crm>(`/crm/${params.id}`),
      api<Post[]>(`/posts/workspace/${params.id}`),
    ]);
    setCrm(c);
    setPosts(p.slice(0, 12));
  }, [params.id]);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  const primary =
    (crm?.brandColorsJson?.primary as string | undefined) || '#0F766E';

  return (
    <DashboardShell>
      <div className="animate-rise space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-5">
          <div>
            <div className="flex items-center gap-3.5">
              <div
                className="h-10 w-10 rounded-xl shadow-xs"
                style={{ background: primary }}
              />
              <div>
                <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
                  {crm?.clientName ?? 'Client'}
                </h1>
                <p className="mt-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {crm?.industry || 'Industry not set'} · {crm?.timezone} ·{' '}
                  {crm?.packageName || 'No package'}
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/workspaces/${params.id}/composer`}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
            >
              + New Post
            </Link>
            <Link
              href={`/workspaces/${params.id}/edit`}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Edit CRM
            </Link>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <ProgressCard
            label="Reels"
            done={crm?.progress.reels.done ?? 0}
            limit={crm?.progress.reels.limit ?? 0}
          />
          <ProgressCard
            label="Posts"
            done={crm?.progress.posts.done ?? 0}
            limit={crm?.progress.posts.limit ?? 0}
          />
          <ProgressCard
            label="Shorts"
            done={crm?.progress.shorts.done ?? 0}
            limit={crm?.progress.shorts.limit ?? 0}
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {(
            [
              ['Write & Compose Post', 'composer', '✍️ Draft caption & upload media', null],
              ['Connected Accounts', 'accounts', '🔑 Manage Instagram, FB, YT, etc.', crm?.socialAccounts.length],
              ['Client Review Logins', 'clients', '👥 Create client approval access', null],
              ['Social Inbox', 'inbox', '💬 Reply to comments & messages', null],
              ['Kanban Task Board', 'tasks', '📋 Track creative & writing tasks', crm?._count.tasks],
              ['Campaign Hub', 'campaigns', '🎯 Multi-post campaigns & topics', crm?._count.campaigns],
              ['Media Library', 'library', '📁 Asset library & folders', null],
              ['Performance Reports', 'reports', '📊 Client analytics & monthly PDF', null],
              ['AI Repurpose Engine', 'repurpose', '🤖 Turn 1 video into 5 posts', null],
              ['Brand Brain AI', 'brain', '🧠 AI voice & guideline training', null],
              ['Client Invoices', 'invoices', '🧾 Package billing & payments', crm?._count.invoices],
              ['Secure Password Vault', 'vault', '🔒 Store client brand credentials', crm?._count.vaultItems],
            ] as const
          ).map(([title, path, desc, count]) => (
            <Link
              key={path}
              href={`/workspaces/${params.id}/${path}`}
              className="group rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm transition-all hover:border-teal-500 hover:shadow-md flex flex-col justify-between"
            >
              <div>
                <div className="font-display text-base font-bold text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                  {title}
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {desc}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs font-bold text-teal-600 dark:text-teal-400">
                <span>{count !== null && count !== undefined ? `${count} items` : 'Open →'}</span>
              </div>
            </Link>
          ))}
        </div>

        <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Recent Posts</h2>
            <Link href="/calendar" className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline">
              Open Calendar →
            </Link>
          </div>
          <div className="space-y-2">
            {posts.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 px-4 py-3 text-xs font-semibold text-slate-900 dark:text-slate-200"
              >
                <span className="capitalize">
                  {p.status.replace('_', ' ')} ·{' '}
                  {p.targets.map((t) => t.platform).join(', ')}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {p.scheduledAt
                    ? new Date(p.scheduledAt).toLocaleString()
                    : '—'}
                </span>
              </div>
            ))}
            {!posts.length && (
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500">No posts created yet.</p>
            )}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">Brand Identity</h2>
            <dl className="space-y-3 text-xs">
              <Row label="Tone" value={crm?.tone} />
              <Row label="Voice" value={crm?.brandVoice} />
              <Row label="Competitors" value={crm?.competitors} />
              <Row label="Notes" value={crm?.notes} />
            </dl>
          </section>

          <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">Team & Social Accounts</h2>
            <div className="space-y-2">
              {(crm?.members ?? []).map((m) => (
                <div
                  key={m.user.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{m.user.name}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{m.user.email}</div>
                  </div>
                  <div className="capitalize font-bold text-teal-600 dark:text-teal-400">{m.role}</div>
                </div>
              ))}
              {!crm?.members?.length && (
                <p className="text-xs font-medium text-slate-400 dark:text-slate-500">No team members assigned yet.</p>
              )}
            </div>

            <h3 className="pt-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              Connected Social Accounts
            </h3>
            <div className="flex flex-wrap gap-2">
              {(crm?.socialAccounts ?? []).map((a) => (
                <span
                  key={a.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-bold capitalize text-slate-700 dark:text-slate-200"
                >
                  {a.platform}
                  {a.status !== 'connected' ? ` · ${a.status}` : ''}
                </span>
              ))}
              {!crm?.socialAccounts?.length && (
                <Link
                  href={`/workspaces/${params.id}/accounts`}
                  className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline"
                >
                  Connect Social Accounts →
                </Link>
              )}
            </div>
          </section>
        </div>
      </div>
    </DashboardShell>
  );
}

function ProgressCard({
  label,
  done,
  limit,
}: {
  label: string;
  done: number;
  limit: number;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((done / limit) * 100)) : 0;
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
      <div className="flex justify-between text-xs font-bold text-slate-900 dark:text-white">
        <span>{label}</span>
        <span className="text-teal-600 dark:text-teal-400">
          {done}/{limit}
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-teal-600 dark:bg-teal-500 transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap text-xs font-medium text-slate-800 dark:text-slate-200">
        {value?.trim() || '—'}
      </dd>
    </div>
  );
}

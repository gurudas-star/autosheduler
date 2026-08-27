'use client';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';
import clsx from 'clsx';

type ActionCenter = {
  greetingName: string;
  counts: {
    scheduledToday: number;
    needClientApproval: number;
    failedYesterday: number;
    commentsNeedReply: number;
    accountsNeedReconnect: number;
    unreadNotifications: number;
  };
  today: Array<{
    id: string;
    status: string;
    scheduledAt: string | null;
    clientName: string;
    platforms: string[];
  }>;
  workspaces: Array<{ id: string; clientName: string }>;
};

type RoleDashboard = {
  role: string;
  user: { name: string; email: string; role: string } | null;
  workspaceCount: number;
  dashboard: {
    type: string;
    counts: Record<string, number>;
    teamByRole?: Array<{ role: string; count: number }>;
    recentDecisions?: Array<{
      id: string;
      decision: string;
      node: string;
      contentTitle: string;
      contentItemId: string;
      createdAt: string;
    }>;
    dueSoon?: Array<{
      id: string;
      title: string;
      dueAt: string | null;
      statusKey: string;
      workspace: { clientName: string };
    }>;
    tasks?: Array<{
      id: string;
      status: string;
      title?: string;
      contentTitle?: string;
      contentItemId?: string;
      clientName?: string;
      node?: string;
    }>;
    recentAiReviews?: Array<{
      id: string;
      score: number | null;
      summary: string;
      status: string;
      contentItemId: string | null;
    }>;
    queue?: Array<{
      id: string;
      status: string;
      platform: string;
      title: string;
      clientName: string;
      scheduledAt: string | null;
    }>;
  };
};

const STAT_HREF: Record<string, string> = {
  activeClients: '/workspaces/new',
  openContent: '/content',
  openWorkflowTasks: '/board',
  publishingQueue: '/publishing',
  failedPublishes: '/publishing',
  aiReviewsCompleted: '/content',
  pending: '/publishing',
  scheduled: '/calendar',
  failed: '/publishing',
  openTasks: '/board',
  changesRequested: '/content',
  pendingReviewTasks: '/board',
  failedAiReviews: '/content',
  assigned: '/content',
  drafts: '/content',
  scheduledToday: '/calendar',
  needClientApproval: '/board',
  unreadNotifications: '/notifications',
};

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function labelize(key: string) {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase())
    .trim();
}

function firstName(name?: string | null) {
  return name?.split(' ')[0] || '';
}

export default function DashboardPage() {
  const [ops, setOps] = useState<ActionCenter | null>(null);
  const [roleDash, setRoleDash] = useState<RoleDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const defaultWs = ops?.workspaces[0]?.id;

  useEffect(() => {
    Promise.all([
      api<ActionCenter>('/agencies/action-center'),
      api<RoleDashboard>('/dashboards/me'),
    ])
      .then(([a, d]) => {
        setOps(a);
        setRoleDash(d);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const c = ops?.counts;
  const rd = roleDash?.dashboard;
  const roleType = (rd?.type ?? roleDash?.role ?? '').replace(/_/g, ' ');
  const name =
    firstName(ops?.greetingName) ||
    firstName(roleDash?.user?.name) ||
    'there';
  const composerHref = defaultWs
    ? `/workspaces/${defaultWs}/composer`
    : '/workspaces/new';

  const kpis: Array<{
    id: string;
    label: string;
    value: number | string;
    href?: string;
    tone?: 'warn' | 'danger';
  }> = rd?.counts
    ? Object.entries(rd.counts).map(([key, value]) => ({
        id: key,
        label: labelize(key),
        value,
        href: STAT_HREF[key],
        tone:
          /fail/i.test(key) && Number(value) > 0
            ? 'danger'
            : undefined,
      }))
    : [];

  return (
    <DashboardShell>
      <div className="animate-rise mx-auto w-full max-w-6xl space-y-6 sm:space-y-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-teal-600 dark:text-teal-400">
              {roleType || '…'} dashboard
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold leading-tight sm:text-4xl text-slate-900 dark:text-white">
              {greeting()}, {name}
            </h1>
            <p className="mt-1 max-w-xl text-sm text-slate-500 dark:text-slate-400">
              Your queue, clients, and today&apos;s publishes — in one place.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link
              href={composerHref}
              className="inline-flex h-10 items-center rounded-xl bg-teal-600 hover:bg-teal-700 px-4 text-sm font-bold text-white shadow-sm shadow-teal-600/30 transition-colors"
            >
              + New post
            </Link>
            <Link
              href="/board"
              className="inline-flex h-10 items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Open board
            </Link>
          </div>
        </header>

        {error ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300">
            {error}
          </div>
        ) : null}

        <Alerts counts={c} />

        {kpis.length ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kpis.map((s) => (
              <Stat
                key={s.id}
                label={s.label}
                value={s.value}
                href={s.href}
                tone={s.tone}
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-[88px] animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              />
            ))}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
          <div className="min-w-0 space-y-6">
            <RolePanels dash={rd} />

            <Card
              title="Today's schedule"
              action={{ href: '/calendar', label: 'Calendar' }}
            >
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(ops?.today ?? []).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-800 dark:text-slate-100">{p.clientName}</div>
                      <div className="truncate text-sm capitalize text-slate-500 dark:text-slate-400">
                        {p.platforms.join(' · ') || 'No platforms'} ·{' '}
                        {p.status.replace(/_/g, ' ')}
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-xs text-slate-400 dark:text-slate-500 sm:text-sm font-medium">
                      {p.scheduledAt
                        ? new Date(p.scheduledAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </div>
                  </div>
                ))}
                {!ops?.today?.length ? (
                  <p className="py-6 text-center text-sm text-slate-400 dark:text-slate-500">
                    Nothing queued for today.
                  </p>
                ) : null}
              </div>
            </Card>
          </div>

          <div className="min-w-0 space-y-6">
            <Card title="Shortcuts">
              <div className="grid grid-cols-2 gap-2">
                <Shortcut href="/content" label="Content" />
                <Shortcut href="/board" label="Board" />
                <Shortcut href="/publishing" label="Publishing" />
                <Shortcut href="/reports" label="Reports" />
                <Shortcut href="/calendar" label="Calendar" />
                <Shortcut href="/workspaces/new" label="Add client" />
              </div>
            </Card>

            <Card
              title="Attention"
              subtitle="Ops signals that need a look"
            >
              <div className="space-y-2">
                <AttentionRow
                  label="Need client approval"
                  value={c?.needClientApproval}
                  href="/board"
                />
                <AttentionRow
                  label="Failed yesterday"
                  value={c?.failedYesterday}
                  href="/publishing"
                  danger
                />
                <AttentionRow
                  label="Accounts to reconnect"
                  value={c?.accountsNeedReconnect}
                  warn
                />
                <AttentionRow
                  label="Unread notifications"
                  value={c?.unreadNotifications}
                  href="/notifications"
                />
              </div>
            </Card>

            <Card title="Clients">
              <div className="space-y-1">
                {(ops?.workspaces ?? []).map((w) => (
                  <Link
                    key={w.id}
                    href={`/workspaces/${w.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span className="truncate font-semibold text-slate-800 dark:text-slate-200">{w.clientName}</span>
                    <span className="shrink-0 text-xs font-bold text-teal-600 dark:text-teal-400">Open →</span>
                  </Link>
                ))}
                {!ops?.workspaces?.length ? (
                  <p className="py-4 text-center text-sm text-slate-400 dark:text-slate-500">
                    No clients yet.
                  </p>
                ) : null}
              </div>
            </Card>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}

function Alerts({ counts }: { counts: ActionCenter['counts'] | undefined }) {
  if (!counts) return null;
  const items = [
    counts.failedYesterday > 0
      ? `${counts.failedYesterday} publish failed yesterday`
      : null,
    counts.accountsNeedReconnect > 0
      ? `${counts.accountsNeedReconnect} account${counts.accountsNeedReconnect === 1 ? '' : 's'} need reconnect`
      : null,
  ].filter(Boolean);
  if (!items.length) return null;
  return (
    <div className="rounded-2xl border border-amber-500/25 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-900 dark:text-amber-200 font-medium">
      {items.join(' · ')}
    </div>
  );
}

function RolePanels({ dash }: { dash: RoleDashboard['dashboard'] | undefined }) {
  if (!dash) return null;

  if (dash.type === 'admin' && dash.teamByRole?.length) {
    return (
      <Card title="Team by role">
        <div className="flex flex-wrap gap-2">
          {dash.teamByRole.map((t) => (
            <div
              key={t.role}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 text-xs font-semibold"
            >
              <span className="capitalize text-slate-800 dark:text-slate-200">
                {t.role.replace(/_/g, ' ')}
              </span>
              <span className="ml-2 text-teal-600 dark:text-teal-400 font-bold">{t.count}</span>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  if (dash.type === 'account_manager' && dash.recentDecisions?.length) {
    return (
      <Card title="Recent decisions">
        <List
          rows={dash.recentDecisions.map((d) => ({
            id: d.id,
            title: d.contentTitle,
            meta: `${d.decision.replace(/_/g, ' ')} · ${d.node.replace(/_/g, ' ')}`,
            href: `/content/${d.contentItemId}`,
          }))}
        />
      </Card>
    );
  }

  if (dash.type === 'content' && (dash.dueSoon?.length || dash.tasks?.length)) {
    return (
      <div className="space-y-6">
        {dash.dueSoon?.length ? (
          <Card title="Due soon">
            <List
              rows={dash.dueSoon.map((d) => ({
                id: d.id,
                title: d.title,
                meta: `${d.workspace.clientName} · ${d.statusKey.replace(/_/g, ' ')}`,
                href: `/content/${d.id}`,
              }))}
            />
          </Card>
        ) : null}
        {dash.tasks?.length ? (
          <Card title="My tasks">
            <List
              rows={dash.tasks.map((t) => ({
                id: t.id,
                title: t.contentTitle || 'Task',
                meta: `${(t.node ?? '').replace(/_/g, ' ')} · ${t.status.replace(/_/g, ' ')}`,
                href: t.contentItemId ? `/content/${t.contentItemId}` : '/content',
              }))}
            />
          </Card>
        ) : null}
      </div>
    );
  }

  if (dash.type === 'creative' && dash.tasks?.length) {
    return (
      <Card title="Creative tasks">
        <List
          rows={dash.tasks.map((t) => ({
            id: t.id,
            title: t.title || 'Creative',
            meta: `${t.clientName ?? ''} · ${t.status.replace(/_/g, ' ')}`,
            href: t.contentItemId ? `/content/${t.contentItemId}` : '/content',
          }))}
        />
      </Card>
    );
  }

  if (dash.type === 'qa' && dash.recentAiReviews?.length) {
    return (
      <Card title="Recent AI QA">
        <List
          rows={dash.recentAiReviews.map((r) => ({
            id: r.id,
            title: r.summary || `Score ${r.score ?? '—'}`,
            meta: `${r.status.replace(/_/g, ' ')} · score ${r.score ?? '—'}`,
            href: r.contentItemId ? `/content/${r.contentItemId}` : '/content',
          }))}
        />
      </Card>
    );
  }

  if (dash.type === 'publisher' && dash.queue?.length) {
    return (
      <Card title="Publishing queue" action={{ href: '/publishing', label: 'Queue' }}>
        <List
          rows={dash.queue.map((q) => ({
            id: q.id,
            title: q.title,
            meta: `${q.clientName} · ${q.platform} · ${q.status.replace(/_/g, ' ')}`,
            href: '/publishing',
          }))}
        />
      </Card>
    );
  }

  return null;
}

function Card({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="truncate font-display text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          ) : null}
        </div>
        {action ? (
          <Link
            href={action.href}
            className="shrink-0 text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline"
          >
            {action.label} →
          </Link>
        ) : null}
      </div>
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}

function List({
  rows,
}: {
  rows: Array<{ id: string; title: string; meta: string; href: string }>;
}) {
  return (
    <div className="divide-y divide-slate-100 dark:divide-slate-800">
      {rows.map((r) => (
        <Link
          key={r.id}
          href={r.href}
          className="flex min-w-0 flex-col py-3 first:pt-0 last:pb-0 hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
        >
          <span className="truncate font-semibold text-slate-800 dark:text-slate-200">{r.title}</span>
          <span className="truncate text-xs capitalize text-slate-500 dark:text-slate-400">{r.meta}</span>
        </Link>
      ))}
    </div>
  );
}

function Stat({
  label,
  value,
  href,
  tone,
}: {
  label: string;
  value: number | string;
  href?: string;
  tone?: 'warn' | 'danger';
}) {
  const inner = (
    <div
      className={clsx(
        'flex h-full min-h-[88px] flex-col justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm transition-all hover:border-slate-300 dark:hover:border-slate-700',
        tone === 'danger' && 'border-rose-300 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/30',
        tone === 'warn' && 'border-amber-300 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/30',
      )}
    >
      <div className="font-display text-2xl font-bold tabular-nums sm:text-3xl text-slate-900 dark:text-white">
        {value}
      </div>
      <div className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</div>
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full min-w-0">
      {inner}
    </Link>
  ) : (
    inner
  );
}

function Shortcut({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-3 py-2.5 text-center text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-500/50 hover:bg-white dark:hover:bg-slate-800 transition-colors"
    >
      {label}
    </Link>
  );
}

function AttentionRow({
  label,
  value,
  href,
  danger,
  warn,
}: {
  label: string;
  value?: number;
  href?: string;
  danger?: boolean;
  warn?: boolean;
}) {
  const n = value ?? 0;
  const body = (
    <div className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 text-sm">
      <span className="min-w-0 truncate text-slate-600 dark:text-slate-300 font-medium">{label}</span>
      <span
        className={clsx(
          'tabular-nums font-bold text-xs',
          danger && n > 0 && 'text-rose-600 dark:text-rose-400',
          warn && n > 0 && 'text-amber-600 dark:text-amber-400',
          !danger && !warn && 'text-slate-800 dark:text-slate-200',
        )}
      >
        {value ?? '—'}
      </span>
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors">
      {body}
    </Link>
  ) : (
    body
  );
}


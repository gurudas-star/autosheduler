'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';
import clsx from 'clsx';

/** API returns ApprovalDecisionKind: APPROVE | REJECT | REQUEST_CHANGES */
function decisionCount(
  rows: Array<{ decision: string; count: number }>,
  ...kinds: string[]
) {
  const set = new Set(kinds.map((k) => k.toUpperCase()));
  return rows
    .filter((d) => set.has(d.decision.toUpperCase()))
    .reduce((a, b) => a + b.count, 0);
}

function formatLabel(value: string) {
  return value.replace(/_/g, ' ').toLowerCase();
}

type Tab = 'productivity' | 'approvals' | 'publishing' | 'team';
type DateRange = 7 | 30 | 90;

type ProductivityData = {
  days: number;
  createdContent: number;
  completedTasks: number;
  decisions: number;
  byStatus: Array<{ statusKey: string; count: number }>;
};

type ApprovalsData = {
  days: number;
  byDecision: Array<{ decision: string; count: number }>;
  recent: Array<{
    id: string;
    decision: string;
    reason: string | null;
    node: string;
    actor: string;
    contentItemId: string;
    title: string;
    createdAt: string;
  }>;
};

type PublishingData = {
  days: number;
  byStatus: Array<{ status: string; count: number }>;
  byPlatform: Array<{ platform: string; count: number }>;
  recent: Array<{
    id: string;
    status: string;
    platform: string;
    title: string;
    clientName: string;
    publishedUrl: string | null;
    updatedAt: string;
  }>;
};

type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: string;
  tasksCompleted: number;
  contentTouched: number;
  decisions: number;
};

type TeamData = {
  days: number;
  members: TeamMember[];
};

type Me = {
  user: { name: string; email: string; role: string };
  agency: { name: string; slug: string };
};

const ALLOWED_ROLES = ['owner', 'admin', 'account_manager'];

export default function ReportsPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [meLoading, setMeLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>('productivity');
  const [days, setDays] = useState<DateRange>(30);

  const [productivity, setProductivity] = useState<ProductivityData | null>(null);
  const [approvals, setApprovals] = useState<ApprovalsData | null>(null);
  const [publishing, setPublishing] = useState<PublishingData | null>(null);
  const [team, setTeam] = useState<TeamData | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Check auth & role
  useEffect(() => {
    api<Me>('/auth/me')
      .then((m) => {
        setMe(m);
        setMeLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to authenticate');
        setMeLoading(false);
      });
  }, []);

  const isAllowed = me ? ALLOWED_ROLES.includes(me.user.role) : false;

  const loadReportData = useCallback(async (tab: Tab, selectedDays: DateRange) => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'productivity') {
        const res = await api<ProductivityData>(`/reports/productivity?days=${selectedDays}`);
        setProductivity(res);
      } else if (tab === 'approvals') {
        const res = await api<ApprovalsData>(`/reports/approvals?days=${selectedDays}`);
        setApprovals(res);
      } else if (tab === 'publishing') {
        const res = await api<PublishingData>(`/reports/publishing?days=${selectedDays}`);
        setPublishing(res);
      } else if (tab === 'team') {
        const res = await api<TeamData>(`/reports/team?days=${selectedDays}`);
        setTeam(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAllowed) {
      loadReportData(activeTab, days);
    }
  }, [isAllowed, activeTab, days, loadReportData]);

  if (meLoading) {
    return (
      <DashboardShell>
        <div className="flex items-center justify-center py-20">
          <div className="text-ink/60">Loading user permissions...</div>
        </div>
      </DashboardShell>
    );
  }

  if (!isAllowed) {
    return (
      <DashboardShell>
        <div className="animate-rise max-w-2xl">
          <div className="rounded-3xl border border-ember/20 bg-ember/5 p-8 text-center">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-ember/10 text-xl font-bold text-ember">
              403
            </div>
            <h1 className="mt-4 font-display text-2xl font-semibold text-ink">
              Access Denied
            </h1>
            <p className="mt-2 text-sm text-ink/70">
              Reports are restricted to Owner, Admin, and Account Manager (AM) roles.
            </p>
            <p className="mt-1 text-xs text-ink/50">
              Your current role is <span className="font-semibold">{me?.user.role ?? 'unknown'}</span>.
            </p>
          </div>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <div className="animate-rise max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
              Reports & Analytics
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Track team productivity, content approvals, publishing status, and staff performance.
            </p>
          </div>

          {/* Date range picker */}
          <div className="flex items-center gap-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-sm">
            {([7, 30, 90] as DateRange[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={clsx(
                  'rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  days === d
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                )}
              >
                Last {d} days
              </button>
            ))}
          </div>
        </div>

        {/* Tab Bar */}
        <div className="flex border-b border-slate-200 dark:border-slate-800">
          <nav className="-mb-px flex space-x-6">
            {(
              [
                { id: 'productivity', label: 'Productivity' },
                { id: 'approvals', label: 'Approvals' },
                { id: 'publishing', label: 'Publishing' },
                { id: 'team', label: 'Team' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={clsx(
                  'border-b-2 pb-3 text-xs font-bold uppercase tracking-wider transition-colors',
                  activeTab === t.id
                    ? 'border-teal-600 dark:border-teal-400 text-teal-600 dark:text-teal-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-800 dark:hover:text-slate-200'
                )}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Error message */}
        {error && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm font-medium text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Loading overlay indicator */}
        {loading && (
          <div className="py-8 text-center text-sm font-medium text-slate-400 dark:text-slate-500 animate-pulse">
            Loading {activeTab} data for last {days} days...
          </div>
        )}

        {/* Tab 1: Productivity */}
        {!loading && activeTab === 'productivity' && productivity && (
          <div className="space-y-6">
            {/* Summary numbers */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <StatCard
                title="Created Content"
                value={productivity.createdContent}
                subtitle={`In the last ${days} days`}
                color="tide"
              />
              <StatCard
                title="Completed Tasks"
                value={productivity.completedTasks}
                subtitle={`In the last ${days} days`}
                color="sand"
              />
              <StatCard
                title="Approval Decisions"
                value={productivity.decisions}
                subtitle={`In the last ${days} days`}
                color="ember"
              />
            </div>

            {/* Table: Content by Status */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Content Status Breakdown
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Distribution of content across all workflow statuses
              </p>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Count</th>
                      <th className="py-2.5 px-3">Distribution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {productivity.byStatus.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                          No status data recorded for this period.
                        </td>
                      </tr>
                    ) : (
                      productivity.byStatus.map((s) => {
                        const total = productivity.byStatus.reduce((acc, curr) => acc + curr.count, 0);
                        const pct = total > 0 ? Math.round((s.count / total) * 100) : 0;
                        return (
                          <tr key={s.statusKey} className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
                            <td className="py-3 px-3 font-semibold capitalize text-slate-800 dark:text-slate-200">
                              {formatLabel(s.statusKey)}
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-900 dark:text-white">{s.count}</td>
                            <td className="py-3 px-3 w-1/2">
                              <div className="flex items-center gap-3">
                                <div className="h-2 w-full max-w-xs rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                  <div
                                    className="h-full bg-teal-600 dark:bg-teal-400 rounded-full"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 w-8">{pct}%</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Approvals */}
        {!loading && activeTab === 'approvals' && approvals && (
          <div className="space-y-6">
            {/* Summary numbers */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <StatCard
                title="Total Decisions"
                value={approvals.byDecision.reduce((a, b) => a + b.count, 0)}
                subtitle={`Decisions in last ${days} days`}
                color="tide"
              />
              <StatCard
                title="Approved"
                value={decisionCount(approvals.byDecision, 'APPROVE')}
                subtitle="Passed step"
                color="tide"
              />
              <StatCard
                title="Rejected / Changes"
                value={decisionCount(
                  approvals.byDecision,
                  'REJECT',
                  'REQUEST_CHANGES',
                )}
                subtitle="Sent back for revision"
                color="ember"
              />
            </div>

            {/* Decisions summary cards */}
            <div className="flex flex-wrap gap-3">
              {approvals.byDecision.map((d) => (
                <div
                  key={d.decision}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-xs"
                >
                  <span className="text-slate-500 dark:text-slate-400 capitalize">
                    {formatLabel(d.decision)}:
                  </span>{' '}
                  <span className="font-bold text-slate-900 dark:text-white ml-1">{d.count}</span>
                </div>
              ))}
            </div>

            {/* Recent Decisions Table */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Recent Approval Activity
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Latest decisions made by internal team & client reviewers
              </p>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      <th className="py-2.5 px-3">Content Item</th>
                      <th className="py-2.5 px-3">Step / Node</th>
                      <th className="py-2.5 px-3">Decision</th>
                      <th className="py-2.5 px-3">Reviewer</th>
                      <th className="py-2.5 px-3">Reason</th>
                      <th className="py-2.5 px-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {approvals.recent.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                          No recent approval decisions in this timeframe.
                        </td>
                      </tr>
                    ) : (
                      approvals.recent.map((r) => {
                        const approved = r.decision.toUpperCase() === 'APPROVE';
                        return (
                        <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
                          <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                            <Link
                              href={`/content/${r.contentItemId}`}
                              className="text-teal-600 dark:text-teal-400 hover:underline"
                            >
                              {r.title}
                            </Link>
                          </td>
                          <td className="py-3 px-3 text-slate-600 dark:text-slate-300 text-xs font-medium">{r.node}</td>
                          <td className="py-3 px-3">
                            <span
                              className={clsx(
                                'inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase',
                                approved
                                  ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300'
                              )}
                            >
                              {formatLabel(r.decision)}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-slate-700 dark:text-slate-300 text-xs font-medium">{r.actor}</td>
                          <td className="py-3 px-3 text-xs text-slate-500 dark:text-slate-400">
                            {r.reason ?? '—'}
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-400 dark:text-slate-500">
                            {new Date(r.createdAt).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                        </tr>
                      );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Publishing */}
        {!loading && activeTab === 'publishing' && publishing && (
          <div className="space-y-6">
            {/* Summary numbers */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <StatCard
                title="Queue Items"
                value={publishing.byStatus.reduce((a, b) => a + b.count, 0)}
                subtitle={`Total queue items in ${days} days`}
                color="tide"
              />
              <StatCard
                title="Published"
                value={
                  publishing.byStatus.find(
                    (s) => s.status.toLowerCase() === 'published',
                  )?.count ?? 0
                }
                subtitle="Successfully published"
                color="sand"
              />
              <StatCard
                title="Failed"
                value={
                  publishing.byStatus.find(
                    (s) => s.status.toLowerCase() === 'failed',
                  )?.count ?? 0
                }
                subtitle="Need retry"
                color="ember"
              />
            </div>

            {/* Breakdowns Grid */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {/* By Platform */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  By Platform
                </h3>
                <div className="mt-3 space-y-2">
                  {publishing.byPlatform.length === 0 ? (
                    <p className="text-xs text-slate-400 dark:text-slate-500 py-2">No platform activity.</p>
                  ) : (
                    publishing.byPlatform.map((p) => (
                      <div key={p.platform} className="flex items-center justify-between text-xs">
                        <span className="capitalize font-semibold text-slate-700 dark:text-slate-300">{p.platform}</span>
                        <span className="font-bold text-slate-900 dark:text-white">{p.count}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* By Status */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  By Status
                </h3>
                <div className="mt-3 space-y-2">
                  {publishing.byStatus.length === 0 ? (
                    <p className="text-xs text-slate-400 dark:text-slate-500 py-2">No status activity.</p>
                  ) : (
                    publishing.byStatus.map((s) => (
                      <div key={s.status} className="flex items-center justify-between text-xs">
                        <span className="capitalize font-semibold text-slate-700 dark:text-slate-300">
                          {s.status.toLowerCase().replace('_', ' ')}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">{s.count}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Recent Publishing Table */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Recent Queue Items
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Latest status updates for scheduled and published items
              </p>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      <th className="py-2.5 px-3">Title</th>
                      <th className="py-2.5 px-3">Client</th>
                      <th className="py-2.5 px-3">Platform</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Published Link</th>
                      <th className="py-2.5 px-3">Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {publishing.recent.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                          No recent publishing queue items.
                        </td>
                      </tr>
                    ) : (
                      publishing.recent.map((r) => {
                        const st = r.status.toLowerCase();
                        return (
                        <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
                          <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">{r.title}</td>
                          <td className="py-3 px-3 text-slate-600 dark:text-slate-300 text-xs font-medium">{r.clientName}</td>
                          <td className="py-3 px-3 capitalize font-bold text-teal-600 dark:text-teal-400 text-xs">{r.platform}</td>
                          <td className="py-3 px-3">
                            <span
                              className={clsx(
                                'inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase',
                                st === 'published'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300'
                                  : st === 'failed'
                                  ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300'
                                  : 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300'
                              )}
                            >
                              {formatLabel(r.status)}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-xs">
                            {r.publishedUrl ? (
                              <a
                                href={r.publishedUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-teal-600 dark:text-teal-400 underline hover:underline"
                              >
                                View Link
                              </a>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-400 dark:text-slate-500">
                            {new Date(r.updatedAt).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                        </tr>
                      );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Team */}
        {!loading && activeTab === 'team' && team && (
          <div className="space-y-6">
            {/* Summary numbers */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <StatCard
                title="Team Members"
                value={team.members.length}
                subtitle="Active members in agency"
                color="tide"
              />
              <StatCard
                title="Tasks Completed"
                value={team.members.reduce((acc, m) => acc + m.tasksCompleted, 0)}
                subtitle={`Across all team members (${days} days)`}
                color="sand"
              />
              <StatCard
                title="Total Decisions"
                value={team.members.reduce((acc, m) => acc + m.decisions, 0)}
                subtitle={`Across all reviewers (${days} days)`}
                color="ember"
              />
            </div>

            {/* Team Productivity Table */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Team Productivity Breakdown
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Individual contributions for the past {days} days
                  </p>
                </div>
                <div className="rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/60 dark:border-teal-800/60 px-3 py-1 text-xs font-bold text-teal-700 dark:text-teal-300">
                  {team.members.length} Members
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      <th className="py-2.5 px-3">Member Name</th>
                      <th className="py-2.5 px-3">Email</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3 text-right">Tasks Completed</th>
                      <th className="py-2.5 px-3 text-right">Content Touched</th>
                      <th className="py-2.5 px-3 text-right">Decisions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {team.members.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                          No team members found.
                        </td>
                      </tr>
                    ) : (
                      team.members.map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
                          <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">{m.name}</td>
                          <td className="py-3 px-3 text-slate-500 dark:text-slate-400 text-xs font-medium">{m.email}</td>
                          <td className="py-3 px-3">
                            <span className="inline-block rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:text-slate-300">
                              {formatLabel(m.role)}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-slate-900 dark:text-white">
                            {m.tasksCompleted}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-slate-900 dark:text-white">
                            {m.contentTouched}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-slate-900 dark:text-white">
                            {m.decisions}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}

function StatCard({
  title,
  value,
  subtitle,
  color = 'tide',
}: {
  title: string;
  value: number;
  subtitle: string;
  color?: 'tide' | 'sand' | 'ember';
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          {title}
        </span>
        <span
          className={clsx(
            'inline-block h-2 w-2 rounded-full',
            color === 'tide'
              ? 'bg-teal-600 dark:bg-teal-400'
              : color === 'sand'
              ? 'bg-amber-400'
              : 'bg-rose-500'
          )}
        />
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          {value}
        </span>
      </div>
      <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">{subtitle}</p>
    </div>
  );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import clsx from 'clsx';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';
import {
  ActionDef,
  formatStatusKey,
  getAvailableActions,
} from '@/lib/content-workflow';

type Me = { user: { id: string; name: string; role: string } };

type ContentDetail = {
  id: string;
  title: string;
  statusKey: string;
  platform: string | null;
  workflowInstance: {
    id: string;
    status: string;
    currentNode: {
      key: string;
      name: string;
      type: string;
      assignedRole: string | null;
    };
    tasks: Array<{
      id: string;
      status: string;
      title: string;
      dueAt: string | null;
      node: { key: string; name: string };
    }>;
  } | null;
  workspace: { id: string; clientName: string };
  currentVersion: {
    id: string;
    versionNumber: number;
    caption: string;
    hashtags: string;
    cta: string;
    changeNote: string | null;
  } | null;
  versions: Array<{ id: string; versionNumber: number; changeNote: string | null }>;
  creativeTasks: Array<{
    id: string;
    status: string;
    currentVersion: {
      id: string;
      versionNumber: number;
      fileName: string | null;
      storageUrl: string | null;
      comment: string | null;
    } | null;
    versions: Array<{
      id: string;
      versionNumber: number;
      fileName: string | null;
      storageUrl: string | null;
    }>;
  }>;
};

type Timeline = {
  currentNodeKey: string;
  status: string;
  steps: Array<{ key: string; name: string; state: 'done' | 'current' | 'pending' }>;
  reworkGates: {
    minContentVersion: number | null;
    minCreativeVersion: number | null;
  };
  decisions: Array<{
    id: string;
    decision: string;
    comment: string | null;
    createdAt: string;
    node: { key: string; name: string };
    actorUser: { name: string } | null;
    rejection: { reason: string } | null;
  }>;
};

type CommentRow = {
  id: string;
  body: string;
  visibility: 'internal' | 'client';
  createdAt: string;
  author: { name: string; email: string } | null;
};

type ReviewHistory = {
  decisions: Timeline['decisions'];
  contentVersions: Array<{ versionNumber: number; changeNote: string | null }>;
  creativeVersions: Array<{ versionNumber: number; fileName: string | null }>;
};

type AiQa = {
  id: string;
  score: number | null;
  summary: string;
  passed: boolean;
  provider: string;
  createdAt: string;
  issues: Array<{ code: string; severity: string; message: string }>;
};

type PendingAction = ActionDef & { comment?: string; reason?: string };

function btnClass(tone: ActionDef['tone'], disabled?: boolean) {
  return clsx(
    'rounded-xl px-4 py-2 text-xs font-bold transition-colors disabled:opacity-50',
    tone === 'primary' && 'bg-teal-600 hover:bg-teal-700 text-white shadow-xs',
    tone === 'secondary' && 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800',
    tone === 'danger' && 'border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100',
    disabled && 'cursor-not-allowed',
  );
}

export default function ContentDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [me, setMe] = useState<Me | null>(null);
  const [item, setItem] = useState<ContentDetail | null>(null);
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [history, setHistory] = useState<ReviewHistory | null>(null);
  const [qaRows, setQaRows] = useState<AiQa[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [newComment, setNewComment] = useState('');
  const [commentVis, setCommentVis] = useState<'internal' | 'client'>('internal');
  const [creativeFile, setCreativeFile] = useState('');
  const [creativeUrl, setCreativeUrl] = useState('');
  const [copyNote, setCopyNote] = useState('');

  const reload = useCallback(async () => {
    const [detail, tl, cmts, hist, qa] = await Promise.all([
      api<ContentDetail>(`/content/${id}`),
      api<Timeline>(`/content/${id}/timeline`),
      api<CommentRow[]>(
        `/comments?entityType=content_item&entityId=${id}`,
      ),
      api<ReviewHistory>(`/reviews/history/${id}`),
      api<AiQa[]>(`/ai/qa?contentItemId=${id}`).catch(() => []),
    ]);
    setItem(detail);
    setTimeline(tl);
    setComments(cmts);
    setHistory(hist);
    setQaRows(qa);
  }, [id]);

  useEffect(() => {
    Promise.all([api<Me>('/auth/me'), reload()])
      .then(([m]) => setMe(m))
      .catch((e: Error) => setError(e.message));
  }, [reload]);

  const role = me?.user.role ?? '';
  const node = item?.workflowInstance?.currentNode;
  const actions = getAvailableActions(role, node?.key, node?.assignedRole);
  const creativeTask = item?.creativeTasks[0] ?? null;

  async function runAction(def: PendingAction) {
    setBusy(true);
    setError(null);
    try {
      if (def.viaContentSubmit) {
        await api(`/content/${id}/submit`, {
          method: 'POST',
          body: JSON.stringify({ comment: def.comment || undefined }),
        });
      } else if (def.viaCreativeSubmit) {
        if (!creativeTask) throw new Error('No creative task — create a version first');
        await api(`/creative/${creativeTask.id}/submit`, {
          method: 'POST',
          body: JSON.stringify({ comment: def.comment || undefined }),
        });
      } else {
        await api(`/content/${id}/transition`, {
          method: 'POST',
          body: JSON.stringify({
            action: def.action,
            comment: def.comment || undefined,
            reason: def.reason || undefined,
            visibility: 'internal',
          }),
        });
      }
      setPending(null);
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function onActionClick(def: ActionDef) {
    if (def.needsReason) {
      setPending({ ...def, comment: '', reason: '' });
      return;
    }
    void runAction(def);
  }

  async function postComment() {
    if (!newComment.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api('/comments', {
        method: 'POST',
        body: JSON.stringify({
          entityType: 'content_item',
          entityId: id,
          body: newComment.trim(),
          visibility: commentVis,
        }),
      });
      setNewComment('');
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function addCreativeVersion() {
    if (!creativeTask && item) {
      const task = await api<{ id: string }>(`/creative/by-content/${id}`, {
        method: 'POST',
      });
      await api(`/creative/${task.id}/versions`, {
        method: 'POST',
        body: JSON.stringify({
          fileName: creativeFile || 'creative.png',
          storageUrl: creativeUrl || 'https://example.com/placeholder.png',
          comment: 'Uploaded from content detail',
        }),
      });
    } else if (creativeTask) {
      await api(`/creative/${creativeTask.id}/versions`, {
        method: 'POST',
        body: JSON.stringify({
          fileName: creativeFile || 'creative.png',
          storageUrl: creativeUrl || 'https://example.com/placeholder.png',
          comment: 'Uploaded from content detail',
        }),
      });
    }
    setCreativeFile('');
    setCreativeUrl('');
    await reload();
  }

  async function addContentVersion() {
    if (!item?.currentVersion) return;
    setBusy(true);
    try {
      await api(`/content/${id}/versions`, {
        method: 'POST',
        body: JSON.stringify({
          caption: item.currentVersion.caption,
          hashtags: item.currentVersion.hashtags,
          cta: item.currentVersion.cta,
          changeNote: copyNote || 'Rework revision',
        }),
      });
      setCopyNote('');
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function runQa() {
    setBusy(true);
    setError(null);
    try {
      await api('/ai/qa/run', {
        method: 'POST',
        body: JSON.stringify({ contentItemId: id }),
      });
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const needsContentVersion =
    timeline?.reworkGates.minContentVersion != null &&
    item?.currentVersion &&
    item.currentVersion.versionNumber <= timeline.reworkGates.minContentVersion;

  const needsCreativeVersion =
    timeline?.reworkGates.minCreativeVersion != null &&
    creativeTask?.currentVersion &&
    creativeTask.currentVersion.versionNumber <=
      timeline.reworkGates.minCreativeVersion;

  return (
    <DashboardShell>
      <div className="animate-rise max-w-4xl space-y-6">
        <div>
          <Link href="/content" className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline">
            ← Content Pipeline
          </Link>
        </div>

        {error ? (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs font-semibold text-rose-600 dark:text-rose-400">
            {error}
          </div>
        ) : null}

        {!item ? (
          <div className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
        ) : (
          <>
            <div>
              <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">{item.title}</h1>
              <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                {item.workspace.clientName} ·{' '}
                <span className="font-bold text-teal-600 dark:text-teal-400">
                  {formatStatusKey(item.statusKey)}
                </span>
                {item.platform ? ` · ${item.platform}` : ''}
                {node ? ` · ${node.name}` : ''}
              </p>
              {item.statusKey === 'CLIENT_APPROVAL' ? (
                <div className="mt-3 rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50 dark:bg-teal-950/40 p-3.5 text-xs font-bold text-teal-700 dark:text-teal-300">
                  Waiting for client approval — client can approve or request rework in their portal.
                </div>
              ) : null}
            </div>

            {timeline?.steps.length ? (
              <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Pipeline Stage</h2>
                <ol className="flex flex-wrap gap-2">
                  {timeline.steps.map((s) => (
                    <li
                      key={s.key}
                      className={clsx(
                        'rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all',
                        s.state === 'done' && 'bg-teal-100 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800',
                        s.state === 'current' &&
                          'bg-teal-600 text-white shadow-xs ring-2 ring-teal-500/30',
                        s.state === 'pending' && 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800',
                      )}
                    >
                      {s.state === 'done' ? '✓ ' : s.state === 'current' ? '● ' : '○ '}
                      {s.name}
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}

            {actions.length ? (
              <section className="flex flex-wrap gap-2 pt-2">
                {actions.map((a) => (
                  <button
                    key={a.action}
                    type="button"
                    disabled={busy}
                    className={btnClass(a.tone, busy)}
                    onClick={() => onActionClick(a)}
                  >
                    {a.label}
                  </button>
                ))}
              </section>
            ) : null}

            {needsContentVersion ? (
              <section className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 p-5 space-y-3">
                <p className="text-xs font-bold text-amber-900 dark:text-amber-300">
                  Rework Requested: Save a new copy version before submitting again.
                </p>
                <input
                  value={copyNote}
                  onChange={(e) => setCopyNote(e.target.value)}
                  placeholder="Change note (e.g. Updated hook based on feedback)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 outline-none"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void addContentVersion()}
                  className="rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors"
                >
                  Save New Copy Version
                </button>
              </section>
            ) : null}

            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Caption & Copy</h2>
                <span className="text-xs font-bold text-teal-600 dark:text-teal-400">
                  Version {item.currentVersion?.versionNumber ?? '—'}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-xs font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
                {item.currentVersion?.caption || '—'}
              </p>
              {item.currentVersion?.hashtags ? (
                <p className="text-xs font-bold text-teal-600 dark:text-teal-400">{item.currentVersion.hashtags}</p>
              ) : null}
              {item.currentVersion?.cta ? (
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">CTA: {item.currentVersion.cta}</p>
              ) : null}
            </section>

            {(node?.key === 'CREATIVE' ||
              node?.key === 'CREATIVE_REVIEW' ||
              creativeTask) && (
              <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">Creative Media Asset</h2>
                {creativeTask?.currentVersion ? (
                  <div className="text-xs space-y-1">
                    <div className="font-bold text-slate-900 dark:text-white">
                      Version {creativeTask.currentVersion.versionNumber} ·{' '}
                      {creativeTask.currentVersion.fileName ?? 'asset.mp4'}
                    </div>
                    {creativeTask.currentVersion.storageUrl ? (
                      <a
                        href={creativeTask.currentVersion.storageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline pt-1"
                      >
                        Open Preview Link →
                      </a>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-xs font-medium text-slate-400 dark:text-slate-500">No creative asset uploaded yet.</p>
                )}
                {needsCreativeVersion ? (
                  <p className="text-xs font-bold text-amber-700 dark:text-amber-400">
                    Upload a new creative version before resubmitting.
                  </p>
                ) : null}
                {(role === 'creative' ||
                  role === 'owner' ||
                  role === 'admin') &&
                (node?.key === 'CREATIVE' || needsCreativeVersion) ? (
                  <div className="grid gap-3 sm:grid-cols-2 pt-2">
                    <input
                      value={creativeFile}
                      onChange={(e) => setCreativeFile(e.target.value)}
                      placeholder="File name (e.g. promo_reel_v2.mp4)"
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                    />
                    <input
                      value={creativeUrl}
                      onChange={(e) => setCreativeUrl(e.target.value)}
                      placeholder="Storage URL"
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void addCreativeVersion()}
                      className="sm:col-span-2 rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
                    >
                      Upload Creative Version
                    </button>
                  </div>
                ) : null}
              </section>
            )}

            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">Internal Comments</h2>
              <div className="space-y-3">
                {comments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200/60 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      <span className="text-teal-600 dark:text-teal-400">
                        {c.author?.name ?? 'Staff'}
                      </span>
                      <span className="capitalize">{c.visibility}</span>
                      <span>{new Date(c.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-slate-800 dark:text-slate-200 font-medium">{c.body}</p>
                  </div>
                ))}
                {!comments.length ? (
                  <p className="text-xs font-medium text-slate-400 dark:text-slate-500">No comments posted yet.</p>
                ) : null}
              </div>
              <div className="space-y-3 pt-2">
                <textarea
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  rows={3}
                  placeholder="Add a comment... use @email to mention team members"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-3 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <select
                    value={commentVis}
                    onChange={(e) =>
                      setCommentVis(e.target.value as 'internal' | 'client')
                    }
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-teal-500 cursor-pointer"
                  >
                    <option value="internal" className="dark:bg-slate-900">Internal Only</option>
                    <option value="client" className="dark:bg-slate-900">Visible to Client</option>
                  </select>
                  <button
                    type="button"
                    disabled={busy || !newComment.trim()}
                    onClick={() => void postComment()}
                    className="rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
                  >
                    Post Comment
                  </button>
                </div>
              </div>
            </section>

            {history?.decisions.length ? (
              <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">Review History & Decisions</h2>
                <ul className="space-y-2 text-xs">
                  {history.decisions.map((d) => (
                    <li
                      key={d.id}
                      className="rounded-xl border border-slate-200/60 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-1"
                    >
                      <div className="font-bold text-slate-900 dark:text-white">
                        <span>{d.decision}</span>
                        <span className="text-slate-500 dark:text-slate-400 font-normal"> · {d.node.name}</span>
                        <span className="text-teal-600 dark:text-teal-400 font-bold">
                          {' '}
                          · {d.actorUser?.name ?? 'System'}
                        </span>
                      </div>
                      {d.rejection?.reason ? (
                        <p className="text-rose-600 dark:text-rose-400 font-semibold">Reason: {d.rejection.reason}</p>
                      ) : null}
                      {d.comment ? (
                        <p className="text-slate-600 dark:text-slate-300 font-medium">{d.comment}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">AI Quality Audit</h2>
                <button
                  type="button"
                  onClick={() => void runQa()}
                  disabled={busy}
                  className="rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors"
                >
                  {busy ? 'Auditing…' : 'Run AI QA Audit'}
                </button>
              </div>
              <div className="space-y-3">
                {qaRows.map((qa) => (
                  <div
                    key={qa.id}
                    className="rounded-xl border border-slate-200/60 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs font-medium space-y-1"
                  >
                    <div className="font-bold text-slate-900 dark:text-white">
                      {qa.provider} · Score: <span className="text-teal-600 dark:text-teal-400">{qa.score ?? '—'}</span>{' '}
                      {qa.passed ? '· Passed' : ''}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{qa.summary}</p>
                  </div>
                ))}
                {!qaRows.length ? (
                  <p className="text-xs font-medium text-slate-400 dark:text-slate-500">No AI QA audits executed yet.</p>
                ) : null}
              </div>
            </section>
          </>
        )}

        {pending ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 animate-fade-in">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">{pending.label}</h3>
              {pending.needsReason ? (
                <textarea
                  value={pending.reason ?? ''}
                  onChange={(e) =>
                    setPending({ ...pending, reason: e.target.value })
                  }
                  rows={3}
                  placeholder="Reason for decision (required)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-3 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                />
              ) : null}
              <textarea
                value={pending.comment ?? ''}
                onChange={(e) =>
                  setPending({ ...pending, comment: e.target.value })
                }
                rows={2}
                placeholder="Optional comment"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-3 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  onClick={() => setPending(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    busy || (pending.needsReason && !pending.reason?.trim())
                  }
                  className={btnClass(pending.tone, busy)}
                  onClick={() => void runAction(pending)}
                >
                  Confirm
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </DashboardShell>
  );
}

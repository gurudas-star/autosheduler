'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import clsx from 'clsx';
import { ClientShell } from '@/components/ClientShell';
import { clientApi, setClientToken } from '@/lib/client-api';

type ContentDetail = {
  id: string;
  title: string;
  platform: string | null;
  statusKey: string;
  awaitingClientDecision: boolean;
  caption: string;
  hashtags: string;
  cta: string;
  description: string;
  campaign: { name: string } | null;
  creative: {
    current: {
      fileName: string | null;
      mimeType: string | null;
      storageUrl: string | null;
      versionNumber: number;
    } | null;
  } | null;
  workflow: {
    currentNode: { key: string; name: string };
    clientVisibleSteps: Array<{ key: string; name: string }>;
  } | null;
  comments: Array<{
    id: string;
    body: string;
    createdAt: string;
    author: { name: string } | null;
  }>;
};

type History = {
  decisions: Array<{
    id: string;
    decision: string;
    reason: string | null;
    comment: string | null;
    createdAt: string;
    node: { name: string };
  }>;
  comments: Array<{ id: string; body: string; createdAt: string }>;
};

type PendingDecision = 'APPROVE' | 'REQUEST_CHANGES';

export default function ClientContentDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();

  const [item, setItem] = useState<ContentDetail | null>(null);
  const [history, setHistory] = useState<History | null>(null);
  const [agencyName, setAgencyName] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingDecision | null>(null);
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState('');
  const [newComment, setNewComment] = useState('');

  const reload = useCallback(async () => {
    const [detail, hist, dash] = await Promise.all([
      clientApi<ContentDetail>(`/client/content/${id}`),
      clientApi<History>(`/client/content/${id}/history`),
      clientApi<{ workspace: { agency?: { name: string } } }>(
        '/client/dashboard',
      ).catch(() => null),
    ]);
    setItem(detail);
    setHistory(hist);
    setAgencyName(dash?.workspace.agency?.name);
  }, [id]);

  useEffect(() => {
    reload().catch(() => {
      setClientToken(null);
      router.replace('/client/login');
    });
  }, [reload, router]);

  async function submitDecision(decision: PendingDecision) {
    setBusy(true);
    setError(null);
    try {
      await clientApi(`/client/content/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          reason: decision === 'REQUEST_CHANGES' ? reason.trim() : undefined,
          comment: comment.trim() || undefined,
        }),
      });
      setPending(null);
      setReason('');
      setComment('');
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function postComment() {
    if (!newComment.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await clientApi('/client/comments', {
        method: 'POST',
        body: JSON.stringify({
          entityType: 'content_item',
          entityId: id,
          body: newComment.trim(),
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

  const creative = item?.creative?.current;

  return (
    <ClientShell agencyName={agencyName}>
      <div className="animate-rise">
        <Link href="/client/content" className="text-sm text-tide">
          ← Pending review
        </Link>

        {error ? (
          <p className="mt-4 rounded-2xl border border-ember/20 bg-ember/5 px-4 py-3 text-sm text-ember">
            {error}
          </p>
        ) : null}

        {!item ? (
          <div className="mt-8 h-48 animate-pulse rounded-3xl bg-white/50" />
        ) : (
          <>
            <header className="mt-4">
              <h1 className="font-display text-3xl font-semibold">{item.title}</h1>
              <p className="mt-2 text-sm capitalize text-ink/55">
                {item.platform ?? 'content'}
                {item.campaign ? ` · ${item.campaign.name}` : ''}
                {' · '}
                {item.statusKey.replace(/_/g, ' ')}
              </p>
              {item.awaitingClientDecision ? (
                <p className="mt-3 rounded-2xl border border-tide/25 bg-tide/5 px-4 py-2 text-sm text-tide">
                  Your approval is needed before this can move to final QA.
                </p>
              ) : (
                <p className="mt-3 text-sm text-ink/45">
                  {item.workflow?.currentNode.name ?? 'In progress'} — read-only
                  view.
                </p>
              )}
            </header>

            {item.workflow?.clientVisibleSteps?.length ? (
              <ol className="mt-6 flex flex-wrap gap-2">
                {item.workflow.clientVisibleSteps.map((s) => (
                  <li
                    key={s.key}
                    className={clsx(
                      'rounded-full px-3 py-1 text-xs font-medium',
                      s.key === item.workflow?.currentNode.key
                        ? 'bg-tide text-white'
                        : 'bg-ink/5 text-ink/45',
                    )}
                  >
                    {s.name}
                  </li>
                ))}
              </ol>
            ) : null}

            {creative?.storageUrl ? (
              <section className="mt-6 overflow-hidden rounded-3xl border border-ink/10 bg-white/80">
                {creative.mimeType?.startsWith('image/') ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={creative.storageUrl}
                    alt={creative.fileName ?? 'Creative'}
                    className="max-h-96 w-full object-contain bg-ink/5"
                  />
                ) : creative.mimeType?.startsWith('video/') ? (
                  <video
                    controls
                    className="max-h-96 w-full bg-ink/5"
                    src={creative.storageUrl}
                  />
                ) : (
                  <a
                    href={creative.storageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block p-6 text-sm text-tide underline"
                  >
                    Open creative: {creative.fileName ?? 'asset'} (v
                    {creative.versionNumber})
                  </a>
                )}
              </section>
            ) : null}

            <section className="mt-6 rounded-3xl border border-ink/10 bg-white/80 p-5">
              <h2 className="font-display text-lg font-semibold">Caption</h2>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">
                {item.caption || '—'}
              </p>
              {item.hashtags ? (
                <p className="mt-3 text-sm text-tide">{item.hashtags}</p>
              ) : null}
              {item.cta ? (
                <p className="mt-3 text-sm text-ink/60">
                  <span className="font-medium">Call to action:</span> {item.cta}
                </p>
              ) : null}
            </section>

            {item.awaitingClientDecision ? (
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void submitDecision('APPROVE')}
                  className="rounded-full bg-tide px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Approve
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setPending('REQUEST_CHANGES');
                    setReason('');
                    setComment('');
                  }}
                  className="rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
                >
                  Request changes
                </button>
              </div>
            ) : null}

            <section className="mt-8 rounded-3xl border border-ink/10 bg-white/80 p-5">
              <h2 className="font-display text-lg font-semibold">Comments</h2>
              <div className="mt-4 space-y-3">
                {item.comments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-ink/8 bg-white px-3 py-2 text-sm"
                  >
                    <div className="text-xs text-ink/45">
                      {c.author?.name ?? 'You'} ·{' '}
                      {new Date(c.createdAt).toLocaleString()}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
                  </div>
                ))}
                {!item.comments.length ? (
                  <p className="text-sm text-ink/45">No comments yet.</p>
                ) : null}
              </div>
              {item.awaitingClientDecision ? (
                <div className="mt-4 space-y-2">
                  <textarea
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    rows={3}
                    placeholder="Add a note for the agency team…"
                    className="w-full rounded-2xl border border-ink/10 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    disabled={busy || !newComment.trim()}
                    onClick={() => void postComment()}
                    className="rounded-full border border-ink/15 px-4 py-2 text-sm font-semibold disabled:opacity-50"
                  >
                    Post comment
                  </button>
                </div>
              ) : null}
            </section>

            {history?.decisions.length ? (
              <section className="mt-6 rounded-3xl border border-ink/10 bg-white/80 p-5">
                <h2 className="font-display text-lg font-semibold">Timeline</h2>
                <ul className="mt-4 space-y-3 text-sm">
                  {history.decisions.map((d) => (
                    <li
                      key={d.id}
                      className="rounded-2xl border border-ink/8 px-3 py-2"
                    >
                      <div className="font-medium">{d.decision}</div>
                      <div className="text-xs text-ink/45">
                        {d.node.name} · {new Date(d.createdAt).toLocaleString()}
                      </div>
                      {d.reason ? (
                        <p className="mt-1 text-ink/60">Reason: {d.reason}</p>
                      ) : null}
                      {d.comment ? (
                        <p className="mt-1 text-ink/60">{d.comment}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        )}

        {pending === 'REQUEST_CHANGES' ? (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-4 sm:items-center">
            <div className="w-full max-w-md rounded-3xl border border-ink/10 bg-white p-5 shadow-xl">
              <h3 className="font-display text-lg font-semibold">
                Request changes
              </h3>
              <p className="mt-1 text-sm text-ink/55">
                Tell the agency what needs to change before you can approve.
              </p>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                placeholder="Reason (required)"
                className="mt-3 w-full rounded-2xl border border-ink/10 px-3 py-2 text-sm"
              />
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={2}
                placeholder="Optional extra detail"
                className="mt-2 w-full rounded-2xl border border-ink/10 px-3 py-2 text-sm"
              />
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  className="rounded-full px-4 py-2 text-sm"
                  onClick={() => setPending(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || !reason.trim()}
                  onClick={() => void submitDecision('REQUEST_CHANGES')}
                  className="rounded-full bg-ember/90 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Send back
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </ClientShell>
  );
}

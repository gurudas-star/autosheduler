'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { clientApi, setClientToken } from '@/lib/client-api';

type Approval = {
  id: string;
  status: string;
  expiresAt: string;
  comments: Array<{ author: string; comment: string; createdAt: string }>;
  post: {
    mediaAsset: { storageUrl: string } | null;
    targets: Array<{ platform: string; caption: string; hashtags: string }>;
    workspace: {
      clientName: string;
      agency: { name: string; brandingJson?: { primaryColor?: string } };
    };
  };
};

export default function ClientApprovalDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<Approval | null>(null);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function load() {
    clientApi<Approval>(`/client/approvals/${params.id}`)
      .then(setData)
      .catch(() => {
        setClientToken(null);
        router.replace('/client/login');
      });
  }

  useEffect(() => {
    load();
  }, [params.id]);

  async function decide(decision: 'approved' | 'rejected') {
    setBusy(true);
    setError('');
    try {
      await clientApi(`/client/approvals/${params.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, comment }),
      });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <main className="grid min-h-screen place-items-center text-ink/50">
        Loading…
      </main>
    );
  }

  const brand =
    data.post.workspace.agency.brandingJson?.primaryColor || '#0F766E';

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 py-10">
      <Link href="/client/approvals" className="text-sm text-tide">
        ← Back to list
      </Link>
      <div
        className="mt-6 mb-4 h-1.5 w-24 rounded-full"
        style={{ background: brand }}
      />
      <p className="text-sm text-ink/50">{data.post.workspace.agency.name}</p>
      <h1 className="font-display text-4xl font-semibold">
        Review for {data.post.workspace.clientName}
      </h1>
      <p className="mt-2 text-sm capitalize text-ink/55">
        Status: {data.status} · expires{' '}
        {new Date(data.expiresAt).toLocaleString()}
      </p>

      {data.post.mediaAsset?.storageUrl && (
        <video
          className="mt-8 w-full rounded-3xl bg-ink/5"
          controls
          src={data.post.mediaAsset.storageUrl}
        />
      )}

      <div className="mt-8 space-y-4">
        {data.post.targets.map((t) => (
          <div key={t.platform} className="rounded-3xl bg-white/80 p-5">
            <div className="text-xs font-semibold uppercase tracking-wide text-ink/40">
              {t.platform}
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm">{t.caption}</p>
            <p className="mt-2 text-xs text-ink/45">{t.hashtags}</p>
          </div>
        ))}
      </div>

      {data.comments.length > 0 && (
        <div className="mt-6 space-y-2">
          <h2 className="text-sm font-medium">Comments</h2>
          {data.comments.map((c, i) => (
            <div key={i} className="rounded-2xl bg-sand px-4 py-3 text-sm">
              <strong>{c.author}</strong>: {c.comment}
            </div>
          ))}
        </div>
      )}

      {data.status === 'pending' ? (
        <form
          className="mt-8 space-y-3"
          onSubmit={(e: FormEvent) => e.preventDefault()}
        >
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Optional comment"
            rows={3}
            className="w-full rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm"
          />
          {error && <p className="text-sm text-ember">{error}</p>}
          <div className="flex gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => decide('approved')}
              className="rounded-full px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              style={{ background: brand }}
            >
              Approve
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => decide('rejected')}
              className="rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              Request changes
            </button>
          </div>
        </form>
      ) : (
        <p className="mt-8 rounded-2xl bg-sand px-4 py-3 text-sm capitalize">
          Decision recorded: {data.status}
        </p>
      )}
    </main>
  );
}

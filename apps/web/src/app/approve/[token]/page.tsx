'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';

type Approval = {
  status: string;
  reviewerEmail: string;
  expiresAt: string;
  comments: Array<{ author: string; comment: string; createdAt: string }>;
  post: {
    mediaAsset: { storageUrl: string; thumbnailUrl: string | null } | null;
    targets: Array<{ platform: string; caption: string; hashtags: string }>;
    workspace: {
      clientName: string;
      agency: {
        name: string;
        brandingJson: { primaryColor?: string; logoUrl?: string | null };
        showPoweredBy: boolean;
      };
    };
  };
};

export default function ApprovePage() {
  const params = useParams<{ token: string }>();
  const [data, setData] = useState<Approval | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [comment, setComment] = useState('');
  const [author, setAuthor] = useState('');

  useEffect(() => {
    api<Approval>(`/approvals/${params.token}`, { auth: false })
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed'));
  }, [params.token]);

  async function decide(decision: 'approved' | 'rejected') {
    try {
      await api(`/approvals/${params.token}/decide`, {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ decision, comment, author }),
      });
      setDone(decision);
      setData((d) => (d ? { ...d, status: decision } : d));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  }

  const brand =
    (data?.post.workspace.agency.brandingJson?.primaryColor as string) ||
    '#0F766E';

  if (error) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-4">
        <p className="rounded-2xl bg-ember/10 p-6 text-ember">{error}</p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="grid min-h-screen place-items-center text-ink/50">
        Loading approval…
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 py-12 text-slate-900 dark:text-white">
      <div
        className="mb-6 h-1.5 w-24 rounded-full shadow-xs"
        style={{ background: brand }}
      />
      <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{data.post.workspace.agency.name}</p>
      <h1 className="font-display text-3xl font-bold sm:text-4xl text-slate-900 dark:text-white mt-1">
        Review Post for {data.post.workspace.clientName}
      </h1>
      <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
        Sent to {data.reviewerEmail} · expires{' '}
        {new Date(data.expiresAt).toLocaleString()}
      </p>

      {data.post.mediaAsset?.storageUrl && (
        <video
          className="mt-8 w-full rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 shadow-md"
          controls
          src={data.post.mediaAsset.storageUrl}
        />
      )}

      <div className="mt-8 space-y-4">
        {data.post.targets.map((t) => (
          <div key={t.platform} className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              {t.platform}
            </div>
            <p className="whitespace-pre-wrap text-xs font-medium text-slate-800 dark:text-slate-200 leading-relaxed">{t.caption}</p>
            <p className="text-xs font-bold text-teal-600 dark:text-teal-400">{t.hashtags}</p>
          </div>
        ))}
      </div>

      {data.status === 'pending' && !done ? (
        <form
          className="mt-8 space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
          onSubmit={(e: FormEvent) => e.preventDefault()}
        >
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">Your Decision</h3>
          <input
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Your name"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
          />
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Optional comment or rework instructions"
            rows={3}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-3 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
          />
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => decide('approved')}
              className="rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-90"
              style={{ background: brand }}
            >
              Approve Post
            </button>
            <button
              type="button"
              onClick={() => decide('rejected')}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Request Changes
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-8 rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50 dark:bg-teal-950/40 p-4 text-xs font-bold text-teal-700 dark:text-teal-300 capitalize">
          Status: {done || data.status}
        </div>
      )}

      {data.post.workspace.agency.showPoweredBy && (
        <p className="mt-12 text-center text-xs font-semibold text-slate-400 dark:text-slate-600">
          Powered by AgencyFlow
        </p>
      )}
    </main>
  );
}

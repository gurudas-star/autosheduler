'use client';

import Link from 'next/link';
import { FormEvent, ReactNode, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Repurpose = {
  instagramReel: { caption: string; hashtags: string[] };
  facebookReel: { caption: string; hashtags: string[] };
  linkedinPost: { caption: string };
  twitterThread: string[];
  blogOutline: { title: string; sections: string[] };
  newsletter: { subject: string; body: string };
  pinterestPin: { title: string; description: string };
  shortCaption: string;
  longCaption: string;
  email: { subject: string; body: string };
  youtube: { title: string; description: string; tags: string[] };
};

export default function RepurposePage() {
  const params = useParams<{ id: string }>();
  const [source, setSource] = useState('');
  const [result, setResult] = useState<Repurpose | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const res = await api<Repurpose>('/ai/repurpose', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: params.id,
          source,
          sourceType: 'brief',
        }),
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <DashboardShell>
      <div className="animate-rise max-w-3xl space-y-6">
        <div>
          <Link href={`/workspaces/${params.id}`} className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline">
            ← Client CRM
          </Link>
          <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            AI Content Repurposing
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            One Reel / brief → Instagram, Facebook, LinkedIn, Twitter Thread, Blog, Newsletter, Email, and YouTube.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <textarea
            value={source}
            onChange={(e) => setSource(e.target.value)}
            rows={6}
            placeholder="Paste a Reel brief, caption, or talking points..."
            className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500 shadow-sm"
            required
          />
          {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 px-6 py-3 text-xs font-bold text-white shadow-xs transition-colors"
          >
            {loading ? 'Repurposing Content…' : 'Repurpose with Brand Brain'}
          </button>
        </form>

        {result && (
          <div className="space-y-4">
            <Block title="Instagram Reel">
              {result.instagramReel.caption}
              <Tags tags={result.instagramReel.hashtags} />
            </Block>
            <Block title="Facebook Reel">
              {result.facebookReel.caption}
              <Tags tags={result.facebookReel.hashtags} />
            </Block>
            <Block title="YouTube Short">
              <strong className="text-slate-900 dark:text-white">{result.youtube.title}</strong>
              <div className="mt-1">{result.youtube.description}</div>
              <Tags tags={result.youtube.tags} />
            </Block>
            <Block title="LinkedIn">{result.linkedinPost.caption}</Block>
            <Block title="Twitter / X Thread">
              <ol className="list-decimal space-y-1 pl-5">
                {result.twitterThread.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ol>
            </Block>
            <Block title="Short Caption">{result.shortCaption}</Block>
            <Block title="Long Caption">{result.longCaption}</Block>
            <Block title="Blog Outline">
              <strong className="text-slate-900 dark:text-white">{result.blogOutline.title}</strong>
              <ul className="mt-1 list-disc pl-5">
                {result.blogOutline.sections.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </Block>
            <Block title="Newsletter">
              <strong className="text-slate-900 dark:text-white">{result.newsletter.subject}</strong>
              <div className="mt-1 whitespace-pre-wrap">
                {result.newsletter.body}
              </div>
            </Block>
            <Block title="Email">
              <strong className="text-slate-900 dark:text-white">{result.email.subject}</strong>
              <div className="mt-1 whitespace-pre-wrap">{result.email.body}</div>
            </Block>
            <Block title="Pinterest">
              <strong className="text-slate-900 dark:text-white">{result.pinterestPin.title}</strong>
              <div className="mt-1">{result.pinterestPin.description}</div>
            </Block>
            <Link
              href={`/workspaces/${params.id}/composer`}
              className="inline-block rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 px-5 py-3 text-xs font-bold text-white shadow-xs transition-colors"
            >
              Take to Composer →
            </Link>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}

function Block({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-xs shadow-sm space-y-2">
      <h2 className="font-bold text-slate-900 dark:text-white text-xs">{title}</h2>
      <div className="whitespace-pre-wrap text-slate-700 dark:text-slate-300 font-medium">{children}</div>
    </section>
  );
}

function Tags({ tags }: { tags: string[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <span key={t} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-teal-600 dark:text-teal-400">
          #{t.replace(/^#/, '')}
        </span>
      ))}
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Insights = {
  summary: string;
  bestPostingTimes: Array<{ day: string; hour: string; reason: string }>;
  bestHashtags: string[];
  bestCaptionTraits: string[];
  topContent: Array<{
    postId: string;
    label: string;
    score: number;
    why: string;
  }>;
  worstContent: Array<{
    postId: string;
    label: string;
    score: number;
    why: string;
  }>;
  recommendations: string[];
};

export default function InsightsPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Insights>(`/ai/insights/${params.id}`)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed'));
  }, [params.id]);

  return (
    <DashboardShell>
      <div className="animate-rise max-w-3xl space-y-6">
        <div>
          <Link href={`/workspaces/${params.id}`} className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline">
            ← Client CRM
          </Link>
          <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            AI Performance Insights
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Best times, hashtags, captions, and content rankings for this client.
          </p>
        </div>
        {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
        {data && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-sm leading-relaxed">
              {data.summary}
            </div>

            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Best Posting Times</h2>
              <div className="space-y-2">
                {data.bestPostingTimes.map((t, i) => (
                  <div
                    key={i}
                    className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    <strong className="text-slate-900 dark:text-white font-bold">
                      {t.day} {t.hour}
                    </strong>
                    <span className="text-slate-500 dark:text-slate-400"> — {t.reason}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Best Hashtags</h2>
              <div className="flex flex-wrap gap-2">
                {data.bestHashtags.map((h) => (
                  <span
                    key={h}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-teal-600 dark:text-teal-400"
                  >
                    #{h.replace(/^#/, '')}
                  </span>
                ))}
              </div>
              <h3 className="pt-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                Caption Traits That Win
              </h3>
              <ul className="list-disc space-y-1 pl-5 text-xs font-medium text-slate-700 dark:text-slate-300">
                {data.bestCaptionTraits.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>

            <div className="grid gap-6 md:grid-cols-2">
              <RankBlock title="Best Content" items={data.topContent} />
              <RankBlock title="Needs Work" items={data.worstContent} />
            </div>

            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">AI Action Recommendations</h2>
              <ul className="list-disc space-y-2 pl-5 text-xs font-medium text-slate-700 dark:text-slate-300">
                {data.recommendations.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2 pt-2">
                <Link
                  href={`/workspaces/${params.id}/composer`}
                  className="rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
                >
                  Open Composer
                </Link>
                <Link
                  href={`/workspaces/${params.id}/repurpose`}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 px-5 py-2.5 text-xs font-bold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Repurpose Top Content
                </Link>
              </div>
            </section>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}

function RankBlock({
  title,
  items,
}: {
  title: string;
  items: Array<{ label: string; score: number; why: string }>;
}) {
  return (
    <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-3">
      <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">{title}</h2>
      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 p-3.5 text-xs">
            <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
              <span>{item.label}</span>
              <span className="text-teal-600 dark:text-teal-400 font-extrabold">Score: {item.score}</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-medium">{item.why}</div>
          </div>
        ))}
        {!items.length && (
          <p className="text-xs font-medium text-slate-400 dark:text-slate-500">Not enough post data yet.</p>
        )}
      </div>
    </section>
  );
}

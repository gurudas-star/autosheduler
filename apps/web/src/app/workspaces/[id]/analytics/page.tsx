'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Advanced = {
  totals: {
    likes: number;
    comments: number;
    views: number;
    shares: number;
    reach: number;
    watchTimeSeconds: number;
  };
  metrics: {
    growth: number;
    reach: number;
    watchTimeSeconds: number;
    ctr: number;
    engagement: number;
    roiEstimate: number;
  };
  bestVideos: Array<{ platform: string; postId: string; views: number }>;
  worstVideos: Array<{ platform: string; postId: string; views: number }>;
  posts: Array<{
    targetId: string;
    postId: string;
    platform: string;
    likes: number;
    comments: number;
    views: number;
    shares: number;
    reach: number;
    ctr: number;
    permalink: string | null;
  }>;
};

export default function AnalyticsPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<Advanced | null>(null);

  useEffect(() => {
    api<Advanced>(`/analytics/workspace/${params.id}/advanced`)
      .then(setData)
      .catch(() => undefined);
  }, [params.id]);

  return (
    <DashboardShell>
      <div className="animate-rise space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-5">
          <div>
            <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">Analytics 2.0</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Growth, reach, watch time, CTR, engagement, best/worst content, ROI.
            </p>
          </div>
          <Link
            href={`/workspaces/${params.id}/reports`}
            className="rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
          >
            Monthly Report →
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Views" value={data?.totals.views ?? 0} />
          <Metric label="Reach" value={data?.metrics.reach ?? 0} />
          <Metric
            label="Growth"
            value={`${Math.round((data?.metrics.growth ?? 0) * 100)}%`}
          />
          <Metric
            label="Engagement"
            value={`${((data?.metrics.engagement ?? 0) * 100).toFixed(1)}%`}
          />
          <Metric
            label="CTR"
            value={`${((data?.metrics.ctr ?? 0) * 100).toFixed(1)}%`}
          />
          <Metric
            label="Watch Time (s)"
            value={data?.metrics.watchTimeSeconds ?? 0}
          />
          <Metric label="Likes" value={data?.totals.likes ?? 0} />
          <Metric
            label="ROI Est."
            value={(data?.metrics.roiEstimate ?? 0).toFixed(1)}
          />
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Rank title="Best Videos" items={data?.bestVideos ?? []} />
          <Rank title="Needs Work" items={data?.worstVideos ?? []} />
        </div>

        <div className="space-y-2.5">
          {(data?.posts ?? []).map((p) => (
            <div
              key={p.targetId}
              className="flex flex-wrap justify-between items-center gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs font-medium shadow-sm"
            >
              <div className="capitalize font-bold text-slate-900 dark:text-white">
                {p.platform} · {p.postId.slice(0, 8)}
              </div>
              <div className="text-slate-500 dark:text-slate-400 font-medium">
                {p.views} views · {p.reach} reach ·{' '}
                <span className="font-bold text-teal-600 dark:text-teal-400">{(p.ctr * 100).toFixed(1)}% CTR</span>
              </div>
            </div>
          ))}
          {!data?.posts?.length && (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-6 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
              No published posts with analytics metrics yet.
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
      <div className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white">{value}</div>
    </div>
  );
}

function Rank({
  title,
  items,
}: {
  title: string;
  items: Array<{ platform: string; postId: string; views: number }>;
}) {
  return (
    <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
      <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">{title}</h2>
      <div className="space-y-2 text-xs">
        {items.map((i) => (
          <div key={i.postId + i.platform} className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 p-3 capitalize font-bold text-slate-900 dark:text-white flex justify-between">
            <span>{i.platform}</span>
            <span className="text-teal-600 dark:text-teal-400">{i.views} views</span>
          </div>
        ))}
        {!items.length && <p className="text-xs font-medium text-slate-400 dark:text-slate-500">Not enough video data.</p>}
      </div>
    </section>
  );
}

'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClientShell } from '@/components/ClientShell';
import { clientApi, setClientToken } from '@/lib/client-api';

type ContentSummary = {
  id: string;
  title: string;
  platform: string | null;
  caption: string;
  hashtags: string;
  creativePreview: {
    storageUrl: string | null;
    fileName: string | null;
    mimeType: string | null;
  } | null;
  updatedAt: string;
};

type Dash = {
  client: { name: string; email: string };
  workspace: {
    clientName?: string;
    packageName?: string | null;
    agency?: { name: string };
  };
  counts: {
    pendingApprovals: number;
    pendingWorkflow: number;
    approvedByClient: number;
    upcomingPosts: number;
    publishedPosts: number;
  };
  pending: ContentSummary[];
  approved: Array<{
    contentItemId: string;
    title: string;
    platform: string | null;
    caption: string;
    decidedAt: string;
  }>;
  upcoming: Array<{
    id: string;
    status: string;
    scheduledAt: string | null;
    targets: Array<{ platform: string }>;
  }>;
  published: Array<{
    id: string;
    targets: Array<{ platform: string; permalink: string | null }>;
  }>;
};

export default function ClientDashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<Dash | null>(null);

  useEffect(() => {
    clientApi<Dash>('/client/dashboard')
      .then(setData)
      .catch(() => {
        setClientToken(null);
        router.replace('/client/login');
      });
  }, [router]);

  return (
    <ClientShell agencyName={data?.workspace.agency?.name}>
      <div className="animate-rise">
        <h1 className="font-display text-4xl font-semibold">
          Hi {data?.client.name?.split(' ')[0] ?? '…'}
        </h1>
        <p className="mt-1 text-sm text-ink/55">
          {data?.workspace.clientName}
          {data?.workspace.packageName ? ` · ${data.workspace.packageName}` : ''}
        </p>

        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile label="Awaiting you" value={data?.counts.pendingWorkflow ?? 0} />
          <Tile label="You approved" value={data?.counts.approvedByClient ?? 0} />
          <Tile label="Scheduled" value={data?.counts.upcomingPosts ?? 0} />
          <Tile label="Published" value={data?.counts.publishedPosts ?? 0} />
        </div>

        <Section
          title="Pending your review"
          href="/client/content"
          count={data?.pending.length}
        >
          {(data?.pending ?? []).slice(0, 3).map((item) => (
            <ContentCard key={item.id} item={item} />
          ))}
          {!data?.pending?.length ? (
            <p className="text-sm text-ink/45">Nothing waiting for approval.</p>
          ) : null}
        </Section>

        <Section title="Recently approved" href="/client/history">
          {(data?.approved ?? []).slice(0, 3).map((item) => (
            <Link
              key={item.contentItemId}
              href={`/client/content/${item.contentItemId}`}
              className="block rounded-2xl border border-ink/10 bg-white/70 px-4 py-3 text-sm hover:border-tide/30"
            >
              <div className="font-medium">{item.title}</div>
              <div className="mt-1 text-xs text-ink/45">
                {item.platform ?? 'content'} ·{' '}
                {new Date(item.decidedAt).toLocaleDateString()}
              </div>
            </Link>
          ))}
          {!data?.approved?.length ? (
            <p className="text-sm text-ink/45">No approvals yet.</p>
          ) : null}
        </Section>

        {(data?.upcoming?.length ?? 0) > 0 ? (
          <section className="mt-8">
            <h2 className="font-display text-xl font-semibold">Upcoming posts</h2>
            <div className="mt-3 space-y-2">
              {data!.upcoming.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-ink/10 bg-white/70 px-4 py-3 text-sm"
                >
                  <div className="font-medium capitalize">
                    {p.targets.map((t) => t.platform).join(', ')}
                  </div>
                  <div className="text-xs text-ink/45">
                    {p.scheduledAt
                      ? new Date(p.scheduledAt).toLocaleString()
                      : p.status}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </ClientShell>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-3xl border border-ink/10 bg-white/80 p-4">
      <div className="font-display text-2xl">{value}</div>
      <div className="text-xs text-ink/50">{label}</div>
    </div>
  );
}

function Section({
  title,
  href,
  count,
  children,
}: {
  title: string;
  href?: string;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl font-semibold">
          {title}
          {count != null && count > 0 ? ` (${count})` : ''}
        </h2>
        {href ? (
          <Link href={href} className="text-sm text-tide">
            View all
          </Link>
        ) : null}
      </div>
      <div className="mt-3 space-y-2">{children}</div>
    </section>
  );
}

function ContentCard({ item }: { item: ContentSummary }) {
  return (
    <Link
      href={`/client/content/${item.id}`}
      className="flex gap-3 rounded-2xl border border-ink/10 bg-white/80 p-4 transition hover:border-tide/30"
    >
      {item.creativePreview?.storageUrl ? (
        item.creativePreview.mimeType?.startsWith('image/') ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.creativePreview.storageUrl}
            alt=""
            className="h-16 w-16 shrink-0 rounded-xl object-cover"
          />
        ) : (
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-ink/5 text-xs text-ink/45">
            Creative
          </div>
        )
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="font-medium">{item.title}</div>
        <div className="mt-1 text-xs text-ink/45 capitalize">
          {item.platform ?? 'content'}
        </div>
        <p className="mt-2 line-clamp-2 text-sm text-ink/60">{item.caption}</p>
      </div>
    </Link>
  );
}

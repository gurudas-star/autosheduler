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

export default function ClientContentListPage() {
  const router = useRouter();
  const [rows, setRows] = useState<ContentSummary[]>([]);
  const [agencyName, setAgencyName] = useState<string>();

  useEffect(() => {
    Promise.all([
      clientApi<ContentSummary[]>('/client/content'),
      clientApi<{ workspace: { agency?: { name: string } } }>(
        '/client/dashboard',
      ).catch(() => null),
    ])
      .then(([list, dash]) => {
        setRows(list);
        setAgencyName(dash?.workspace.agency?.name);
      })
      .catch(() => {
        setClientToken(null);
        router.replace('/client/login');
      });
  }, [router]);

  return (
    <ClientShell agencyName={agencyName}>
      <div className="animate-rise">
        <h1 className="font-display text-4xl font-semibold">Pending review</h1>
        <p className="mt-2 text-sm text-ink/55">
          Review copy and creative before it goes to final QA and publishing.
        </p>
        <div className="mt-6 space-y-3">
          {rows.map((item) => (
            <Link
              key={item.id}
              href={`/client/content/${item.id}`}
              className="flex gap-4 rounded-3xl border border-ink/10 bg-white/80 p-4 transition hover:border-tide/30"
            >
              {item.creativePreview?.storageUrl &&
              item.creativePreview.mimeType?.startsWith('image/') ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.creativePreview.storageUrl}
                  alt=""
                  className="h-20 w-20 shrink-0 rounded-2xl object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-tide/10 text-xs font-medium text-tide">
                  {item.platform?.slice(0, 2).toUpperCase() ?? 'CP'}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="font-medium">{item.title}</h2>
                <p className="mt-1 text-xs capitalize text-ink/45">
                  {item.platform ?? 'content'} · updated{' '}
                  {new Date(item.updatedAt).toLocaleDateString()}
                </p>
                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink/65">
                  {item.caption || 'No caption'}
                </p>
                {item.hashtags ? (
                  <p className="mt-2 line-clamp-1 text-xs text-tide">
                    {item.hashtags}
                  </p>
                ) : null}
              </div>
            </Link>
          ))}
          {!rows.length ? (
            <div className="rounded-3xl border border-dashed border-ink/15 px-6 py-12 text-center text-sm text-ink/45">
              No content waiting for your approval.
            </div>
          ) : null}
        </div>
      </div>
    </ClientShell>
  );
}

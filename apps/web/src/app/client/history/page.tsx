'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClientShell } from '@/components/ClientShell';
import { clientApi, setClientToken } from '@/lib/client-api';

type ApprovedRow = {
  contentItemId: string;
  title: string;
  platform: string | null;
  statusKey: string;
  caption: string;
  decidedAt: string;
};

export default function ClientHistoryPage() {
  const router = useRouter();
  const [rows, setRows] = useState<ApprovedRow[]>([]);
  const [agencyName, setAgencyName] = useState<string>();

  useEffect(() => {
    clientApi<{
      approved: ApprovedRow[];
      workspace: { agency?: { name: string } };
    }>('/client/dashboard')
      .then((d) => {
        setRows(d.approved);
        setAgencyName(d.workspace.agency?.name);
      })
      .catch(() => {
        setClientToken(null);
        router.replace('/client/login');
      });
  }, [router]);

  return (
    <ClientShell agencyName={agencyName}>
      <div className="animate-rise">
        <h1 className="font-display text-4xl font-semibold">History</h1>
        <p className="mt-2 text-sm text-ink/55">
          Content you have already approved or sent back for changes.
        </p>
        <div className="mt-6 space-y-2">
          {rows.map((item) => (
            <Link
              key={`${item.contentItemId}-${item.decidedAt}`}
              href={`/client/content/${item.contentItemId}`}
              className="block rounded-2xl border border-ink/10 bg-white/80 px-4 py-4 hover:border-tide/30"
            >
              <div className="font-medium">{item.title}</div>
              <div className="mt-1 text-xs capitalize text-ink/45">
                {item.platform ?? 'content'} · {item.statusKey.replace(/_/g, ' ')}
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-ink/60">{item.caption}</p>
              <p className="mt-2 text-xs text-ink/40">
                Decided {new Date(item.decidedAt).toLocaleString()}
              </p>
            </Link>
          ))}
          {!rows.length ? (
            <p className="text-sm text-ink/45">No decisions recorded yet.</p>
          ) : null}
        </div>
      </div>
    </ClientShell>
  );
}

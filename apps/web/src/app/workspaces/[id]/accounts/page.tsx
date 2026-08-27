'use client';

import { Suspense } from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { AccountsClient } from './AccountsClient';

export default function AccountsPage() {
  return (
    <DashboardShell>
      <Suspense fallback={<p className="text-ink/50">Loading accounts…</p>}>
        <AccountsClient />
      </Suspense>
    </DashboardShell>
  );
}

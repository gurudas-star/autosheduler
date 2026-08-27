'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Legacy post approvals — redirect to workflow content portal (U2). */
export default function ClientApprovalsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/client/content');
  }, [router]);

  return (
    <main className="grid min-h-screen place-items-center px-4 text-center">
      <div>
        <p className="text-sm text-ink/55">Redirecting to content review…</p>
        <Link href="/client/content" className="mt-2 inline-block text-sm text-tide">
          Continue →
        </Link>
      </div>
    </main>
  );
}

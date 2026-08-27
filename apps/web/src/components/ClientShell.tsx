'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode } from 'react';
import clsx from 'clsx';
import { setClientToken } from '@/lib/client-api';

export function ClientShell({
  children,
  agencyName,
}: {
  children: ReactNode;
  agencyName?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();

  function logout() {
    setClientToken(null);
    router.replace('/client/login');
  }

  return (
    <div className="min-h-screen pb-24">
      <header className="border-b border-ink/10 bg-white/60 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <div>
            <p className="text-xs text-ink/45">{agencyName ?? 'Client portal'}</p>
            <p className="font-display text-lg font-semibold">AgencyFlow</p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="text-sm text-ink/50 hover:text-ink"
          >
            Log out
          </button>
        </div>
        <nav className="mx-auto flex max-w-3xl gap-1 px-4 pb-3 text-sm">
          <Nav href="/client/dashboard" active={pathname === '/client/dashboard'}>
            Dashboard
          </Nav>
          <Nav
            href="/client/content"
            active={pathname.startsWith('/client/content')}
          >
            Pending review
          </Nav>
          <Nav href="/client/history" active={pathname === '/client/history'}>
            History
          </Nav>
        </nav>
      </header>
      <div className="mx-auto max-w-3xl px-4 py-8">{children}</div>
    </div>
  );
}

function Nav({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={clsx(
        'rounded-full px-3 py-1.5 font-medium transition',
        active ? 'bg-tide text-white' : 'text-ink/55 hover:bg-ink/5',
      )}
    >
      {children}
    </Link>
  );
}

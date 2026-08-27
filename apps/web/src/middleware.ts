import { NextRequest, NextResponse } from 'next/server';

/** White-label subdomain resolution: {agency-slug}.localhost / {slug}.yourapp.com */
export function middleware(req: NextRequest) {
  const host = req.headers.get('host') ?? '';
  const hostname = host.split(':')[0];
  const root =
    process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? 'localhost';

  let agencySlug: string | null = null;
  if (hostname.endsWith(`.${root}`) && hostname !== root) {
    agencySlug = hostname.replace(`.${root}`, '').split('.')[0] ?? null;
  } else if (hostname.includes('.localhost')) {
    agencySlug = hostname.split('.localhost')[0] || null;
  }

  const res = NextResponse.next();
  if (agencySlug && agencySlug !== 'www' && agencySlug !== 'app') {
    res.headers.set('x-agency-slug', agencySlug);
    res.cookies.set('af_agency_slug', agencySlug, { path: '/' });
  }
  // Custom domain hosts (not root / localhost) — resolve via API using Host header
  if (
    !agencySlug &&
    hostname !== 'localhost' &&
    !hostname.endsWith('.localhost') &&
    hostname !== root
  ) {
    res.headers.set('x-custom-domain', hostname);
    res.cookies.set('af_custom_domain', hostname, { path: '/' });
  }
  return res;
}

export const config = {
  matcher: [
    /*
     * Skip Next internals & static assets so CSS/JS always load even if
     * middleware throws or cookies fail.
     */
    '/((?!_next/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map)$).*)',
  ],
};

import { NextResponse, type NextRequest } from 'next/server';

/**
 * Admin console UX gate.
 *
 * Purpose: hide the /admin/* shell from visitors who never signed in as an
 * admin, so the console is not discoverable by casual URL probing.
 *
 * IMPORTANT — this is NOT the security boundary. The marker cookie is
 * intentionally readable/writable by JS (login sets it), so it can be forged.
 * Real authorization lives in the FastAPI admin router, where every
 * /api/v1/admin* endpoint enforces `Depends(require_admin)` server-side.
 * Data cannot be read or modified by bypassing this gate.
 */
export function middleware(request: NextRequest) {
  const admitted = request.cookies.get('rooiee_console')?.value === '1';
  if (admitted) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  url.searchParams.set('next', request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/admin', '/admin/:path*'],
};

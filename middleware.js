import { NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { tokenExpiry } from './app/utils/jwtExpiry';

const PUBLIC_PATHS = ['/unauthorized', '/api/auth', '/seller/login'];

/**
 * The staff console moved to its own app and domain (web/admin-panel).
 * Old /admin links go there: ADMIN_URL when set, else this host with
 * "seller." swapped for "admin." (seller.example.com → admin.example.com).
 */
function adminOrigin(req) {
  if (process.env.ADMIN_URL) return process.env.ADMIN_URL;
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
  const proto = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', '');
  if (/^seller\./.test(host)) return `${proto}://${host.replace(/^seller\./, 'admin.')}`;
  return 'http://localhost:3003';
}

export async function middleware(req) {
  const { pathname, search } = req.nextUrl;

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    const path = pathname.replace(/^\/admin/, '') || '/';
    return NextResponse.redirect(new URL(`${path}${search}`, adminOrigin(req)));
  }

  if (PUBLIC_PATHS.some((path) => pathname.startsWith(path))) return NextResponse.next();

  try {
    const token = await getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET,
      secureCookie: process.env.NODE_ENV === 'production',
    });
    if (!token) {
      const sellerLoginUrl = new URL('/seller/login', req.url);
      sellerLoginUrl.searchParams.set('callbackUrl', `${pathname}${search}`);
      return NextResponse.redirect(sellerLoginUrl);
    }
    // The API login inside the session lasts 1 day; the session cookie lasts 30.
    // Once the API login has run out, end the session and sign in again.
    const exp = tokenExpiry(token.accessToken);
    if (exp && exp * 1000 <= Date.now()) {
      const sellerLoginUrl = new URL('/seller/login', req.url);
      sellerLoginUrl.searchParams.set('expired', '1');
      sellerLoginUrl.searchParams.set('callbackUrl', `${pathname}${search}`);
      const res = NextResponse.redirect(sellerLoginUrl);
      for (const { name } of req.cookies.getAll()) {
        if (/next-auth\.session-token/.test(name)) res.cookies.delete(name);
      }
      return res;
    }
    return NextResponse.next();
  } catch (error) {
    console.error('Middleware error:', error.message);
    return NextResponse.redirect(new URL('/seller/login', req.url));
  }
}

export const config = {
  matcher: [
    '/admin',
    '/admin/:path*',
    '/store-manage/:path*',
    '/onboarding',
    '/onboarding/:path*',
    '/seller/:path*',
    '/partner/:path*',
  ],
};

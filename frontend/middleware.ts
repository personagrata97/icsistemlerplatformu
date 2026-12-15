import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

function applySecurityHeaders(response: NextResponse): NextResponse {
    response.headers.set('X-Frame-Options', 'DENY');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    return response;
}

export function middleware(request: NextRequest) {
    const { pathname } = request.nextUrl;
    const rawHost = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').toLowerCase();
    const hostname = rawHost.split(':')[0];
    const configuredEthicsHost = (process.env.NEXT_PUBLIC_ETHICS_HOST || 'etik.emlakkatilimtfs.com.tr').toLowerCase();
    const isEthicsSubdomain =
        hostname === configuredEthicsHost ||
        hostname.startsWith('etik.');

    // İzole Etik Portalı Subdomain Kuralı (etik.emlakkatilimtfs.com.tr):
    // Yalnızca halka açık etik bildirim/sorgulama portalına izin verilir;
    // iç yönetim paneli rotaları (/login, /audit, /control, /risk, /sanction, /settings vb.) kapatılır.
    if (isEthicsSubdomain) {
        if (pathname === '/' || pathname === '') {
            const rewriteUrl = request.nextUrl.clone();
            rewriteUrl.pathname = '/ethics';
            return applySecurityHeaders(NextResponse.rewrite(rewriteUrl));
        }

        const ethicsAllowedPrefixes = [
            '/ethics',
            '/_next',
            '/api/v1/audit/ethics/query',
            '/favicon.ico',
            '/logo.png',
            '/fonts',
        ];
        const isAllowedOnEthicsHost =
            (pathname === '/api/v1/audit/ethics' && request.method === 'POST') ||
            ethicsAllowedPrefixes.some(prefix => pathname.startsWith(prefix));
        if (!isAllowedOnEthicsHost) {
            const rootUrl = new URL('/', request.url);
            return applySecurityHeaders(NextResponse.redirect(rootUrl, 307));
        }

        return applySecurityHeaders(NextResponse.next());
    }

    // Public routes that do not require authentication or token verification
    const publicPrefixes = [
        '/login',
        '/ethics',
        '/audit/ethics/submit',
        '/audit/ethics/query',
        '/audit/fast-track',
        '/_next',
        '/api',
        '/favicon.ico',
    ];

    const isPublic = publicPrefixes.some(prefix => pathname.startsWith(prefix));

    if (!isPublic) {
        // Enforce JWT authentication for protected frontend routes (/audit, /admin, /settings, etc.)
        const token = request.cookies.get('access_token')?.value || request.headers.get('authorization');

        if (!token) {
            const loginUrl = new URL('/login', request.url);
            loginUrl.searchParams.set('redirect', pathname);
            return applySecurityHeaders(NextResponse.redirect(loginUrl, 307));
        }
    }

    // Add production security headers to all frontend responses
    return applySecurityHeaders(NextResponse.next());
}

export const config = {
    matcher: ['/', '/login', '/ethics/:path*', '/audit/:path*', '/control/:path*', '/risk/:path*', '/sanction/:path*', '/admin/:path*', '/settings/:path*', '/dashboard/:path*', '/portal/:path*'],
};

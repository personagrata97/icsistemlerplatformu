import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/** Etik portalının ayrı adresinden (etik.…) yalnızca bildirim ve sorgulama açılır; yönetim ekranları ve uçları kapalıdır. */
const ETIK_YOLLARI = ['/ethics', '/_next/', '/fonts/', '/favicon.ico', '/logo.png'];
const etikUcu = (yol: string, yontem: string) =>
    (yol === '/api/v1/audit/ethics' && yontem === 'POST')
    || /^\/api\/v1\/audit\/ethics\/query(\/|$)/.test(yol)
    || /^\/api\/v1\/secure-files\/ethics\/[^/]+$/.test(yol);

const HERKESE_ACIK = ['/login', '/ethics', '/audit/ethics/submit', '/audit/fast-track', '/_next/', '/fonts/', '/favicon.ico', '/logo.png', '/api/'];
const baslar = (yollar: string[], yol: string) => yollar.some(y => yol.startsWith(y));

export function middleware(request: NextRequest) {
    const { pathname, search } = request.nextUrl;
    const adres = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').toLowerCase();

    if (adres.startsWith('etik.')) {
        if (pathname === '/') return NextResponse.rewrite(new URL('/ethics', request.url));
        if (pathname.startsWith('/api/')) {
            return etikUcu(pathname, request.method) ? NextResponse.next() : NextResponse.json({ message: 'Sayfa bulunamadı.' }, { status: 404 });
        }
        return baslar(ETIK_YOLLARI, pathname) ? NextResponse.next() : NextResponse.redirect(new URL('/', request.url), 307);
    }

    // Eski uygulamaların klasöründe kalan sayfa, betik ve listeler hiçbir ekranda kullanılmıyor; tarayıcıya verilmez.
    if (pathname.startsWith('/apps/') || pathname === '/mock_report.html') return new NextResponse(null, { status: 404 });

    // Oturumun geçerliliğini arka uç denetler; burada çerezi olmayan kullanıcı boş sayfa görmeden girişe yönlendirilir.
    if (!baslar(HERKESE_ACIK, pathname) && !request.cookies.has('pharos_oturum')) {
        const giris = new URL('/login', request.url);
        if (pathname !== '/') giris.searchParams.set('redirect', pathname + search);
        return NextResponse.redirect(giris, 307);
    }
    return NextResponse.next();
}

export const config = {
    matcher: [
        '/((?!api/|_next/|fonts/|favicon.ico|logo.png).*)',
        { source: '/:path*', has: [{ type: 'host', value: 'etik\\..*' }] },
        { source: '/:path*', has: [{ type: 'header', key: 'x-forwarded-host', value: 'etik\\..*' }] },
    ],
};

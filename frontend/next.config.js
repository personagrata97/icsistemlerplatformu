/** @type {import('next').NextConfig} */
const arkaUc = (process.env.INTERNAL_API_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');
const gelistirme = process.env.NODE_ENV === 'development';

const icerikIlkesi = [
    "default-src 'self'",
    // Next.js sayfa verisini sayfanın içine yazar
    `script-src 'self' 'unsafe-inline'${gelistirme ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
].join('; ');

const nextConfig = {
    poweredByHeader: false,
    // Büyük dosyaların işlenmesi varsayılan 30 saniyeyi aşabilir
    experimental: { proxyTimeout: 300_000 },
    async headers() {
        return [{
            source: '/((?!api/).*)',
            headers: [
                { key: 'Content-Security-Policy', value: icerikIlkesi },
                { key: 'X-Frame-Options', value: 'DENY' },
                { key: 'X-Content-Type-Options', value: 'nosniff' },
                { key: 'Referrer-Policy', value: 'same-origin' },
                { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
                { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
            ],
        }];
    },
    async redirects() {
        return [{ source: '/dashboard', destination: '/risk', permanent: true }];
    },
    async rewrites() {
        return [{ source: '/api/:path*', destination: `${arkaUc}/api/:path*` }];
    },
};

module.exports = nextConfig;

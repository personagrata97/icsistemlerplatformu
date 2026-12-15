/** @type {import('next').NextConfig} */
const internalApiOrigin = (process.env.INTERNAL_API_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');

const nextConfig = {
    async redirects() {
        return [
            {
                source: '/dashboard',
                destination: '/risk',
                permanent: true,
            },
        ];
    },
    async rewrites() {
        return [
            {
                source: '/api/:path*',
                destination: `${internalApiOrigin}/api/:path*`,
            },
        ];
    },
};

module.exports = nextConfig;

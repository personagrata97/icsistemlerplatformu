'use client';

import { useLogoAdresi } from '@/lib/kurum';

/** Kurum logosu. Yüksekliği sabittir, eni logoya göre değişir. Koyu temada beyaz zemin üzerinde durur (dark-mode.css). */
export default function Logo({ yukseklik = 40, className = '' }: { yukseklik?: number; className?: string }) {
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            src={useLogoAdresi()} alt="Kurum logosu" height={yukseklik}
            style={{ height: yukseklik, maxWidth: Math.max(200, yukseklik * 5) }}
            className={`kurum-logosu w-auto shrink-0 object-contain mix-blend-multiply ${className}`}
        />
    );
}

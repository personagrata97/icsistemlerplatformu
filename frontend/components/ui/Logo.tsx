/** Kurum logosu. Açık ve koyu temada aynı boyutta ve aynı yerde durur (koyu temadaki beyaz zemin dark-mode.css'te). */
export default function Logo({ yukseklik = 40, className = '' }: { yukseklik?: number; className?: string }) {
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            src="/logo.png"
            alt="Emlak Katılım Tasarruf Finansman"
            width={Math.round(yukseklik * 428 / 103)}
            height={yukseklik}
            className={`kurum-logosu shrink-0 mix-blend-multiply ${className}`}
        />
    );
}

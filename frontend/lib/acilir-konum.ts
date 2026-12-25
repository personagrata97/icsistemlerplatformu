import type { CSSProperties } from 'react';

const BOSLUK = 4;
const KENAR = 8;
const EN_AZ_BOY = 150;

/**
 * Alana tıklanınca açılan kutunun (takvim, seçim listesi, süzgeç, satır işlemleri) yeri.
 * Kutu alanın kenarına hizalanır; içinde bulunduğu pencereden ya da panelden taşacaksa alanın öteki kenarına yaslanır.
 * Altta yer yoksa ve üstte daha çok yer varsa yukarı açılır.
 */
export function acilirKonum(alan: Element, { en, boy, hiza = 'sol' }: { en: number; boy: number; hiza?: 'sol' | 'sag' }): CSSProperties {
    const a = alan.getBoundingClientRect();
    const kap = alan.closest('[data-acilir-sinir], [role="dialog"]')?.getBoundingClientRect();
    const dar = !kap || kap.width < en;
    const ilk = dar ? KENAR : Math.max(KENAR, kap.left);
    const son = dar ? window.innerWidth - KENAR : Math.min(window.innerWidth - KENAR, kap.right);

    let sol = hiza === 'sag' ? a.right - en : a.left;
    if (sol + en > son) sol = a.right - en;
    if (sol < ilk) sol = a.left;
    sol = Math.max(KENAR, Math.min(sol, window.innerWidth - KENAR - en));

    const altta = window.innerHeight - a.bottom - BOSLUK - KENAR;
    const ustte = a.top - BOSLUK - KENAR;
    const yukari = altta < boy && ustte > altta;
    return {
        position: 'fixed', left: sol, maxHeight: Math.max(yukari ? ustte : altta, EN_AZ_BOY),
        ...(yukari ? { bottom: window.innerHeight - a.top + BOSLUK } : { top: a.bottom + BOSLUK }),
    };
}

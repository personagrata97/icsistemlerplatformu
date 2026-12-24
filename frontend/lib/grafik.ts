import { useTheme } from '@/context/ThemeContext';
import type { Anlam } from './anlam';

const ACIK = { izgara: '#e2e8f0', eksen: '#64748b', yuzey: '#ffffff', seri: '#4f46e5', imlec: '#f1f5f9' };
const KOYU = { izgara: '#1e293b', eksen: '#94a3b8', yuzey: '#111827', seri: '#818cf8', imlec: '#1e293b' };
/** lib/anlam.ts ölçeğinin grafik karşılığı */
const ANLAM_RENGI: Record<Anlam, string> = { danger: '#dc2626', warning: '#d97706', success: '#059669', info: '#2563eb', neutral: '#94a3b8' };

/** Bütün grafiklerin renkleri; ekranda grafik rengi seçilmez */
export function useGrafik() {
    const { isDark } = useTheme();
    const renk = isDark ? KOYU : ACIK;
    return { ...renk, ...ANLAM_RENGI, eksenYazisi: { fontSize: 11, fill: renk.eksen } };
}

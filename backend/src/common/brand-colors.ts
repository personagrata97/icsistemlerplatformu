import { getActiveGovernanceConfig } from './governance-config.types';
import { karistir } from './renk';

const kurumRengi = () => getActiveGovernanceConfig().identity.primaryColor;

/** Belgelerin ve e-postaların renkleri. Kurum rengi Kurum Bilgileri ekranından gelir; risk renkleri anlam taşıdığı için kurumdan kuruma değişmez. */
export const BRAND_COLORS = {
    get primary() { return kurumRengi(); },
    get primaryDark() { return karistir(kurumRengi(), '#000000', 0.45); },
    get primaryLight() { return karistir(kurumRengi(), '#ffffff', 0.9); },

    // ── Aksan / Premium ──
    gold: '#c9a84c',              // Altın aksan (korundu — yeşille uyumlu)

    // ── Temel Renkler ──
    white: '#ffffff',
    black: '#000000',

    // ── Metin Renkleri ──
    text: '#1a1a2e',              // Ana metin
    textSecondary: '#4a5568',     // İkincil metin
    textMuted: '#718096',         // Soluk metin

    // ── Kenarlık ──
    border: '#cbd5e0',            // Kenarlık
    borderLight: '#e2e8f0',       // Hafif kenarlık

    // ── Durum Renkleri ──
    success: '#0A7A4B',           // Yeşil (kurumsal yeşil ile birleştirildi)
    danger: '#dc2626',            // Kırmızı
    warning: '#f59e0b',           // Sarı
    orange: '#f97316',            // Turuncu

    // ── Risk Derecelendirme (anlamsal — DEĞİŞTİRİLMEZ) ──
    riskKritik: '#881337',        // Bordo
    riskYuksek: '#dc2626',        // Kırmızı
    riskOrta: '#f97316',          // Turuncu
    riskDusuk: '#ca8a04',         // Koyu sarı

    // ── Arka Plan ──
    bgLight: '#f8fafc',           // Açık arka plan
    bgAccent: '#EDF7F1',          // Aksan arka plan (eski: #f0f4ff mavi tonu → yeşil tonu)
};

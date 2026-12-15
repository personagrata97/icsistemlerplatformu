// Risk, Önem ve Öncelik Seviyeleri Tek Doğruluk Kaynağı
// Kurumsal Renk Standardı: Düşük = Sarı, Orta = Turuncu, Yüksek = Kırmızı, Kritik = Bordo

export type RiskLevel = 'Kritik' | 'Yüksek' | 'Orta' | 'Düşük';

export interface RiskPaletteTokens {
    hex: string;
    softBadge: string;
    solidBadge: string;
    dot: string;
    text: string;
    border: string;
    cardLight: string;
}

export const RISK_PALETTE: Record<RiskLevel, RiskPaletteTokens> = {
    'Kritik': {
        hex: '#7f1d1d',
        softBadge: 'bg-[#7f1d1d] text-white border-[#7f1d1d]',
        solidBadge: 'bg-[#7f1d1d] text-white border-[#7f1d1d]',
        dot: 'bg-[#7f1d1d]',
        text: 'text-[#7f1d1d]',
        border: 'border-[#7f1d1d]',
        cardLight: 'bg-[#7f1d1d]/5 text-[#7f1d1d] border-[#7f1d1d]/30',
    },
    'Yüksek': {
        hex: '#dc2626',
        softBadge: 'bg-red-100 text-red-700 border-red-300',
        solidBadge: 'bg-[#dc2626] text-white border-[#dc2626]',
        dot: 'bg-[#dc2626]',
        text: 'text-red-600',
        border: 'border-red-600',
        cardLight: 'bg-red-50 text-red-700 border-red-200',
    },
    'Orta': {
        hex: '#f97316',
        softBadge: 'bg-orange-100 text-orange-700 border-orange-300',
        solidBadge: 'bg-[#f97316] text-white border-[#f97316]',
        dot: 'bg-[#f97316]',
        text: 'text-orange-600',
        border: 'border-orange-500',
        cardLight: 'bg-orange-50 text-orange-700 border-orange-200',
    },
    'Düşük': {
        hex: '#facc15',
        softBadge: 'bg-yellow-100 text-yellow-800 border-yellow-300',
        solidBadge: 'bg-[#facc15] text-slate-900 border-[#facc15]',
        dot: 'bg-[#facc15]',
        text: 'text-yellow-700',
        border: 'border-yellow-400',
        cardLight: 'bg-yellow-50 text-yellow-800 border-yellow-200',
    },
};

export function normalizeRiskLevel(value?: string | null): RiskLevel | null {
    if (!value) return null;
    const raw = String(value).trim();
    if (!raw) return null;

    const clean = raw
        .replace(/d.s.k/gi, 'dusuk')
        .replace(/y.ksek/gi, 'yuksek')
        .toLocaleLowerCase('tr-TR')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ı/g, 'i');

    if (clean.includes('kritik') || clean.includes('critical') || clean.includes('cok yuksek')) {
        return 'Kritik';
    }
    if (clean.includes('yuksek') || clean.includes('high') || clean === 'onemli') {
        return 'Yüksek';
    }
    if (clean.includes('orta') || clean.includes('medium')) {
        return 'Orta';
    }
    if (clean.includes('dusuk') || clean.includes('low')) {
        return 'Düşük';
    }
    if (clean.includes('?')) {
        if (clean.startsWith('y')) return 'Yüksek';
        if (clean.startsWith('d')) return 'Düşük';
    }
    return null;
}

export const getRiskSoftBadgeClass = (risk?: string | null): string => {
    const level = normalizeRiskLevel(risk);
    return level ? RISK_PALETTE[level].softBadge : 'bg-slate-100 text-slate-700 border-slate-200';
};

// Solid Badge arka plan renkleri - tek kaynak
export const getRiskBadgeClass = (risk: string | undefined | null): string => {
    if (!risk) return 'hidden';
    const level = normalizeRiskLevel(risk);
    if (!level) return 'bg-gray-200 text-gray-700 border-gray-300';
    return RISK_PALETTE[level].solidBadge;
};

export const getRiskColorHex = (risk?: string | null): string => {
    const level = normalizeRiskLevel(risk);
    return level ? RISK_PALETTE[level].hex : '#64748b';
};

export const getRiskColor = getRiskColorHex;

// Border renkleri
export const getRiskBorderColor = (risk?: string | null): string => {
    const level = normalizeRiskLevel(risk);
    return level ? RISK_PALETTE[level].border : 'border-gray-300';
};

// Metin renkleri
export const getRiskTextColor = (risk?: string | null): string => {
    const level = normalizeRiskLevel(risk);
    return level ? RISK_PALETTE[level].text : 'text-gray-500';
};

// İndikatör nokta renkleri
export const getRiskDotColor = (risk?: string | null): string => {
    const level = normalizeRiskLevel(risk);
    return level ? RISK_PALETTE[level].dot : 'bg-slate-400';
};

// Hafif zeminli kart/etiket renkleri
export const getRiskCardLightClass = (risk?: string | null): string => {
    const level = normalizeRiskLevel(risk);
    return level ? RISK_PALETTE[level].cardLight : 'bg-gray-50 text-gray-700 border-gray-200';
};

// Skor bazlı renkler
export const getRiskScoreColor = (score: number): string => {
    if (score >= 85) return 'text-[#7f1d1d] bg-[#7f1d1d]/10';
    if (score >= 65) return 'text-[#dc2626] bg-[#dc2626]/10';
    if (score >= 40) return 'text-[#f97316] bg-[#f97316]/10';
    return 'text-[#854d0e] bg-[#facc15]/20';
};

export const getRiskProgressColor = (score: number): string => {
    if (score >= 85) return 'bg-[#7f1d1d]';
    if (score >= 65) return 'bg-[#dc2626]';
    if (score >= 40) return 'bg-[#f97316]';
    return 'bg-[#facc15]';
};

// Skora göre risk seviyesi belirleme
export const getRiskLevelFromScore = (score: number): RiskLevel => {
    if (score >= 85) return 'Kritik';
    if (score >= 65) return 'Yüksek';
    if (score >= 40) return 'Orta';
    return 'Düşük';
};

// Durum badge renkleri
export const getStatusBadgeClass = (status: string): string => {
    switch (status) {
        case 'Tamamlandı':
        case 'Kapatıldı':
        case 'Onaylandı':
            return 'bg-emerald-100 text-emerald-800';
        case 'Devam Ediyor':
        case 'Açık':
        case 'İnceleniyor':
            return 'bg-blue-100 text-blue-800';
        case 'Beklemede':
        case 'Taslak':
            return 'bg-gray-100 text-gray-800';
        case 'İptal':
        case 'Reddedildi':
            return 'bg-red-100 text-red-800';
        default:
            return 'bg-gray-100 text-gray-800';
    }
};

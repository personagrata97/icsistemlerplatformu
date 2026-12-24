// ============================================================
// RAPOR TÜRLERİ VE ÖNEKLERİ — MERKEZİ
// ============================================================
// Emlak Katılım İç Denetim Metodolojisi Prosedürü uyarınca
// resmi numaralandırmaya tabi raporlar SADECE 3 harfli önek taşır:
// ŞUB-YYYY-NN, SÜR-YYYY-NN, BİS-YYYY-NN, İNC-YYYY-NN,
// SOR-YYYY-NN, İZL-YYYY-NN, DAN-YYYY-NN, BLG-YYYY-NN
// Teftiş Kurulu Faaliyet Raporu ve özet tablolarına prosedür
// gereği harfli sıra kodu (prefix) VERİLMEZ (prefix: null).
// ============================================================

export const REPORT_TYPES: Record<string, { prefix: string | null; label: string; shortLabel: string }> = {
    SUBE_DENETIM: { prefix: 'ŞUB', label: 'Şube Denetim Raporu', shortLabel: 'Şube Denetimi' },
    SUREC_DENETIM: { prefix: 'SÜR', label: 'Süreç Denetim Raporu', shortLabel: 'Süreç Denetimi' },
    BILGI_SISTEMLERI: { prefix: 'BİS', label: 'Bilgi Sistemleri Denetim Raporu', shortLabel: 'Bilgi Sistemleri' },
    INCELEME: { prefix: 'İNC', label: 'İnceleme Raporu', shortLabel: 'İnceleme' },
    SORUSTURMA: { prefix: 'SOR', label: 'Soruşturma Raporu', shortLabel: 'Soruşturma' },
    IZLEME: { prefix: 'İZL', label: 'İzleme Raporu', shortLabel: 'İzleme' },
    DANISMANLIK: { prefix: 'DAN', label: 'Danışmanlık Raporu', shortLabel: 'Danışmanlık' },
    BILGI_NOTU: { prefix: 'BLG', label: 'Bilgi Notu', shortLabel: 'Bilgi Notu' },
    // Prosedürde numara kodu tanımlanmayan yıllık/özet rapor türleri:
    FAALIYET: { prefix: null, label: 'Teftiş Kurulu Faaliyet Raporu', shortLabel: 'Faaliyet Raporu' },
    DENETIM_KOMITESI: { prefix: null, label: 'Denetim Komitesi Sunumu', shortLabel: 'DK Sunumu' },
    YONETIM_KURULU: { prefix: null, label: 'Yönetim Kurulu Raporu', shortLabel: 'YK Raporu' },
    BULGU_OZETI: { prefix: null, label: 'Bulgu Özeti Raporu', shortLabel: 'Bulgu Özeti' },
    BULGU_YASLANDIRMA: { prefix: null, label: 'Bulgu Yaşlandırma Raporu', shortLabel: 'Yaşlandırma' },
    RISK_DEGERLENDIRME: { prefix: null, label: 'Risk Değerlendirme Raporu', shortLabel: 'Risk Değerlendirme' },
    PLAN_ILERLEME: { prefix: null, label: 'Denetim Planı Gerçekleşme Raporu', shortLabel: 'Plan Gerçekleşme' },
};

export function syncReportTypesFromGovernance(rules?: Array<{ key: string; prefix: string | null; label: string; shortLabel: string }>) {
    if (!Array.isArray(rules) || rules.length === 0) return;
    for (const k of Object.keys(REPORT_TYPES)) delete REPORT_TYPES[k];
    for (const r of rules) {
        REPORT_TYPES[r.key] = { prefix: r.prefix, label: r.label, shortLabel: r.shortLabel };
    }
}

export type ReportTypeKey = keyof typeof REPORT_TYPES;

const PREFIX_ALIASES: Record<string, string> = {
    'BN': 'BLG',
    'SD': 'SÜR',
    'İS': 'İNC',
    'IS': 'İNC',
    'İS/D': 'SOR',
    'IS/D': 'SOR',
};

/**
 * Prosedüre Uygun Standart Rapor Numarası Üretici
 * Sadece prosedürde tanımlı 3 harfli resmi önekler için numara üretir.
 * Format: [3 HARFLİ ÖNEK]-[YIL]-[SIRA (en az 2 hane)]
 * Örnek: ŞUB-2026-01, SÜR-2026-01, BLG-2026-01, İNC-2026-01
 */
export function generateReportNumber(prefix: string | null, sequenceNumber: number, year?: number): string {
    if (!prefix || !prefix.trim()) {
        throw new Error('Prosedür uyarınca numara kodu tanımlanmamış rapor türü için otomatik rapor numarası üretilemez.');
    }
    const y = year || new Date().getFullYear();
    const cleanPrefix = (PREFIX_ALIASES[prefix] || prefix).toUpperCase();
    const paddedSeq = String(sequenceNumber).padStart(2, '0');
    return `${cleanPrefix}-${y}-${paddedSeq}`;
}

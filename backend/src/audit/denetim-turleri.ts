/** Denetim türleri ve denetim numarasının ön eki. frontend/lib/denetim-turleri.ts ile aynı tutulur. */
export const DENETIM_TURU_ONEKI: Record<string, string> = {
    'Süreç Denetimi': 'SÜR',
    'Şube Denetimi': 'ŞUB',
    'Birim Denetimi': 'BİR',
    'Bilgi Teknolojileri Denetimi': 'BT',
    'Uyum Denetimi': 'UYM',
    'Danışmanlık Denetimi': 'DAN',
    'Takip Denetimi': 'TAK',
    'Soruşturma': 'SOR',
    'İnceleme': 'İNC',
};
export const DENETIM_TURLERI = Object.keys(DENETIM_TURU_ONEKI);

/** Denetim türleri ve denetim numarasının ilk kısaltması; sonradan Ayarlar'dan değişir. frontend/lib/denetim-turleri.ts ile aynı tutulur. */
export const DENETIM_TURU_ONEKI: Record<string, string> = {
    'Süreç Denetimi': 'SÜR',
    'Şube Denetimi': 'ŞUB',
    'Birim Denetimi': 'BİR',
    'Bilgi Teknolojileri Denetimi': 'BİS',
    'Uyum Denetimi': 'UYM',
    'Danışmanlık Denetimi': 'DAN',
    'Takip Denetimi': 'İZL',
    'Soruşturma': 'SOR',
    'İnceleme': 'İNC',
};
export const DENETIM_TURLERI = Object.keys(DENETIM_TURU_ONEKI);

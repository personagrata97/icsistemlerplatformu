/** İç kontrol kayıtlarının sabitleri. frontend/lib/kontrol-sabitleri.ts ile aynı tutulur. */
export const KONTROL_TURLERI = ['Önleyici', 'Tespit Edici', 'Düzeltici'];
export const UYGULAMA_BICIMLERI = ['Elle', 'Yarı Otomatik', 'Otomatik'];
export const SIKLIKLAR = ['Sürekli', 'Günlük', 'Haftalık', 'Aylık', 'Üç Aylık', 'Altı Aylık', 'Yıllık', 'Gerektiğinde'];
export const BILESENLER = ['Kontrol Ortamı', 'Risk Değerlendirmesi', 'Kontrol Faaliyetleri', 'Bilgi ve İletişim', 'İzleme Faaliyetleri'];
/** Kontrolün kaç ayda bir test edileceği */
export const TEST_ARALIKLARI = [3, 6, 12, 24, 36];
export const TEST_YONTEMLERI = ['Belge İncelemesi', 'Yeniden Uygulama', 'Gözlem', 'Görüşme', 'Sistem Sorgusu'];
export const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];

export const SONUC = { ETKIN: 'ETKIN', KISMEN: 'KISMEN_ETKIN', ETKIN_DEGIL: 'ETKIN_DEGIL' } as const;
export const SONUC_ADI: Record<string, string> = { ETKIN: 'Etkin', KISMEN_ETKIN: 'Kısmen Etkin', ETKIN_DEGIL: 'Etkin Değil' };
export const TEST_TURU = { TASARIM: 'TASARIM', ISLEYIS: 'ISLEYIS' } as const;
export const TEST_TURU_ADI: Record<string, string> = { TASARIM: 'Tasarım', ISLEYIS: 'İşleyiş' };

export const AKTIF = 'Aktif', PASIF = 'Pasif';

export function ayEkle(tarih: Date, ay: number): Date {
    const d = new Date(tarih);
    const gun = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + ay);
    // 31 Ocak'tan bir ay sonrası, şubatın son günüdür.
    d.setUTCDate(Math.min(gun, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
    return d;
}

export const kisi = { select: { id: true, displayName: true, title: true } };
export const kontrolOzeti = { select: { id: true, code: true, title: true, department: true } };
export const bol = (x?: string) => (x ?? '').split(',').filter(Boolean);

/** Olasılık ve etki puanından (1-5) riskin seviyesi */
export const riskSeviyesi = (olasilik?: number | null, etki?: number | null) => {
    if (!olasilik || !etki) return null;
    const puan = olasilik * etki;
    return puan >= 20 ? 'Kritik' : puan >= 15 ? 'Yüksek' : puan >= 10 ? 'Orta' : 'Düşük';
};

/** backend/src/control/kontrol.ts ve *-akisi.ts ile aynı tutulur; aynılığı kontrol-sabitleri.spec.ts denetler. */
export const KONTROL_TURLERI = ['Önleyici', 'Tespit Edici', 'Düzeltici'];
export const UYGULAMA_BICIMLERI = ['Elle', 'Yarı Otomatik', 'Otomatik'];
export const SIKLIKLAR = ['Sürekli', 'Günlük', 'Haftalık', 'Aylık', 'Üç Aylık', 'Altı Aylık', 'Yıllık', 'Gerektiğinde'];
export const BILESENLER = ['Kontrol Ortamı', 'Risk Değerlendirmesi', 'Kontrol Faaliyetleri', 'Bilgi ve İletişim', 'İzleme Faaliyetleri'];
export const TEST_ARALIKLARI = [3, 6, 12, 24, 36];
export const TEST_YONTEMLERI = ['Belge İncelemesi', 'Yeniden Uygulama', 'Gözlem', 'Görüşme', 'Sistem Sorgusu'];
export const SONUC_ADI: Record<string, string> = { ETKIN: 'Etkin', KISMEN_ETKIN: 'Kısmen Etkin', ETKIN_DEGIL: 'Etkin Değil' };
export const TEST_TURU_ADI: Record<string, string> = { TASARIM: 'Tasarım', ISLEYIS: 'İşleyiş' };
export const TEST_ADI: Record<string, string> = { TASLAK: 'Taslak', ONAYDA: 'Onay Bekliyor', IADE: 'İade Edildi', ONAYLANDI: 'Onaylandı' };
export const EKSIKLIK_ADI: Record<string, string> = {
    TASLAK: 'Taslak', BIRIMDE: 'Birim Yanıtı Bekleniyor', YANITLANDI: 'Birim Yanıtladı', UST_YONETIMDE: 'Üst Yönetim Kararında', AKSIYONDA: 'Aksiyon Sürüyor', KAPANDI: 'Kapandı', IPTAL: 'Geri Çekildi',
};
export const EKSIKLIK_BITTI = ['KAPANDI', 'IPTAL'];
export const DEGERLENDIRME_ADI: Record<string, string> = { BIRIMDE: 'Birimde', YANITLANDI: 'Onay Bekliyor', ONAYLANDI: 'Onaylandı', IPTAL: 'İptal Edildi' };

export const KONTROL_DURUMU: Record<string, string> = { Aktif: 'Yürürlükte', Pasif: 'Yürürlükten Kaldırıldı' };
/** Kontrol listesinin test süzgeci */
export const TEST_DURUMU: Record<string, string> = {
    GECIKEN: 'Test tarihi geçenler', YAKLASAN: '30 gün içinde test edilecekler', HIC: 'Hiç test edilmeyenler', ETKIN: 'Etkin bulunanlar', KISMEN_ETKIN: 'Kısmen etkin bulunanlar', ETKIN_DEGIL: 'Etkin bulunmayanlar',
};
export const EKSIKLIK_GECIKMESI: Record<string, string> = { YANIT: 'Yanıtı gecikenler', AKSIYON: 'Aksiyonu gecikenler' };
/** Olasılık ve etki puanlarının adları */
export const PUAN_ADI = ['Çok Düşük', 'Düşük', 'Orta', 'Yüksek', 'Çok Yüksek'];
export const PUANLAR = PUAN_ADI.map((ad, i) => ({ value: String(i + 1), label: `${i + 1} - ${ad}` }));

export const aralikAdi = (ay: number) => (ay % 12 ? `${ay} ayda bir` : ay === 12 ? 'Yılda bir' : `${ay / 12} yılda bir`);

export const riskSeviyesi = (olasilik: number, etki: number): 'Kritik' | 'Yüksek' | 'Orta' | 'Düşük' => {
    const puan = olasilik * etki;
    return puan >= 20 ? 'Kritik' : puan >= 15 ? 'Yüksek' : puan >= 10 ? 'Orta' : 'Düşük';
};

/**
 * Renk anlam taşır ve yalnızca buradan seçilir. Kart, etiket, uyarı kutusu ve çubuklar aynı tabloyu kullanır.
 *
 *   danger   kırmızı  limit aşıldı, gecikti, reddedildi, hata
 *   warning  turuncu  bekliyor, süresi yaklaşıyor, dikkat istiyor
 *   success  yeşil    tamamlandı, uygun, yürürlükte
 *   info     mavi     süren iş, bilgi, iyi ya da kötü denemeyecek sayı
 *   neutral  gri      taslak, iptal, veri yok
 *
 * Risk seviyelerinin (Kritik, Yüksek, Orta, Düşük) kendi ölçeği vardır: lib/risk-colors.ts
 */
export type Anlam = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export interface AnlamRenkleri {
    /** Etiket: açık zemin, koyu yazı */ etiket: string;
    /** Kart ve kutu zemini */ zemin: string;
    kenar: string;
    /** Simge kutusu */ simge: string;
    yazi: string;
    /** Çubuk ve nokta */ dolu: string;
    halka: string;
    secili: string;
}

export const ANLAM: Record<Anlam, AnlamRenkleri> = {
    info: { etiket: 'bg-blue-50 text-blue-700 border-blue-200', zemin: 'bg-blue-50', kenar: 'border-blue-100', simge: 'bg-blue-100 text-blue-600', yazi: 'text-blue-700', dolu: 'bg-blue-500', halka: 'hover:ring-2 hover:ring-blue-500', secili: 'ring-2 ring-blue-500' },
    success: { etiket: 'bg-emerald-50 text-emerald-700 border-emerald-200', zemin: 'bg-emerald-50', kenar: 'border-emerald-100', simge: 'bg-emerald-100 text-emerald-600', yazi: 'text-emerald-700', dolu: 'bg-emerald-500', halka: 'hover:ring-2 hover:ring-emerald-500', secili: 'ring-2 ring-emerald-500' },
    warning: { etiket: 'bg-amber-50 text-amber-700 border-amber-200', zemin: 'bg-amber-50', kenar: 'border-amber-100', simge: 'bg-amber-100 text-amber-600', yazi: 'text-amber-700', dolu: 'bg-amber-500', halka: 'hover:ring-2 hover:ring-amber-500', secili: 'ring-2 ring-amber-500' },
    danger: { etiket: 'bg-red-50 text-red-700 border-red-200', zemin: 'bg-red-50', kenar: 'border-red-100', simge: 'bg-red-100 text-red-600', yazi: 'text-red-700', dolu: 'bg-red-500', halka: 'hover:ring-2 hover:ring-red-500', secili: 'ring-2 ring-red-500' },
    neutral: { etiket: 'bg-slate-100 text-slate-600 border-slate-200', zemin: 'bg-slate-50', kenar: 'border-slate-200', simge: 'bg-slate-100 text-slate-600', yazi: 'text-slate-600', dolu: 'bg-slate-400', halka: 'hover:ring-2 hover:ring-slate-400', secili: 'ring-2 ring-slate-400' },
};

/** Belgelerdeki kopyası: backend/src/common/belge/durumlar.ts */
export const DURUMLAR: Record<Exclude<Anlam, 'neutral'>, string[]> = {
    success: ['Geçerli', 'Tamamlandı', 'Sonuçlandı', 'Kapalı', 'Kapandı', 'Kapatıldı', 'Denetim Esnasında Giderildi', 'Onaylandı', 'Mutabık', 'Uzlaşıldı', 'Uygun', 'Başarılı', 'Aktif', 'Limit İçinde', 'Olumlu', 'Güçlü', 'Etkin', 'Doğrulandı', 'Güncel', 'Komiteye Sunuldu', 'İmzalandı', 'Yürürlükte', 'Bildirildi', 'Güvenilebilir', 'Belge Alındı'],
    warning: ['Yanıt Bekliyor', 'Katılım Bekliyor', 'Katılım Onayında', 'Beyan Vermedi', 'İmza Bekliyor', 'Beyan Bekliyor', 'Sonuç Onayında', 'Mutabakata Gönderildi', 'Uyuşmazlık', 'Beklemede', 'Bekliyor', 'Onay Bekliyor', 'Kontrol Bekliyor', 'İnceleme Bekliyor', 'Doğrulama Bekliyor', 'Revizyon Bekliyor', 'Revizyon', 'Revizyon Gerekli', 'Revizyon İstendi', 'Revize İste', 'Birim Yanıtı Bekleniyor', 'Gözetim Onayında', 'Müdür Onayında', 'Yönetici Onayında', 'Risk Yönetimi Görüşünde', 'Birimde Düzeltiliyor', 'Sona Erdi', 'Gözetim Kontrolünde', 'Kanıt İncelemede', 'Kısmen Mutabık', 'Kısmen Başarılı', 'Kısmen Etkin', 'Koşullu', 'Erken Uyarı', 'Uyarı', 'Takip', 'Kapalı (Mutabık Değil)', 'Değerlendirme Bekliyor', 'Yenilenmeli', 'İade Edildi', 'Birimde', 'Üst Yönetim Kararında', 'Karar Bekliyor', 'Bildirime Hazır', 'Koşullu güvenilebilir', 'İncelenemedi', 'Bilgisi eksik', 'Belge Bekleniyor'],
    danger: ['Görev Alamaz', 'Tarihi Çakışıyor', 'Çıkar Çatışması', 'Red', 'Reddedildi', 'Reddedilen', 'Durduruldu', 'Geri Çevrildi', 'Başarısız', 'Bulgu Oluştu', 'Takipte', 'Takip / NPL', 'Silinme Onayı Bekliyor', 'Gecikmiş', 'Tarihi Geçmiş', 'İhlal', 'Limit Aşımı', 'Limit Aşıldı', 'Olumsuz', 'Zayıf', 'Etkin Değil', 'Hata', 'Yüksek Benzerlik', 'Eşleşme Doğrulandı', 'Yüklenmedi', 'Kilitli', 'Gönderilemedi', 'Aykırı', 'Güvenilemez', 'Bulguya Dönüştürüldü', 'Belge Alınamadı'],
    info: ['Yeni', 'Risk Kabul Edildi', 'Açık', 'Aksiyonda', 'Devam Ediyor', 'Devam', 'İnceleniyor', 'Gönderildi', 'Gözden Geçirme', 'Gözden Geçirildi', 'Tebliğe Hazır', 'Tebliğ Edildi', 'Takip Ediliyor', 'Birim Yanıtladı', 'Aksiyon Sürüyor', 'Bulgu Açıldı', 'Bilgi', 'Yıllık Plan', 'Bildirim Hazırlanıyor', 'Yürürlüğe Girecek', 'Değiştirildi'],
};
const kucuk = (s: string) => s.trim().toLocaleLowerCase('tr-TR');
const DURUM_ANLAMI = new Map(Object.entries(DURUMLAR).flatMap(([anlam, adlar]) => adlar.map(ad => [kucuk(ad), anlam as Anlam] as const)));

/** Durum adının anlamı. Listede olmayan durum (Taslak, Planlandı, İptal, Silindi...) gridir. */
export const durumAnlami = (durum?: string | null): Anlam => (durum && DURUM_ANLAMI.get(kucuk(durum))) || 'neutral';

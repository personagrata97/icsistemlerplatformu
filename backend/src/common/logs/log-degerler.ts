/**
 * Yalnızca kendi alanında anlamı olan kodların ekrandaki karşılığı. Aynı kod başka alanda başka şey anlatabildiği için
 * DEGER_ADLARI'nda değil burada tutulur. Kaynağındaki adlarla aynı kaldığını log-catalog.spec.ts denetler.
 */
export const ALAN_DEGERLERI: Record<string, Record<string, string>> = {
    verilmemeNedeni: {
        YOK: 'Birimimizde böyle bir belge hazırlanmıyor', BASKA_BIRIM: 'Belge başka bir birimde', BULUNAMADI: 'Belge hazırlanmış ama bulunamıyor', DIGER: 'Diğer',
    },
    type: {
        ASSIGNMENT_LETTER: 'Denetim Görevlendirme Yazısı', OPENING_SCOPE_LETTER: 'Denetim Başlangıç Yazısı', NOTIFICATION: 'Denetim Başlangıç Yazısı',
        DRAFT_REPORT: 'Taslak Rapor Yazısı', FINAL_REPORT: 'Kesin Rapor Yazısı', OTHER: 'Diğer',
        OPENING: 'Açılış Toplantısı', INTERIM: 'Ara Toplantı', CLOSING: 'Kapanış Toplantısı',
        FAALIYET: 'Faaliyet Raporu', YONETIM_KURULU: 'Yönetim Kurulu Raporu', DENETIM_KOMITESI: 'Denetim Komitesi Raporu', BULGU_OZETI: 'Bulgu Özeti Raporu',
        BILGI_SISTEMLERI_DONEM: 'Bilgi Sistemleri Denetimleri Raporu', PLAN_ILERLEME: 'Denetim Planı Gerçekleşme Raporu',
        BULGU_YASLANDIRMA: 'Bulgu Yaşlandırma Raporu', RISK_DEGERLENDIRME: 'Risk Değerlendirme Raporu',
    },
    category: {
        MEVZUAT: 'Mevzuat', DIGER_BIRIMLER: 'Diğer Birimler', TEFTIS_KURULU: 'Teftiş Kurulu', TEMPLATES: 'Teftiş Kurulu Şablonları',
        IC_KONTROL: 'İç Kontrol ve Uyum', IC_KONTROL_SABLON: 'İç Kontrol ve Uyum Şablonları', IC_KONTROL_RAPOR: 'İç Kontrol Raporu',
        RISK_YONETIMI: 'Risk Yönetimi', RISK_SABLON: 'Risk Yönetimi Şablonları', MASAK_UYUM: 'MASAK Uyum', MASAK_SABLON: 'MASAK Uyum Şablonları',
    },
    kpi_kodu: {
        LCR: 'Likidite Yeterlilik Oranı',
        TESLIMAT_YUKUMLULUGU: '30 Günlük Teslimat Yükümlülüğü',
        TESLIMAT_BASKI: '12 Aylık Teslimat Baskısı',
        NPL: 'Takipteki Alacak Oranı',
        IPTAL_ORANI: 'Aylık İptal Oranı',
        OZKAYNAK_YETERLILIK: 'Öz Kaynak Yeterlilik Oranı',
        FINANSMAN_LIMITI: 'Toplam Finansman Oranı',
        MALI_YUKUMLULUK_OZKAYNAK: 'Mali Yükümlülüklerin Öz Kaynağa Oranı',
        KONSANTRASYON_BOLGE: 'Bölge Yoğunlaşması',
        KONSANTRASYON_VADE: 'Vade Yoğunlaşması',
        KONSANTRASYON_TUZEL: 'Tüzel Kişi Payı',
        KONSANTRASYON_TEKIL_MUSTERI: 'Tek Müşteri Yoğunlaşması',
        KONSANTRASYON_RISK_GRUBU: 'Risk Grubu Yoğunlaşması',
        VADE_SINIRI_MEVZUAT_UYUM: 'Azami Vadeyi Aşan Sözleşmeler',
        CEKILISLI_GRUP_DOLULUK_ORANI: 'En Düşük Çekiliş Grubu Doluluğu',
        DPD_DAGILIM: 'Gecikme Dağılımı',
    },
    kaynakTuru: { RISK_UYARISI: 'Risk uyarısı', KONTROL_EKSIKLIGI: 'Kontrol eksikliği' },
    birim: { PUAN: 'Puan', GUN: 'Gün', IS_GUNU: 'İş günü', AY: 'Ay', ADET: 'Adet', TL: 'TL', YUZDE: 'Yüzde', METIN: 'Metin', EVET_HAYIR: 'Açık ya da kapalı' },
    kapsam: { KURUM: 'Kurum Bilgileri', DENETIM: 'Denetim Kuralları' },
    kaynak: { ESLESME: 'Yaptırım eşleşmesi', YAPTIRIM: 'Yaptırım eşleşmesi', INCELEME: 'Müşteri incelemesi', SENARYO: 'Tarama', IC_BILDIRIM: 'Çalışan bildirimi', ELLE: 'Elle açıldı' },
    neden: {
        YUKSEK_RISK: 'Yüksek risk puanı', KAMU_GOREVI: 'Kamusal nüfuz sahibi', OLUMSUZ_HABER: 'Olumsuz haber', BELGE: 'Tutarsız bilgi ya da belge',
        DONEMLIK: 'Dönemlik inceleme', DIGER: 'Diğer',
    },
};

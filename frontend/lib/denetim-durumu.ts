/** İçeriği artık değişmeyen denetimler: bulgu, belge, ekip ve yazışma eklenemez. backend/src/audit/denetim-durumu.ts ile aynı tutulur. */
const KAPALI_DURUMLAR = ['Tamamlandı', 'Raporlandı', 'Kapalı', 'Kapatıldı', 'İptal', 'İptal Edildi'];

export const denetimKapali = (durum?: string | null) => KAPALI_DURUMLAR.includes(durum ?? '');

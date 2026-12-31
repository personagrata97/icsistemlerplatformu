/** Denetim durumları. Durum adı kullanan her yer buradan okur; backend/src/audit/denetim-durumu.ts ile aynı tutulur. */
export const DENETIM = {
    TASLAK: 'Taslak',
    PLANLANDI: 'Planlandı',
    SAHADA: 'Devam Ediyor',
    INCELEMEDE: 'Gözden Geçirme',
    MUDURDE: 'Müdür Onayında',
    TAMAMLANDI: 'Tamamlandı',
    IPTAL: 'İptal Edildi',
    SILME_ONAYINDA: 'Silinme Onayı Bekliyor',
    SILINDI: 'Silindi',
} as const;

/** Planlanmış ya da devam eden, henüz sonuçlanmamış denetimler */
export const DENETIM_ETKIN: string[] = [DENETIM.PLANLANDI, DENETIM.SAHADA, DENETIM.INCELEMEDE, DENETIM.MUDURDE];

/** İçeriği artık değişmeyen denetimler: bulgu, belge, ekip ve yazışma eklenemez. */
export const denetimKapali = (durum?: string | null) => durum === DENETIM.TAMAMLANDI || durum === DENETIM.IPTAL;

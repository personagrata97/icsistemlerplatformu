export const YAZI_TURLERI: Record<string, string> = {
    ASSIGNMENT_LETTER: 'Denetim Görevlendirme Yazısı',
    OPENING_SCOPE_LETTER: 'Denetim Başlangıç Yazısı',
    DRAFT_REPORT: 'Taslak Rapor Yazısı',
    FINAL_REPORT: 'Kesin Rapor Yazısı',
    OTHER: 'Diğer',
};
/** Eski kayıtlardaki tür adı da karşılanır. */
export const yaziTuruAdi = (tur: string): string => YAZI_TURLERI[tur === 'NOTIFICATION' ? 'OPENING_SCOPE_LETTER' : tur] ?? tur;

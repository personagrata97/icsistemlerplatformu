import { belgeKaydet } from '../common/belge/belge-kaydi';
import { tarihSaatYaz } from '../common/tarih';

export const FORM_ADI = 'Bağımsızlık Beyanı';

/** Formda ve pencerede aynı sırayla yazan çıkar çatışması nedenleri. Ekrandaki karşılığı lib/beyan-api.ts dosyasındadır. */
export const CATISMA_NEDENLERI = {
    hasFinancialLink: 'Birimle ya da çalışanlarıyla mali veya ticari ilişkim var',
    hasFamilyLink: 'Birimde eşim, akrabam ya da yakınım çalışıyor',
    hasPreviousRole: 'Birimde görev yaptım',
    hasOtherIssue: 'Tarafsızlığımı etkileyebilecek başka bir durum var',
} as const;
export type CatismaNedeni = keyof typeof CATISMA_NEDENLERI;
export const NEDENLER = Object.keys(CATISMA_NEDENLERI) as CatismaNedeni[];

export interface BeyanFormu {
    kisi: { displayName: string; title: string | null; registerNumber: string | null; department: string | null };
    kapsam: string; tarih: Date; metin: string; nedenler: CatismaNedeni[]; birimler: string[]; aciklama: string | null; oncekiTarih: Date | null;
}

/** Beyan verildiği andaki metni ve yanıtlarıyla saklanır. Metin sonradan değişse de verilen beyan değişmez. */
export function beyanFormu(f: BeyanFormu, birim: string): string {
    const { yazici: b, metin } = belgeKaydet({ ad: FORM_ADI, kayit: [f.kisi.displayName, f.kapsam].join(' · '), birim });
    b.belgeBasligi(f.kapsam, FORM_ADI);
    b.bilgi([
        ['Beyan Sahibi', f.kisi.displayName], ['Ünvan', f.kisi.title], ['Sicil No', f.kisi.registerNumber],
        ['Birim', f.kisi.department], ['Beyan Tarihi', tarihSaatYaz(f.tarih)], ['Çıkar Çatışması', f.nedenler.length ? 'Bildirildi' : 'Yok', f.nedenler.length ? 'turuncu' : 'yesil'],
        ...(f.oncekiTarih ? [['Yerine Geçtiği Beyan', tarihSaatYaz(f.oncekiTarih)] as [string, string]] : []),
    ], { sutun: 3 });
    if (f.nedenler.length) {
        b.baslik('Bildirilen Çıkar Çatışması');
        b.alanlar([['Neden', f.nedenler.map(n => `${CATISMA_NEDENLERI[n]}.`).join('\n')], ['İlgili Birimler', f.birimler.join(', ')], ['Açıklama', f.aciklama]]);
    }
    b.baslik('Beyan');
    if (f.nedenler.length) b.paragraf('Yukarıda bildirdiğim durum dışında:');
    b.paragraf(f.metin);
    return metin();
}

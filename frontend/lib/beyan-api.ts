import { cagir } from './cagir';

export const BEYAN = { GECERLI: 'Geçerli', ONAYDA: 'Onay Bekliyor', INCELEMEDE: 'İnceleme Bekliyor', GOREV_ALAMAZ: 'Görev Alamaz', YENILENDI: 'Yenilendi' } as const;
export const BEKLEYEN_BEYAN: string[] = [BEYAN.ONAYDA, BEYAN.INCELEMEDE];
/** Sunucudaki karşılığı backend/src/audit/beyan-formu.ts dosyasındadır, ikisi aynı olmalıdır (independence.service.spec). */
export const CATISMA_NEDENLERI = {
    hasFinancialLink: 'Birimle ya da çalışanlarıyla mali veya ticari ilişkim var',
    hasFamilyLink: 'Birimde eşim, akrabam ya da yakınım çalışıyor',
    hasPreviousRole: 'Birimde görev yaptım',
    hasOtherIssue: 'Tarafsızlığımı etkileyebilecek başka bir durum var',
};
export type CatismaNedeni = keyof typeof CATISMA_NEDENLERI;
export const NEDENLER = Object.keys(CATISMA_NEDENLERI) as CatismaNedeni[];

type Denetim = { id: string; auditCode: string | null; title: string };
export type BeyanSahibi = { id: string; displayName: string; title: string | null; photoUrl: string | null };
export interface Beyan extends Record<CatismaNedeni, boolean> {
    id: string; userId: string; year: number; declarationType: string; status: string; hasConflict: boolean; birimler: string[]; conflictDetails: string | null;
    reviewNotes: string | null; reviewedAt: string | null; createdAt: string; audit: Denetim | null;
}
export interface Beyanim extends Beyan { yenilenebilir: boolean }
export interface EkipBeyani extends Beyan { user: BeyanSahibi }
export interface BeyanAyrinti extends EkipBeyani {
    onceki: Beyan | null; belgeVar: boolean; inceleyen: string | null; gorevler: (Denetim & { status: string })[]; kararVerebilir: boolean;
    /** Beyanı sahibinden başka inceleyecek kimse yok */
    inceleyenYok: boolean;
}
/** engel: denetim kayıtları tümüyle kapalıysa nedeni ('YOK' beyan verilmemiş demektir), yalnızca bir birim kapalıysa null */
export interface BeyanDurumu { yil: number; gerekli: boolean; durum: string | null; engel: string | null; not: string | null }
export interface Beyanlarim extends BeyanDurumu { verebilir: boolean; metinler: { yillik: string; denetim: string }; beyanlar: Beyanim[] }
export type BeyanGirisi = Partial<Record<CatismaNedeni, boolean>> & { auditId?: string; birimler?: string[]; aciklama?: string; sifre: string };

export const beyanKapsami = (b: Pick<Beyan, 'audit' | 'year'>) => (b.audit ? [b.audit.auditCode, b.audit.title].filter(Boolean).join(' ') : `${b.year} yılı`);

const YOL = 'audit/independence';
export const beyanApi = {
    benim: () => cagir<Beyanlarim>(`${YOL}/my`, 'Beyanlarınız okunamadı.'),
    durumum: () => cagir<BeyanDurumu>(`${YOL}/my/status`, 'Beyan durumunuz okunamadı.'),
    yilin: (yil: number) => cagir<{ yil: number; beyanlar: EkipBeyani[]; vermeyenler: BeyanSahibi[] }>(`${YOL}?yil=${yil}`, 'Beyanlar okunamadı.'),
    oku: (id: string) => cagir<BeyanAyrinti>(`${YOL}/${id}`, 'Beyan okunamadı.'),
    ver: (beyan: BeyanGirisi) => cagir<{ id: string; status: string }>(YOL, 'Beyan kaydedilemedi.', 'POST', beyan),
    karar: (id: string, karar: 'GOREV_ALABILIR' | 'GOREV_ALAMAZ', gerekce: string) => cagir(`${YOL}/${id}/karar`, 'Karar kaydedilemedi.', 'POST', { karar, gerekce }),
};

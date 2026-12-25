import type { Prisma } from '@prisma/client';

type Birim = [kod: string, ad: string, tur: string, ustKod: string | null, moduller?: string];
/** Tasarruf finansman şirketi için örnek organizasyon yapısı; üst birim listede altından önce gelir. */
export const ORNEK_BIRIMLER: Birim[] = [
    ['YK', 'Yönetim Kurulu', 'Kurul', null],
    ['TEFTİŞ', 'Teftiş Kurulu Müdürlüğü', 'Müdürlük', 'YK', 'audit'],
    ['İÇ-KONTROL', 'İç Kontrol ve Uyum Müdürlüğü', 'Müdürlük', 'YK', 'control'],
    ['İÇ-KONTROL-BRM', 'İç Kontrol Birimi', 'Birim', 'İÇ-KONTROL'],
    ['UYUM', 'Uyum Birimi', 'Birim', 'İÇ-KONTROL', 'sanction'],
    ['RİSK', 'Risk Yönetimi Müdürlüğü', 'Müdürlük', 'YK', 'risk'],
    ['GM', 'Genel Müdürlük', 'Genel Müdürlük', null],
    ['HAZİNE-GMY', 'Hazine ve Mali İşler Genel Müdür Yardımcılığı', 'Genel Müdür Yardımcılığı', 'GM'],
    ['MALİ-DİR', 'Mali İşler Direktörlüğü', 'Direktörlük', 'HAZİNE-GMY'],
    ['MUHASEBE-SRV', 'Muhasebe Servisi', 'Servis', 'MALİ-DİR'],
    ['BÜTÇE-SRV', 'Bütçe ve Raporlama Servisi', 'Servis', 'MALİ-DİR'],
    ['FİNANS-SRV', 'Finans Servisi', 'Servis', 'MALİ-DİR'],
    ['DESTEK-SRV', 'Destek Hizmetleri Servisi', 'Servis', 'MALİ-DİR'],
    ['OPS-GMY', 'Operasyon Genel Müdür Yardımcılığı', 'Genel Müdür Yardımcılığı', 'GM'],
    ['OPS-DİR', 'Operasyon Direktörlüğü', 'Direktörlük', 'OPS-GMY'],
    ['OPS-SRV', 'Operasyon Servisi', 'Servis', 'OPS-DİR'],
    ['TAHSİSAT-SRV', 'Tahsisat Servisi', 'Servis', 'OPS-DİR'],
    ['SATIŞ-GMY', 'Satış ve Pazarlama Genel Müdür Yardımcılığı', 'Genel Müdür Yardımcılığı', 'GM'],
    ['SATIŞ-DİR', 'Satış ve Pazarlama Direktörlüğü', 'Direktörlük', 'SATIŞ-GMY'],
    ['SATIŞ-MÜD', 'Satış ve Pazarlama Müdürlüğü', 'Müdürlük', 'SATIŞ-DİR'],
    ['ŞUBELER', 'Şubeler', 'Birim', 'SATIŞ-MÜD'],
    ['SATIŞ-SRV', 'Satış Servisi', 'Servis', 'SATIŞ-MÜD'],
    ['CRM-SRV', 'CRM ve Performans Servisi', 'Servis', 'SATIŞ-MÜD'],
    ['BT-MÜD', 'Bilgi Teknolojileri Müdürlüğü', 'Müdürlük', 'GM'],
    ['BT-SRV', 'Bilgi Teknolojileri Servisi', 'Servis', 'BT-MÜD'],
];

/** Modüllerin ünvanları, en alt kademeden yukarı doğru */
export const ORNEK_KADRO: Record<string, string[]> = {
    audit: ['Müfettiş Yardımcısı', 'Yetkili Müfettiş Yardımcısı', 'Müfettiş', 'Kıdemli Müfettiş', 'Başmüfettiş', 'Teftiş Kurulu Müdürü'],
    control: ['Denetçi Yardımcısı', 'Yetkili Denetçi Yardımcısı', 'Denetçi', 'Başdenetçi', 'İç Kontrol Müdürü'],
    risk: ['Risk Yönetimi Uzman Yardımcısı', 'Risk Yönetimi Uzmanı', 'Risk Yönetimi Yönetmen Yardımcısı', 'Risk Yönetimi Yönetmeni', 'Risk Yönetimi Müdürü'],
    sanction: ['Uyum Uzman Yardımcısı', 'Uyum Uzmanı', 'Uyum Görevlisi'],
    genel: ['Uzman Yardımcısı', 'Uzman', 'Yönetmen', 'Müdür', 'Direktör', 'Genel Müdür Yardımcısı'],
};

export async function ornekBirimleriKur(db: Prisma.TransactionClient): Promise<number> {
    const kimlik = new Map<string, string>(), sira = new Map<string, number>();
    for (const [code, name, type, ust, moduller = ''] of ORNEK_BIRIMLER) {
        const sortOrder = (sira.get(ust ?? '') ?? 0) + 1;
        sira.set(ust ?? '', sortOrder);
        kimlik.set(code, (await db.orgUnit.create({ data: { code, name, type, moduller, sortOrder, parentId: ust ? kimlik.get(ust) : null } })).id);
    }
    return ORNEK_BIRIMLER.length;
}

export async function ornekKadroyuKur(db: Prisma.TransactionClient): Promise<number> {
    const data = Object.entries(ORNEK_KADRO).flatMap(([module, adlar]) => adlar.map((name, i) => ({ name, module, cadre: i + 1 })));
    return (await db.jobTitle.createMany({ data })).count;
}

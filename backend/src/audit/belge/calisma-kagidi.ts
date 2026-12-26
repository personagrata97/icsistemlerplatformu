import type { Evidence, Prisma } from '@prisma/client';
import { durumRengi, riskRengi } from '../../common/belge/belge';
import type { BelgeYazici } from '../../common/belge/word';
import { tarihSaatYaz } from '../../common/tarih';
import { riskSeviyesi } from '../../control/kontrol';
import { gorulebilirBulgu } from '../audit-access.util';
import { ADIM } from '../program/program-akisi';
import { aykiri, kanaatAdi, yontemAdi } from './orneklem-belgesi';

export const CALISMA_KAGIDI = 'Çalışma Kâğıdı';
export const KISI = { select: { displayName: true, title: true } } as const;

export const testAdimiIliskileri = (user: any) => ({
    program: { select: { auditId: true, sira: true, baslik: true } }, testedBy: KISI, reviewer: KISI,
    control: { select: { code: true, name: true, description: true, type: true, frequency: true, risk: { select: { name: true, olasilik: true, etki: true, process: { select: { name: true } } } } } },
    sample: { select: { title: true, method: true, status: true, sampleSize: true, populationSize: true, incelenen: true, deviationsFound: true, conclusions: true, testResult: true } },
    findings: { where: { AND: [{ isDeleted: false }, gorulebilirBulgu(user)] }, select: { code: true, title: true, risk: true, status: true } },
}) satisfies Prisma.AuditTestInclude;
export type YazilacakAdim = Prisma.AuditTestGetPayload<{ include: ReturnType<typeof testAdimiIliskileri> }> & {
    /** Ekrandaki numara: programın sırası ve adımın program içindeki yeri */
    no: string;
    kanitlar: (Evidence & { yukleyen: { displayName: string | null } })[];
};

type Kisi = { displayName: string | null; title: string | null } | null;
/** Kimin hangi işi ne zaman yaptığı; yapılmamış iş boş yer olarak değil "Bekliyor" diye yazılır. */
export function onaylariYaz(b: BelgeYazici, satirlar: [is: string, kisi: Kisi, an: Date | null][], altta = false) {
    if (altta) b.altBaslik('Hazırlama ve Onay'); else b.baslik('Hazırlama ve Onay');
    b.tablo({ kolonlar: [{ ad: 'İşlem', hiza: 'left' }, { ad: 'Ad Soyad', hiza: 'left' }, { ad: 'Ünvan', hiza: 'left' }, 'Tarih ve Saat'], satirlar: satirlar.map(([is, k, an]) => (k ? [is, k.displayName, k.title, tarihSaatYaz(an)] : [is, 'Bekliyor', null, null])) });
}

/** Test adımının çalışma kâğıdı bölümleri. Bütün adımların tek dosyasında bölümler alt başlık olur. */
export function testAdiminiYaz(b: BelgeYazici, a: YazilacakAdim, altta = false) {
    const bolum = (ad: string) => (altta ? b.altBaslik(ad) : b.baslik(ad));
    const k = a.control, o = a.sample;
    if (k) {
        bolum('Test Edilen Kontrol');
        b.bilgi([['Kontrol', [k.code, k.name].filter(Boolean).join(' · ')], ['Süreç', k.risk.process.name], ['Risk', k.risk.name], ['Risk Seviyesi', riskSeviyesi(k.risk.olasilik, k.risk.etki), riskRengi(riskSeviyesi(k.risk.olasilik, k.risk.etki))], ['Kontrol Türü', k.type], ['Sıklık', k.frequency]]);
        if (k.description) b.paragraf(k.description);
    }
    if (a.procedure) { bolum('Yapılacak Çalışma'); b.paragraf(a.procedure); }
    if (o) {
        bolum('Örneklem');
        b.bilgi([['Örneklem', o.title], ['Seçim Yöntemi', yontemAdi(o.method)], ['Evrendeki Kayıt', o.populationSize], ['Seçilen Kayıt', o.sampleSize], ['Aykırı Kayıt', aykiri(o)], ['Kanaat', kanaatAdi(o.conclusions)], ['Değerlendirme', o.testResult]]);
    }
    bolum('Yapılan Çalışma ve Sonuç');
    b.bilgi([['Test Sonucu', a.testResult, durumRengi(a.testResult ?? '')], ['Tasarım Etkinliği', a.designEffectiveness, durumRengi(a.designEffectiveness ?? '')], ['İşleyiş Etkinliği', a.operatingEffectiveness, durumRengi(a.operatingEffectiveness ?? '')], ['İncelenen Kayıt', o ? null : a.sampleSize]]);
    b.paragraf(a.conclusion || 'Sonuç henüz yazılmadı.');
    if (a.kanitlar.length) {
        bolum('Kanıtlar');
        b.tablo({ kolonlar: [{ ad: 'Kanıt', hiza: 'left' }, 'Tür', { ad: 'Kaynağı', hiza: 'left' }, { ad: 'Ekleyen', hiza: 'left' }, 'Tarih ve Saat'], satirlar: a.kanitlar.map(x => [[x.ad, x.aciklama], x.kanitTuru, x.kaynagi, x.yukleyen.displayName, tarihSaatYaz(x.createdAt)]) });
    }
    if (a.findings.length) {
        bolum('Yazılan Bulgular');
        b.tablo({ kolonlar: ['Bulgu No', { ad: 'Bulgu', hiza: 'left' }, { ad: 'Risk', etiket: riskRengi }, { ad: 'Durum', etiket: durumRengi }], satirlar: a.findings.map(f => [f.code, f.title, f.risk, f.status]) });
    }
    onaylariYaz(b, [['Çalışmayı Yapan', a.testedBy, a.testDate], ['Onaylayan', a.status === ADIM.ONAYLANDI ? a.reviewer : null, a.reviewedAt]], altta);
}

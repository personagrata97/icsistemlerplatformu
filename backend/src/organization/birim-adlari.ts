import type { Prisma, PrismaClient } from '@prisma/client';
import { DENETIM } from '../audit/denetim-durumu';
import { SONUCLANMIS } from '../audit/finding-workflow';
import { ACIK_TALEP } from '../audit/yazisma/belge-talebi';
import { UYARI_BITTI } from '../alert-system/uyari-akisi';
import { AKTIF } from '../control/kontrol';
import { DEGERLENDIRME } from '../control/degerlendirme-akisi';
import { EKSIKLIK_BITTI } from '../control/eksiklik-akisi';
import { RISK_KABULU, TALEP_SURUYOR } from '../risk-kabulu/risk-kabulu-akisi';

export type Baglanti = PrismaClient | Prisma.TransactionClient;

interface BirimAdiAlani {
    tablo: string;
    alan: string;
    /** Birim kapanınca başka birime devredilecek kayıtlar; verilmezse kayıt geçmişe aittir, devredilmez */
    acik?: { ad: string; kosul: object };
}

/**
 * Birimin adını tutan bütün alanlar. Birimin adı değişince buradaki kayıtların hepsi aynı işlemde değişir;
 * şemaya yeni bir birim alanı eklenip buraya yazılmazsa birim-adlari.spec.ts hata verir.
 */
export const BIRIM_ADI_ALANLARI: BirimAdiAlani[] = [
    { tablo: 'user', alan: 'department', acik: { ad: 'personel', kosul: { isActive: true, isDeleted: false } } },
    { tablo: 'audit', alan: 'department', acik: { ad: 'denetim', kosul: { isDeleted: false, status: { notIn: [DENETIM.TAMAMLANDI, DENETIM.IPTAL, DENETIM.SILINDI] } } } },
    { tablo: 'finding', alan: 'department', acik: { ad: 'bulgu', kosul: { isDeleted: false, status: { notIn: SONUCLANMIS } } } },
    { tablo: 'belgeTalebi', alan: 'birim', acik: { ad: 'belge talebi', kosul: { durum: { in: ACIK_TALEP } } } },
    { tablo: 'controlItem', alan: 'department', acik: { ad: 'kontrol', kosul: { status: AKTIF } } },
    { tablo: 'controlDeficiency', alan: 'responsibleUnit', acik: { ad: 'kontrol eksikliği', kosul: { status: { notIn: EKSIKLIK_BITTI } } } },
    { tablo: 'controlAssessment', alan: 'department', acik: { ad: 'öz değerlendirme', kosul: { status: { notIn: [DEGERLENDIRME.ONAYLANDI, DEGERLENDIRME.IPTAL] } } } },
    { tablo: 'uyari', alan: 'birimId', acik: { ad: 'risk uyarısı', kosul: { durum: { notIn: UYARI_BITTI } } } },
    { tablo: 'riskKabulu', alan: 'birim', acik: { ad: 'risk kabulü', kosul: { durum: { in: [...TALEP_SURUYOR, RISK_KABULU.KABUL] } } } },
    { tablo: 'riskKabulu', alan: 'onayBirimi' },
    { tablo: 'companyDocument', alan: 'sorumluBirimId', acik: { ad: 'kurum içi düzenleme', kosul: { durum: { not: 'Yürürlükten Kalktı' } } } },
    { tablo: 'dataRetentionPolicy', alan: 'responsibleUnit', acik: { ad: 'saklama süresi kaydı', kosul: { status: 'Aktif' } } },
    { tablo: 'userPromotion', alan: 'department' },
    { tablo: 'userPromotion', alan: 'previousDepartment' },
];

/** Adında birim geçen ama birim adıyla birlikte değişmeyen alanlar ve nedeni */
export const BIRIM_ADI_OLMAYAN: Record<string, string> = {
    'AuditPlanItem.unitName': 'onaylanan plandaki ad belgeyle aynı kalır',
    'UserExperience.department': 'kişinin başka kurumlardaki birimleri de buraya yazılır',
    'UserEducation.department': 'üniversite bölümü',
    'RiskKpi.birim': 'ölçü birimi',
    'SanctionParameter.birim': 'ölçü birimi',
};

const tablo = (db: Baglanti, ad: string) => (db as any)[ad];

/** Birim adının geçtiği bütün kayıtlarda adı değiştirir. */
export async function birimAdiniDegistir(db: Baglanti, eski: string, yeni: string): Promise<number> {
    let toplam = 0;
    for (const { tablo: t, alan } of BIRIM_ADI_ALANLARI) toplam += (await tablo(db, t).updateMany({ where: { [alan]: eski }, data: { [alan]: yeni } })).count;
    return toplam;
}

/** Süren işleri başka birime geçirir; sonuçlanmış kayıtlar eski birimin adıyla kalır. */
export async function acikKayitlariDevret(db: Baglanti, eski: string, yeni: string): Promise<void> {
    for (const { tablo: t, alan, acik } of BIRIM_ADI_ALANLARI) if (acik) await tablo(db, t).updateMany({ where: { ...acik.kosul, [alan]: eski }, data: { [alan]: yeni } });
}

export interface BirimKayitlari { toplam: number; acik: { ad: string; sayi: number }[] }

/** Birim adına göre kayıt sayıları */
export async function birimKayitlari(db: Baglanti): Promise<Map<string, BirimKayitlari>> {
    const sonuc = new Map<string, BirimKayitlari>();
    const al = (ad: string) => sonuc.get(ad) ?? sonuc.set(ad, { toplam: 0, acik: [] }).get(ad)!;
    const say = (t: string, alan: string, kosul: object = {}): Promise<Record<string, any>[]> => tablo(db, t).groupBy({ by: [alan], where: { ...kosul, [alan]: { not: '' } }, _count: { _all: true } });
    const sayilar = await Promise.all(BIRIM_ADI_ALANLARI.map(async a => ({ a, hepsi: await say(a.tablo, a.alan), acik: a.acik ? await say(a.tablo, a.alan, a.acik.kosul) : [] })));
    for (const { a, hepsi, acik } of sayilar) {
        for (const s of hepsi) if (s[a.alan]) al(s[a.alan]).toplam += s._count._all;
        for (const s of acik) if (s[a.alan]) al(s[a.alan]).acik.push({ ad: a.acik!.ad, sayi: s._count._all });
    }
    return sonuc;
}

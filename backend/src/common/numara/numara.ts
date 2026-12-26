import type { PrismaService } from '../prisma.service';
import { secenekler } from '../listeler/listeler';

export const BICIMLER = ['{ÖNEK}-{YIL}-{SIRA}', '{ÖNEK}.{SIRA}.{YIL}', '{YIL}-{ÖNEK}-{SIRA}'] as const;
export type Bicim = typeof BICIMLER[number];
export interface NumaraDuzeni { onek: string; bicim: Bicim; hane: number }
export interface NumaraTuru {
    anahtar: string; ad: string; modul: 'audit' | 'control' | 'sanction' | 'ethics'; onek: string; hane: number;
    /** Kısaltması ayardan değil kaydın kendisinden gelir */
    onekKaynagi?: string;
    /** Bu türdeki kayıtların kısaltmayı içeren numaraları */
    mevcut: (p: PrismaService, onek: string) => Promise<(string | null)[]>;
}

/** İlk kurulumdaki denetim türlerinin kısaltmaları; eklenen türün kısaltması türle birlikte girilir. */
const DENETIM_ONEKI: Record<string, string> = {
    'Süreç Denetimi': 'SÜR', 'Şube Denetimi': 'ŞUB', 'Birim Denetimi': 'BİR', 'Bilgi Teknolojileri Denetimi': 'BİS', 'Uyum Denetimi': 'UYM',
    'Danışmanlık Denetimi': 'DAN', 'Takip Denetimi': 'İZL', 'Soruşturma': 'SOR', 'İnceleme': 'İNC',
};
export const denetimAnahtari = (tur: string) => `DENETIM:${tur}`;
const denetimler: NumaraTuru['mevcut'] = async (p, onek) => (await p.audit.findMany({ where: { auditCode: { contains: onek } }, select: { auditCode: true } })).map(k => k.auditCode);

/** Numarası sistemde verilen bütün kayıtlar. Ayarlar ekranı, sıra ve benzersizlik buradan okunur. */
export const numaraTurleri = (): NumaraTuru[] => [
    ...secenekler('DENETIM_TURU').map(({ ad }) => ({ anahtar: denetimAnahtari(ad), ad, modul: 'audit' as const, onek: DENETIM_ONEKI[ad] ?? 'DEN', hane: 2, mevcut: denetimler })),
    ...DIGERLERI,
];
const DIGERLERI: NumaraTuru[] = [
    { anahtar: 'BULGU', ad: 'Bulgu', modul: 'audit', onek: 'BUL', hane: 3, onekKaynagi: 'Birim kodu', mevcut: async (p, onek) => (await p.finding.findMany({ where: { code: { contains: onek } }, select: { code: true } })).map(k => k.code) },
    { anahtar: 'BILGI_NOTU', ad: 'Bilgi Notu', modul: 'audit', onek: 'BLG', hane: 2, mevcut: async (p, onek) => (await p.generatedReport.findMany({ where: { reportNo: { contains: onek } }, select: { reportNo: true } })).map(k => k.reportNo) },
    { anahtar: 'KONTROL', ad: 'Kontrol', modul: 'control', onek: 'KNT', hane: 3, mevcut: async (p, onek) => (await p.controlItem.findMany({ where: { code: { contains: onek } }, select: { code: true } })).map(k => k.code) },
    { anahtar: 'KONTROL_EKSIKLIGI', ad: 'Kontrol Eksikliği', modul: 'control', onek: 'EKS', hane: 3, mevcut: async (p, onek) => (await p.controlDeficiency.findMany({ where: { code: { contains: onek } }, select: { code: true } })).map(k => k.code) },
    // Rapor numarası, dosya adında durur ("İKR-2026-001.json").
    { anahtar: 'IC_KONTROL_RAPORU', ad: 'İç Kontrol Raporu', modul: 'control', onek: 'İKR', hane: 3, mevcut: async (p, onek) => (await p.aiDocument.findMany({ where: { category: 'IC_KONTROL_RAPOR', fileName: { contains: onek } }, select: { fileName: true } })).map(k => k.fileName.replace(/\.json$/, '')) },
    { anahtar: 'SUPHELI_ISLEM', ad: 'Şüpheli İşlem', modul: 'sanction', onek: 'VKA', hane: 3, mevcut: async (p, onek) => (await p.masakVaka.findMany({ where: { no: { contains: onek } }, select: { no: true } })).map(k => k.no) },
    { anahtar: 'MUSTERI_INCELEMESI', ad: 'Müşteri İncelemesi', modul: 'sanction', onek: 'MİN', hane: 3, mevcut: async (p, onek) => (await p.musteriIncelemesi.findMany({ where: { no: { contains: onek } }, select: { no: true } })).map(k => k.no) },
    { anahtar: 'ETIK_BILDIRIM', ad: 'Etik Bildirim', modul: 'ethics', onek: 'ETK', hane: 4, mevcut: async (p, onek) => (await p.ethicsReport.findMany({ where: { recordNo: { contains: onek } }, select: { recordNo: true } })).map(k => k.recordNo) },
];

export const numaraYaz = ({ onek, bicim, hane }: NumaraDuzeni, yil: number, sira: number) =>
    bicim.replace('{ÖNEK}', onek).replace('{YIL}', String(yil)).replace('{SIRA}', String(sira).padStart(hane, '0'));

/** Numaranın o yıl ve kısaltmadaki sırası; biçim sonradan değişmiş olsa da eski numaralar tanınır. */
export function siraOku(no: string | null, onek: string, yil: number): number {
    for (const bicim of BICIMLER) {
        const [once, sonra] = bicim.replace('{ÖNEK}', onek).replace('{YIL}', String(yil)).split('{SIRA}');
        if (no?.startsWith(once) && no.endsWith(sonra)) {
            const orta = no.slice(once.length, no.length - sonra.length);
            if (/^\d+$/.test(orta)) return Number(orta);
        }
    }
    return 0;
}

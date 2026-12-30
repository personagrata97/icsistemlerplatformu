import type { Prisma } from '@prisma/client';
import { birimiYanitlayanlar } from '../../common/birim-yanit';
import { kalanGun } from '../../common/is-gunu';
import { ozelligi } from '../../common/listeler/listeler';
import { bildir, type NotificationPayload } from '../../common/notification/bildir';
import type { PrismaService } from '../../common/prisma.service';
import { birimAlicilari, epostaEkle } from '../../eposta/kuyruk';
import type { MetinKodu, Tablo } from '../../eposta/sablonlar';
import { EKIP_ROLU } from '../denetim-ekibi';

/** Birimden istenen belgenin durumları; frontend/lib/belge-talebi-api.ts ile aynı tutulur. */
export const BELGE_TALEBI = {
    BEKLENIYOR: 'Belge Bekleniyor',
    INCELENIYOR: 'İnceleniyor',
    ALINDI: 'Belge Alındı',
    ALINAMADI: 'Belge Alınamadı',
    GERI_CEKILDI: 'Geri Çekildi',
} as const;
/** Denetim gözden geçirmeye gönderilmeden sonuçlanması gereken talepler */
export const ACIK_TALEP: string[] = [BELGE_TALEBI.BEKLENIYOR, BELGE_TALEBI.INCELENIYOR];

/** Birimin belgeyi verememe nedenleri; frontend/lib/belge-talebi-api.ts ile aynı tutulur. */
export const VERILMEME_NEDENI: Record<string, string> = {
    YOK: 'Birimimizde böyle bir belge hazırlanmıyor',
    BASKA_BIRIM: 'Belge başka bir birimde',
    BULUNAMADI: 'Belge hazırlanmış ama bulunamıyor',
    DIGER: 'Diğer',
};
/** Birimin gönderdiği dosyaların ortak kanıt tablosundaki türü */
export const TALEP_DOSYASI = 'BELGE_TALEBI';
export const PORTAL_YOLU = '/portal/belge-talepleri';
export const talepYolu = (t: { id: string; auditId: string }) => `/audit/audits/${t.auditId}?tab=communications&talep=${t.id}`;

/** Gizli denetimin ve soruşturmanın adı birime gösterilmez; talep yalnızca seçilen kişiye gider. */
export const gizliDenetim = (d: { isConfidential: boolean; type: string }) => d.isConfidential || ozelligi('DENETIM_TURU', d.type) === 'SORUSTURMA';

type Talep = { id: string; birim: string; kisiId: string | null; yalnizKisi: boolean };
/** Talebe yanıt verebilecek kişiler. Seçilen kişi birimden ayrıldıysa gizli olmayan talep birimin öteki yetkililerine kalır. */
export async function talebiYanitlayanlar(db: PrismaService, t: Omit<Talep, 'id'>): Promise<string[]> {
    const kisiler = await birimiYanitlayanlar(db, 'AUDIT:UNIT_RESPOND', t.birim), secilen = kisiler.filter(k => k === t.kisiId);
    return t.yalnizKisi || secilen.length ? secilen : kisiler;
}

/** Aynı birimin talepleri tek bildirim ve tek e-postayla gider. Yanıt verebilecek kimse yoksa false döner. */
export async function talebiBildir(db: PrismaService, t: Talep, veri: Pick<NotificationPayload, 'title' | 'description' | 'type'>, eposta?: { kod: MetinKodu; alanlar: Record<string, string | Tablo | null>; gonderenId?: string; auditId?: string }): Promise<boolean> {
    const kisiler = await talebiYanitlayanlar(db, t), yol = PORTAL_YOLU;
    if (!kisiler.length) return false;
    let gitti = false;
    if (eposta) {
        // Gizli denetimde birimin ortak adresine yazılmaz.
        const { kime, bilgi } = t.yalnizKisi ? { kime: (await db.user.findMany({ where: { id: { in: kisiler } }, select: { email: true } })).flatMap(k => k.email ?? []), bilgi: [] } : await birimAlicilari(db, t.birim, t.kisiId);
        gitti = await epostaEkle(db, eposta.kod, { kime, bilgi, yol, alanlar: eposta.alanlar, gonderenId: eposta.gonderenId, hedef: eposta.auditId ? { tur: 'Audit', id: eposta.auditId } : undefined });
    }
    await bildir(db, kisiler, { ...veri, category: 'Belge Talebi', link: yol, epostasiz: gitti });
    return true;
}

/** Talebin sonucunu bekleyen müfettişler: isteyen denetimde görevliyse o, değilse denetimin ekibi */
export async function talebinMufettisleri(db: PrismaService, t: { auditId: string; isteyenId: string }): Promise<string[]> {
    const d = await db.audit.findUniqueOrThrow({ where: { id: t.auditId }, select: { supervisorId: true, teamMembers: { where: { aktif: true, user: { isActive: true, isDeleted: false } }, select: { userId: true, rol: true } } } });
    const ekip = d.teamMembers.map(u => u.userId);
    if (ekip.includes(t.isteyenId)) return [t.isteyenId];
    const uyeler = d.teamMembers.filter(u => u.rol !== EKIP_ROLU.GOZETIM).map(u => u.userId);
    return uyeler.length ? uyeler : [...ekip, ...(d.supervisorId ? [d.supervisorId] : [])];
}

/** Denetim iptal edilince ya da silinince birimden belge beklenmez; birime haber verilir. */
export async function acikTalepleriKapat(db: PrismaService, auditId: string, kararVerenId: string, neden: string): Promise<number> {
    const acik = await db.belgeTalebi.findMany({ where: { auditId, durum: { in: ACIK_TALEP } } });
    if (!acik.length) return 0;
    await db.belgeTalebi.updateMany({ where: { id: { in: acik.map(t => t.id) }, durum: { in: ACIK_TALEP } }, data: { durum: BELGE_TALEBI.GERI_CEKILDI, kararVerenId, kararTarihi: new Date(), kararNotu: neden } });
    for (const grup of birimeGore(acik)) await talebiBildir(db, grup[0], { title: 'Belge talebi geri çekildi', type: 'info', description: `${belgeAdlari(grup)}. Bu belgeleri göndermenize gerek kalmadı.` });
    return acik.length;
}

/** Aynı yere giden talepler */
export const birimeGore = <T extends Talep>(liste: T[]): T[][] => [...liste.reduce((m, t) => {
    const k = `${t.birim}|${t.kisiId ?? ''}|${t.yalnizKisi}`;
    return m.set(k, [...(m.get(k) ?? []), t]);
}, new Map<string, T[]>()).values()];
export const belgeAdlari = (l: { ad: string }[]) => l.slice(0, 3).map(t => t.ad).join(', ') + (l.length > 3 ? ` ve ${l.length - 3} belge daha` : '');
export const sureMetni = (sonTarih: Date, bugun = new Date()) => { const k = kalanGun(sonTarih, bugun); return k > 0 ? `${k} gün kaldı` : k === 0 ? 'Bugün son gün' : `${-k} gün geçti`; };

/** Birim kullanıcısının görebildiği talepler */
export const birimdekiTalepler = (kisi: { id: string; birimler: string[] }): Prisma.BelgeTalebiWhereInput => ({ birim: { in: kisi.birimler }, audit: { isDeleted: false }, OR: [{ yalnizKisi: false }, { kisiId: kisi.id }] });

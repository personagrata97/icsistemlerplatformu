import { Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../common/prisma.service';
import { sifrele } from '../common/field-crypto';
import { kurumIciAdres } from '../common/kurum/kurum-kimligi';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { belgedekiBirim, type ModulKodu } from '../common/modul-birimi';
import { Alanlar, bloklar, doldur, MetinKodu, metinTanimi, yaziBloklari } from './sablonlar';
import type { TakvimDaveti } from './takvim-daveti';
import type { EpostaIcerigi } from './tasarim';

type Baglanti = PrismaService | Prisma.TransactionClient;
const logger = new Logger('E-posta');

/** Metnin yürürlükteki hali: kurumun değiştirdiği, yoksa varsayılan */
export async function metniOku(db: Baglanti, kod: MetinKodu) {
    const tanim = metinTanimi(kod), kayit = await db.metinSablonu.findUnique({ where: { kod } });
    return { konu: kayit?.konu ?? tanim.konu, metin: kayit?.metin ?? tanim.metin, acik: kayit?.acik ?? true, degisti: !!kayit && (kayit.konu !== tanim.konu || kayit.metin !== tanim.metin) };
}

export interface EpostaIstegi {
    kime: string[]; bilgi?: string[]; alanlar?: Alanlar;
    /** Platform içindeki yol */
    yol?: string;
    /** Hazırlanıp onaylanmış yazı; verilirse şablon metni yerine geçer. */
    yazi?: { konu: string; metin: string };
    gonderenId?: string; hedef?: { tur: string; id: string }; takvim?: TakvimDaveti; yanitlanan?: string | null;
}

/** E-postanın altında yazan birim: modülün ekrandaki adı değil, organizasyondaki birimin adı. Elle yazılan yazıya "otomatik" denmez. */
export async function gonderenSatirlari(db: Baglanti, kod: MetinKodu): Promise<string> {
    const { modul, tur } = metinTanimi(kod);
    if (modul === 'ethics') return 'Etik Hat';
    const birim = modul === 'audit' ? getActiveGovernanceConfig().identity.departmentName : modul === 'settings' ? 'İç Sistemler Platformu' : await belgedekiBirim(db as PrismaService, modul as ModulKodu);
    return tur === 'YAZI' ? birim : `${birim}\nBu e-posta otomatik gönderildi.`;
}

export const platformAdresi = (yol = '') => `${(process.env.FRONTEND_URL || 'http://localhost:3010').replace(/\/+$/, '')}${yol}`;
export const tekilAdresler = (adresler: (string | null | undefined)[]) => [...new Map(adresler.map(a => (a ?? '').trim()).filter(Boolean).map(a => [a.toLowerCase(), a])).values()];

/**
 * E-postayı gönderilecekler arasına yazar; veritabanı işleminin içinde çağrılabilir, işlem geri alınırsa e-posta da gitmez.
 * Alıcısı kalmayan ya da kapatılmış e-posta yazılmaz ve false döner. Etik Hat dışında kurum dışına e-posta gönderilmez.
 */
export async function epostaEkle(db: Baglanti, kod: MetinKodu, e: EpostaIstegi): Promise<boolean> {
    const tanim = metinTanimi(kod), sablon = await metniOku(db, kod), gizli = tanim.modul === 'ethics';
    if (!sablon.acik && !tanim.kapanmaz) return false;
    const izinli = (adresler: (string | null | undefined)[]) => tekilAdresler(adresler).filter(a => gizli || kurumIciAdres(a));
    const kime = izinli(e.kime), bilgi = izinli(e.bilgi ?? []).filter(b => !kime.some(k => k.toLowerCase() === b.toLowerCase()));
    if (!kime.length) {
        logger.warn(`"${tanim.ad}" gönderilmedi: kurum içi alıcı adresi yok.`);
        return false;
    }
    const alanlar = e.alanlar ?? {}, konu = (e.yazi?.konu ?? doldur(sablon.konu, alanlar)).replace(/\s+/g, ' ').trim().slice(0, 250);
    const icerik: EpostaIcerigi = {
        bloklar: e.yazi ? yaziBloklari(e.yazi.metin) : bloklar(sablon.metin, alanlar),
        dugme: tanim.dugme, baglanti: e.yol && platformAdresi(e.yol),
        gonderen: await gonderenSatirlari(db, kod),
    };
    await db.gidenEposta.create({
        data: {
            metin: kod, modul: tanim.modul, konu, gizli, kime: gizli ? sifrele(JSON.stringify(kime))! : JSON.stringify(kime), bilgi: bilgi.length ? JSON.stringify(bilgi) : null,
            icerik: sifrele(JSON.stringify(icerik))!, takvim: e.takvim ? JSON.stringify(e.takvim) : null, yanitlanan: e.yanitlanan ?? null,
            gonderenId: e.gonderenId ?? null, hedefTur: e.hedef?.tur ?? null, hedefId: e.hedef?.id ?? null,
        },
    });
    return true;
}

export interface BirimAlicilari { kime: string[]; bilgi: string[]; eksik: string | null }

/** Birimin organizasyon kartındaki adresleri. Sorumlu görevden ayrılmış ya da izindeyse vekili eklenir. */
export async function birimAlicilari(db: Baglanti, birim: string | null | undefined, kisiId?: string | null): Promise<BirimAlicilari> {
    const kart = birim ? await db.orgUnit.findUnique({ where: { name: birim }, include: { sorumlu: true, vekil: true } }) : null;
    const secilen = kisiId ? await db.user.findFirst({ where: { id: kisiId, isActive: true, isDeleted: false }, select: { email: true } }) : null;
    if (!kart) return { kime: tekilAdresler([secilen?.email]), bilgi: [], eksik: `${birim || 'Birim'} organizasyon yapısında tanımlı değil.` };
    const calisan = (k: typeof kart.sorumlu) => (k?.isActive && !k.isDeleted ? k : null);
    const sorumlu = calisan(kart.sorumlu), simdi = new Date();
    const izinde = sorumlu && await db.userLeave.count({ where: { userId: sorumlu.id, status: 'Onaylandı', isDeleted: false, startDate: { lte: simdi }, endDate: { gte: new Date(simdi.getTime() - 86400000) } } });
    const kime = tekilAdresler([kart.eposta, sorumlu?.email, ...(!sorumlu || izinde ? [calisan(kart.vekil)?.email] : []), secilen?.email]);
    const bilgi: string[] = kart.bilgiEpostalari ? JSON.parse(kart.bilgiEpostalari) : [];
    const disarida = kime.find(k => !kurumIciAdres(k));
    return {
        kime: kime.filter(kurumIciAdres), bilgi: bilgi.filter(kurumIciAdres),
        eksik: kime.some(kurumIciAdres) ? null : disarida ? `${disarida} kurumun e-posta uzantılarından birinde değil.` : `${kart.name} kartında e-posta adresi ya da adresi olan bir sorumlu yok.`,
    };
}

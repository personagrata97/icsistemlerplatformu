import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ayarlariOku } from './tarama-ayarlari';
import { setImmediate as sirayiVer } from 'timers/promises';
import { sifreCoz, SIFRE_COZULEMEDI } from '../common/field-crypto';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { ESLESME } from './eslesme/eslesme-akisi';
import { Aday, ListeDizini, ListeKaydi } from './ad-eslestirme';

const PARCA = 500;
/** Sorgu ekranı, incelemeye alınma eşiğinin biraz altındaki benzerlikleri de gösterir. */
const SORGU_PAYI = 10;
export interface TaramaSonucu { screeningId: string; tarananKayitSayisi: number; eslesmeSayisi: number; kesin: number }

const oku = <T>(json: string | null): T[] => { try { return json ? JSON.parse(json) : []; } catch { return []; } };
export const acik = (deger: string | null | undefined) => { const v = sifreCoz(deger); return v && v !== SIFRE_COZULEMEDI ? v.trim() : null; };
export const maskele = (deger: string | null | undefined) => { const v = acik(deger); return v ? `***${v.length < 5 ? '' : v.slice(-4)}` : '-'; };

/** Taramanın eşleşmeye verdiği ilk durum */
const baslangic = (yuksek: boolean) => { const durum = yuksek ? ESLESME.ACIK : ESLESME.INCELEMEDE; return { durum, ilkDurum: durum }; };

@Injectable()
export class YaptirimTaramaService {
    private hazir?: { anahtar: string; dizin: ListeDizini; kayitSayisi: number };

    constructor(private readonly prisma: PrismaService, private readonly bildirimler: NotificationService, private readonly kayitlar: AuditLogService) { }

    async esikler() {
        const ayar = await ayarlariOku(this.prisma);
        return { kesin: ayar.sayi('eslesmeKesinEsigi'), supheli: ayar.sayi('eslesmeSupheliEsigi') };
    }

    private async listeKayitlari(kosul: object = {}): Promise<ListeKaydi[]> {
        const satirlar = await this.prisma.sanctionEntity.findMany({
            where: { list: { aktif: true }, cikarilmaTarihi: null, ...kosul },
            select: { id: true, tur: true, adSoyad: true, takmaAdlar: true, dogumTarihleri: true, kimlikler: true },
        });
        return satirlar.map(s => ({ id: s.id, tur: s.tur, ad: s.adSoyad, digerAdlar: oku(s.takmaAdlar), dogumTarihleri: oku(s.dogumTarihleri), kimlikler: oku<string>(acik(s.kimlikler)) }));
    }

    /** Liste boşken yapılan tarama herkesi temiz gösterir; bu yüzden tarama hiç başlatılmaz. */
    private async dizin() {
        const listeler = await this.prisma.sanctionList.findMany({ where: { aktif: true }, select: { kod: true, sonGuncelleme: true }, orderBy: { kod: 'asc' } });
        const anahtar = JSON.stringify(listeler);
        if (this.hazir?.anahtar !== anahtar) {
            const kayitlar = await this.listeKayitlari();
            if (!kayitlar.length) throw new BadRequestException('Yaptırım listelerinde kayıt yok, tarama yapılmadı. Önce listeleri yükleyin.');
            this.hazir = { anahtar, dizin: new ListeDizini(kayitlar), kayitSayisi: kayitlar.length };
        }
        return this.hazir;
    }

    /** Bütün müşterileri ya da verilenleri, bütün listelere ya da verilen kayıtlara karşı tarar. */
    async tara(calistiran: string, tetikleyici: string, kapsam: { musteriler?: string[]; kayitlar?: string[] } = {}): Promise<TaramaSonucu> {
        const { kesin: kesinEsigi, supheli } = await this.esikler();
        const dizin = kapsam.kayitlar ? new ListeDizini(await this.secilenKayitlar(kapsam.kayitlar)) : (await this.dizin()).dizin;
        const tarama = await this.prisma.sanctionScreening.create({ data: { tetikleyici, calistiran } });
        const secilenler = kapsam.musteriler && [...new Set(kapsam.musteriler)];
        let taranan = 0, eslesen = 0, kesin = 0, son = '';
        for (let i = 0; ; i += PARCA) {
            if (secilenler && i >= secilenler.length) break;
            const musteriler = await this.prisma.musteri.findMany({
                where: { musteri_id: secilenler ? { in: secilenler.slice(i, i + PARCA) } : { gt: son } }, orderBy: { musteri_id: 'asc' }, take: PARCA,
                select: { musteri_id: true, ad_soyad: true, dogumTarihi: true, tckn: true, vergiNo: true, pasaportNo: true, musteriTuru: true },
            });
            if (!musteriler.length) { if (secilenler) continue; break; }
            son = musteriler[musteriler.length - 1].musteri_id;
            taranan += musteriler.length;

            const adaylar = musteriler.map(m => ({
                musteriId: m.musteri_id,
                bulunan: dizin.ara({ ad: m.ad_soyad, tuzel: m.musteriTuru === 'TUZEL', dogumTarihi: m.dogumTarihi, kimlikler: [acik(m.tckn), acik(m.vergiNo), acik(m.pasaportNo)] }, supheli),
            })).filter(a => a.bulunan.length);
            const yeni = await this.yeniOlanlar(adaylar);
            if (yeni.length) {
                await this.prisma.sanctionMatch.createMany({
                    data: yeni.map(({ musteriId, aday }) => ({
                        screeningId: tarama.id, musteriId, entityId: aday.id, skor: aday.skor, eslesmeTuru: aday.tur, eslesenAd: aday.eslesenAd, ...baslangic(aday.skor >= kesinEsigi),
                    })),
                });
                eslesen += yeni.length;
                kesin += yeni.filter(y => y.aday.skor >= kesinEsigi).length;
            }
            await sirayiVer();
        }
        await this.prisma.sanctionScreening.update({ where: { id: tarama.id }, data: { bitis: new Date(), tarananKayitSayisi: taranan, eslesmeSayisi: eslesen } });
        if (eslesen) {
            await this.bildirimler.notifyByPermission('SANCTION:MATCH_DECIDE', {
                title: 'İnceleme bekleyen yaptırım eşleşmesi', type: kesin ? 'error' : 'warning', module: 'sanction', link: '/sanction/results',
                description: `Taramada ${eslesen.toLocaleString('tr-TR')} yeni eşleşme bulundu${kesin ? `, ${kesin.toLocaleString('tr-TR')} tanesi yüksek benzerlikte` : ''}.`,
            });
        }
        return { screeningId: tarama.id, tarananKayitSayisi: taranan, eslesmeSayisi: eslesen, kesin };
    }

    private async secilenKayitlar(kimlikler: string[]) {
        const sonuc: ListeKaydi[] = [];
        for (let i = 0; i < kimlikler.length; i += PARCA) sonuc.push(...await this.listeKayitlari({ id: { in: kimlikler.slice(i, i + PARCA) } }));
        return sonuc;
    }

    /**
     * Açık ya da doğrulanmış eşleşme yinelenmez. Yanlış bulunan eşleşme, listedeki kimlik bilgisi karardan sonra değişmedikçe
     * ve müşterinin benzerliği artmadıkça yeniden açılmaz.
     */
    private async yeniOlanlar(adaylar: { musteriId: string; bulunan: Aday[] }[]) {
        if (!adaylar.length) return [];
        const eskiler = await this.prisma.sanctionMatch.findMany({
            where: { musteriId: { in: adaylar.map(a => a.musteriId) } }, orderBy: { created_at: 'asc' },
            select: { musteriId: true, entityId: true, durum: true, skor: true, kararTarihi: true, entity: { select: { kimlikDegisimi: true } } },
        });
        const sonuncu = new Map(eskiler.map(e => [`${e.musteriId}|${e.entityId}`, e]));
        return adaylar.flatMap(a => a.bulunan.filter(aday => {
            const eski = sonuncu.get(`${a.musteriId}|${aday.id}`);
            if (!eski) return true;
            return eski.durum === 'YANLIS_ESLESME' && ((!!eski.kararTarihi && eski.entity.kimlikDegisimi > eski.kararTarihi) || aday.skor > eski.skor);
        }).map(aday => ({ musteriId: a.musteriId, aday })));
    }

    async musteriTara(musteriId: string, calistiran: string) {
        if (!await this.prisma.musteri.count({ where: { musteri_id: musteriId } })) throw new NotFoundException('Müşteri bulunamadı.');
        return this.tara(calistiran, 'MANUEL', { musteriler: [musteriId] });
    }

    /** Ad ya da kimlik numarasıyla sorgu; eşleşme kaydı açmaz, sorgunun yapıldığı kaydedilir. */
    async sorgula(aranan: string, dogumTarihi: Date | null, calistiran: string) {
        const [{ supheli }, { dizin, kayitSayisi }] = [await this.esikler(), await this.dizin()];
        const numara = /\d{5}/.test(aranan);
        const bulunan = dizin.ara({ ad: numara ? '' : aranan, dogumTarihi, kimlikler: numara ? [aranan] : [] }, supheli - SORGU_PAYI, { tekKelime: true }).slice(0, 200);
        const kayitlar = new Map((await this.prisma.sanctionEntity.findMany({ where: { id: { in: bulunan.map(b => b.id) } }, include: { list: true } })).map(k => [k.id, k]));
        const simdi = new Date();
        const tarama = await this.prisma.sanctionScreening.create({ data: { tetikleyici: 'SORGU', calistiran, tarananKayitSayisi: 1, eslesmeSayisi: bulunan.length, bitis: simdi, baslangic: simdi } });
        await this.kayitlar.createLog({
            user: calistiran, action: 'Yaptırım sorgusu yapıldı', targetType: 'SanctionScan', targetId: tarama.id,
            details: `"${numara ? maskele(aranan) : aranan}" ${kayitSayisi.toLocaleString('tr-TR')} liste kaydında arandı, ${bulunan.length} benzer kayıt bulundu.`,
        });
        return {
            kayitSayisi,
            sonuclar: bulunan.flatMap(b => {
                const k = kayitlar.get(b.id);
                return k ? [{
                    id: k.id, ad: k.adSoyad, eslesenAd: b.eslesenAd, liste: k.list.ad, tur: k.tur, kararNo: k.kararNo, uyruk: k.uyruk, aciklama: k.aciklama,
                    dogumTarihleri: oku<string>(k.dogumTarihleri), skor: b.skor, eslesmeTuru: b.tur,
                }] : [];
            }),
        };
    }
}

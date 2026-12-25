import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { aramaKosulu } from '../../common/arama';
import { buildPaginatedResponse, parsePaginationParams } from '../../common/pagination.util';
import { PrismaService } from '../../common/prisma.service';
import { ESLESME, ESLESME_SURUYOR } from '../eslesme/eslesme-akisi';
import { AyarDegerleri, ayarlariOku } from '../tarama-ayarlari';
import { MusteriRiskiListesiDto } from './inceleme.dto';
import { INCELEME } from './inceleme-akisi';
import { RISK, riskPuani } from './risk-puani';

const PARCA = 500, BIR_YIL = 365 * 86400000;
type Puan = { musteriId: string } & ReturnType<typeof riskPuani>;

/** Müşterilerin risk puanı. Kayıtlı puanlar ekranda okunur; her gece ve veri yüklenince yenilenir. */
@Injectable()
export class MusteriRiskiService {
    constructor(private readonly prisma: PrismaService) { }

    /** Verilen müşterilerin, verilmezse bütün müşterilerin puanını hesaplar ve değişenleri yazar. */
    async hesapla(musteriler?: string[]): Promise<{ musteri: number; degisen: number }> {
        const ayar = await ayarlariOku(this.prisma);
        let musteri = 0, degisen = 0;
        await this.parcala(ayar, musteriler, async puanlar => {
            const eski = new Map((await this.prisma.musteriRiski.findMany({ where: { musteriId: { in: puanlar.map(p => p.musteriId) } } })).map(r => [r.musteriId, `${r.puan}|${r.seviye}|${r.nedenler}`]));
            const yeni = puanlar.map(p => ({ musteriId: p.musteriId, puan: p.puan, seviye: p.seviye, nedenler: JSON.stringify(p.nedenler) })).filter(p => eski.get(p.musteriId) !== `${p.puan}|${p.seviye}|${p.nedenler}`);
            if (yeni.length) {
                await this.prisma.$transaction([
                    this.prisma.musteriRiski.deleteMany({ where: { musteriId: { in: yeni.map(y => y.musteriId) } } }),
                    this.prisma.musteriRiski.createMany({ data: yeni }),
                ]);
            }
            musteri += puanlar.length;
            degisen += yeni.length;
        });
        return { musteri, degisen };
    }

    /** Yazmadan, verilen ayarlarla kaç müşterinin hangi seviyede olacağı */
    async dagilim(ayar: AyarDegerleri): Promise<Record<string, number>> {
        const sayi: Record<string, number> = { [RISK.YUKSEK]: 0, [RISK.ORTA]: 0, [RISK.DUSUK]: 0 };
        await this.parcala(ayar, undefined, async puanlar => puanlar.forEach(p => { sayi[p.seviye]++; }));
        return sayi;
    }

    private async parcala(ayar: AyarDegerleri, secilenler: string[] | undefined, is: (puanlar: Puan[]) => Promise<void>) {
        for (let i = 0, son = ''; !secilenler || i < secilenler.length; i += PARCA) {
            const musteriler = await this.prisma.musteri.findMany({
                where: { musteri_id: secilenler ? { in: secilenler.slice(i, i + PARCA) } : { gt: son } }, orderBy: { musteri_id: 'asc' }, take: PARCA,
                select: {
                    musteri_id: true, musteriTuru: true, uyruk: true, matches: { select: { durum: true } }, sozlesmeler: { select: { toplam_tutar: true, durum: true, devirVarMi: true, fesihTalepTarihi: true } },
                    incelemeler: { where: { durum: INCELEME.SONUCLANDI }, orderBy: { kararTarihi: 'desc' }, take: 1, select: { sonuc: true } },
                },
            });
            if (!musteriler.length) { if (secilenler) continue; return; }
            son = musteriler[musteriler.length - 1].musteri_id;
            // Tahsisat ödemesi olağan akışta satıcıya yapılır; üçüncü kişiye ödeme sayılmaz.
            const odemeler = await this.prisma.odemeHareketi.findMany({
                where: { alacakliTuru: 'UCUNCU_TARAF', tip: { not: 'TAHSISAT_ODEMESI' }, tarih: { gte: new Date(Date.now() - BIR_YIL) }, sozlesme: { musteri_id: { in: musteriler.map(m => m.musteri_id) } } },
                select: { sozlesme: { select: { musteri_id: true } } },
            });
            const ucuncu = new Map<string, number>();
            odemeler.forEach(o => ucuncu.set(o.sozlesme.musteri_id, (ucuncu.get(o.sozlesme.musteri_id) ?? 0) + 1));
            await is(musteriler.map(m => ({
                musteriId: m.musteri_id,
                ...riskPuani({
                    musteriTuru: m.musteriTuru, uyruk: m.uyruk, tutar: m.sozlesmeler.filter(s => s.durum === 'AKTIF').reduce((t, s) => t + (Number(s.toplam_tutar) || 0), 0),
                    dogrulananEslesme: m.matches.some(e => e.durum === ESLESME.DOGRULANDI), acikEslesme: m.matches.some(e => ESLESME_SURUYOR.includes(e.durum)),
                    devirFesih: m.sozlesmeler.filter(s => s.devirVarMi || s.fesihTalepTarihi).length, ucuncuKisiOdemesi: ucuncu.get(m.musteri_id) ?? 0,
                    tedbirli: ['TEDBIRLI', 'SONLANDIR'].includes(m.incelemeler[0]?.sonuc ?? ''),
                }, ayar),
            })));
        }
    }

    async listele(f: MusteriRiskiListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams(f);
        const where: Prisma.MusteriRiskiWhereInput = { ...(f.seviye ? { seviye: { in: f.seviye.split(',') } } : {}), ...aramaKosulu(f.ara, ['musteri.ad_soyad', 'musteriId']) };
        const [toplam, satirlar, gruplar, son] = await Promise.all([
            this.prisma.musteriRiski.count({ where }),
            this.prisma.musteriRiski.findMany({
                where, orderBy: [{ [f.sortBy ?? 'puan']: f.sortDir ?? 'desc' }, { musteriId: 'asc' }], skip, take,
                include: { musteri: { select: { ad_soyad: true, musteriTuru: true, uyruk: true, sube: true, incelemeler: { orderBy: { created_at: 'desc' }, take: 1, select: { id: true, no: true, durum: true } } } } },
            }),
            this.prisma.musteriRiski.groupBy({ by: ['seviye'], _count: true }),
            this.prisma.musteriRiski.aggregate({ _max: { hesapTarihi: true } }),
        ]);
        const sayi = (seviye: string) => gruplar.find(g => g.seviye === seviye)?._count ?? 0;
        return {
            ...buildPaginatedResponse(satirlar.map(r => ({ musteriId: r.musteriId, puan: r.puan, seviye: r.seviye, nedenler: JSON.parse(r.nedenler), ad: r.musteri.ad_soyad, tur: r.musteri.musteriTuru, uyruk: r.musteri.uyruk, sube: r.musteri.sube, inceleme: r.musteri.incelemeler[0] ?? null })), toplam, page, pageSize),
            ozet: { yuksek: sayi(RISK.YUKSEK), orta: sayi(RISK.ORTA), dusuk: sayi(RISK.DUSUK), sonDegisiklik: son._max.hesapTarihi },
        };
    }
}

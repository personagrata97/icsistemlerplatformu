import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { buildPaginatedResponse, parsePaginationParams } from '../common/pagination.util';
import { PrismaService } from '../common/prisma.service';
import { bosDegilseSayi } from './portfoy';

/** Listede sıralanabilen sütunlar */
const SIRALAMA: Record<string, (yon: Prisma.SortOrder) => Prisma.SozlesmeOrderByWithRelationInput> = {
    no: y => ({ sozlesme_id: y }), musteri: y => ({ musteri: { ad_soyad: y } }), tutar: y => ({ toplam_tutar: y }), vade: y => ({ vade: y }), baslangic: y => ({ baslangic_tarihi: y }),
    planlananTeslim: y => ({ teslim_tarihi_planlanan: y }), gecikme: y => ({ gecikme_gun: y }), durum: y => ({ durum: y }),
};
const GECIKME_ARALIGI: Record<string, Prisma.IntNullableFilter> = { YOK: { equals: 0 }, '1-30': { gte: 1, lte: 30 }, '31-90': { gte: 31, lte: 90 }, '90+': { gt: 90 } };
const liste = (metin?: string) => (metin ? metin.split(',').filter(Boolean) : []);

/** Göstergelerin dayandığı sözleşme portföyü; kimlik numarası bu uçlardan dönmez. */
@Controller('contracts')
export class SozlesmeController {
    constructor(private readonly prisma: PrismaService) { }

    @Get()
    @RequirePermissions('RISK:VIEW')
    async liste(@Query() q: { page?: number; pageSize?: number; ara?: string; durum?: string; gecikme?: string; sortBy?: string; sortDir?: 'asc' | 'desc' }) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(q);
        const ara = String(q.ara ?? '').trim().slice(0, 100);
        const araliklar = liste(q.gecikme).map(g => (g === 'BILINMIYOR' ? { gecikme_gun: null } : GECIKME_ARALIGI[g] && { gecikme_gun: GECIKME_ARALIGI[g] })).filter(Boolean) as Prisma.SozlesmeWhereInput[];
        const suzgec: Prisma.SozlesmeWhereInput = {
            AND: [
                ...(ara ? [{ OR: [{ sozlesme_id: { contains: ara } }, { musteri: { ad_soyad: { contains: ara } } }] }] : []),
                ...(araliklar.length ? [{ OR: araliklar }] : []),
            ],
        };
        const where: Prisma.SozlesmeWhereInput = { ...suzgec, ...(q.durum && { durum: { in: liste(q.durum) } }) };
        const [total, satirlar, ozet] = await Promise.all([
            this.prisma.sozlesme.count({ where }),
            this.prisma.sozlesme.findMany({
                where, skip, take, orderBy: [(SIRALAMA[sortBy ?? ''] ?? SIRALAMA.baslangic)(sortDir), { sozlesme_id: 'asc' }],
                select: {
                    sozlesme_id: true, toplam_tutar: true, vade: true, baslangic_tarihi: true, teslim_tarihi_planlanan: true, teslim_tarihi_gerceklesen: true, durum: true, gecikme_gun: true,
                    musteri: { select: { ad_soyad: true, bolge: true, sube: true } }, teslimatlar: { select: { teslim_tarihi: true }, orderBy: { teslim_tarihi: 'desc' }, take: 1 },
                },
            }),
            this.prisma.sozlesme.groupBy({ by: ['durum'], where: suzgec, _count: { _all: true } }),
        ]);
        return {
            ...buildPaginatedResponse(satirlar.map(s => ({
                no: s.sozlesme_id, musteri: s.musteri.ad_soyad, bolge: s.musteri.bolge || null, sube: s.musteri.sube || null, tutar: Number(s.toplam_tutar), vade: s.vade, baslangic: s.baslangic_tarihi,
                planlananTeslim: s.teslim_tarihi_planlanan, gerceklesenTeslim: s.teslimatlar[0]?.teslim_tarihi ?? s.teslim_tarihi_gerceklesen, durum: s.durum, gecikme: s.gecikme_gun,
            })), total, page, pageSize),
            ozet: Object.fromEntries(ozet.map(o => [o.durum, o._count._all])),
        };
    }

    @Get(':no')
    @RequirePermissions('RISK:VIEW')
    async getir(@Param('no') no: string) {
        const s = await this.prisma.sozlesme.findUnique({
            where: { sozlesme_id: no },
            include: {
                musteri: { select: { ad_soyad: true, musteriTuru: true, bolge: true, sube: true, risk_grubu_kodu: true } },
                teslimatlar: { orderBy: { teslim_tarihi: 'desc' }, select: { teslim_tarihi: true, teslim_tutar: true } },
                odeme_hareketleri: { orderBy: { tarih: 'desc' }, take: 24, select: { hareket_id: true, tarih: true, tutar: true, tip: true } },
            },
        });
        if (!s) throw new NotFoundException('Sözleşme bulunamadı.');
        return {
            no: s.sozlesme_id, durum: s.durum, tutar: Number(s.toplam_tutar), vade: s.vade, taksit: Number(s.taksit_tutari), baslangic: s.baslangic_tarihi,
            musteri: { ad: s.musteri.ad_soyad, tuzel: s.musteri.musteriTuru === 'TUZEL', bolge: s.musteri.bolge || null, sube: s.musteri.sube || null, riskGrubu: s.musteri.risk_grubu_kodu },
            gecikme: s.gecikme_gun, gecikenTutar: bosDegilseSayi(s.geciken_tutar), planlananTeslim: s.teslim_tarihi_planlanan, gerceklesenTeslim: s.teslimatlar[0]?.teslim_tarihi ?? s.teslim_tarihi_gerceklesen,
            iptalTarihi: s.iptal_tarihi, finansmanKonusu: s.finansman_konusu, planTuru: s.plan_turu, grupNo: s.grup_no, finansmanVadesi: s.finansman_vadesi,
            hareketler: s.odeme_hareketleri.map(h => ({ id: h.hareket_id, tarih: h.tarih, tutar: Number(h.tutar), tip: h.tip })),
        };
    }
}

import { bugunYaz, gunBaslangici } from '../common/tarih';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AlertService } from '../alert-system/alert.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import { LimitlerDto, SenaryoDto } from './gosterge.dto';
import { Dagilim, GOSTERGE, GOSTERGELER, Hesap, Kalem } from './gostergeler';
import { gostergeDegeri, limitHatasi, LimitSatiri, Seviye, seviyeBul } from './limitler';
import { riskVerisiOku, RiskVerisi } from './portfoy';
import { GERCEKLESEN, Varsayimlar, VARSAYIMSIZ } from './senaryo';

export interface GostergeSonucu extends Hesap { kod: string; seviye: Seviye | null }
const LIMIT_SIRASI = [{ seviye: 'desc' as const }, { esik_deger: 'asc' as const }];
const yuzde = (oran: number) => `${oran > 0 ? '+' : ''}%${(oran * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;

/** Risk göstergelerinin hesaplanması, saklanması ve okunması; limit ve senaryo tanımları. */
@Injectable()
export class GostergeService implements OnModuleInit {
    private readonly logger = new Logger(GostergeService.name);
    private sira: Promise<unknown> = Promise.resolve();

    constructor(private prisma: PrismaService, private uyarilar: AlertService, private kayitlar: AuditLogService) { }

    /** Gösterge tanımları koddan gelir. Limitler kullanıcınındır: yalnızca hiç limiti olmayan göstergeye başlangıç limitleri yazılır. */
    async onModuleInit() {
        const mevcut = new Map((await this.prisma.riskKpi.findMany({ include: { limitler: { select: { id: true } } } })).map(k => [k.kpi_kodu, k]));
        for (const g of GOSTERGELER) {
            const k = mevcut.get(g.kod);
            if (!k) await this.prisma.riskKpi.create({ data: { kpi_kodu: g.kod, aciklama: g.ad, birim: g.birim } });
            else if (k.aciklama !== g.ad || k.birim !== g.birim) await this.prisma.riskKpi.update({ where: { kpi_kodu: g.kod }, data: { aciklama: g.ad, birim: g.birim } });
            if (!k?.limitler.length) await this.prisma.riskLimit.createMany({ data: g.limitler.map(l => ({ kpi_kodu: g.kod, ...l })) });
        }
        if (!(await this.prisma.senaryo.count({ where: { senaryo_kodu: GERCEKLESEN } }))) await this.prisma.senaryo.create({ data: { senaryo_kodu: GERCEKLESEN, ad: 'Baz Senaryo' } });
    }

    // ------------------------------------------------------------ Hesaplama

    /** Bir göstergenin hesabındaki hata diğerlerini durdurmaz; hatalı gösterge "veri yok" olarak yazılır. */
    sonuclar(veri: RiskVerisi, varsayim: Varsayimlar, limitler: Map<string, LimitSatiri[]>): GostergeSonucu[] {
        return GOSTERGELER.map(g => {
            let h: Hesap;
            try {
                h = g.hesapla(veri, varsayim);
                if (h.deger !== null && !Number.isFinite(h.deger)) h = { deger: null, not: 'Verideki sayılar geçersiz olduğu için gösterge hesaplanamadı.' };
            } catch (e) {
                this.logger.error(`${g.kod} hesaplanamadı`, e as Error);
                h = { deger: null, not: 'Gösterge hesaplanamadı.' };
            }
            return { kod: g.kod, ...h, seviye: h.deger === null ? null : seviyeBul(h.deger, limitler.get(g.kod) ?? []) };
        });
    }

    /** Bütün göstergeleri bütün senaryolar için hesaplar ve günün sonucu olarak yazar. Aynı anda gelen istekler sıraya girer. */
    hesapla(): Promise<{ tarih: Date }> {
        const is = this.sira.catch(() => undefined).then(() => this.hesaplaVeYaz());
        this.sira = is.catch(() => undefined);
        return is;
    }

    private async hesaplaVeYaz() {
        const [veri, senaryolar, limitSatirlari] = await Promise.all([riskVerisiOku(this.prisma), this.prisma.senaryo.findMany(), this.prisma.riskLimit.findMany()]);
        const limitler = new Map<string, LimitSatiri[]>();
        for (const l of limitSatirlari) limitler.set(l.kpi_kodu, [...(limitler.get(l.kpi_kodu) ?? []), l]);
        const tarih = gunBaslangici(bugunYaz());

        const sonuclar = new Map(senaryolar.map(s => [s.senaryo_kodu, this.sonuclar(veri, s.senaryo_kodu === GERCEKLESEN ? VARSAYIMSIZ : s, limitler)]));
        await this.prisma.$transaction([
            this.prisma.gunlukRiskOzet.deleteMany({ where: { tarih } }),
            this.prisma.gunlukRiskOzet.createMany({
                data: [...sonuclar].flatMap(([senaryo_kodu, liste]) => liste.map(s => ({
                    tarih, senaryo_kodu, kpi_kodu: s.kod, deger: s.deger, risk_seviyesi: s.seviye, veri_notu: s.not ?? null,
                    detay: senaryo_kodu === GERCEKLESEN && s.kalemler ? JSON.stringify({ kalemler: s.kalemler, dagilimlar: s.dagilimlar }) : null,
                }))),
            }),
        ]);
        // Uyarı yalnızca gerçekleşen değerden doğar; verisi olmayan gösterge limit aşımı sayılmaz.
        for (const s of sonuclar.get(GERCEKLESEN) ?? []) if (s.deger !== null) await this.uyarilar.degerlendir(s.kod, s.deger);
        await this.kayitlar.createLog({ action: 'Risk göstergeleri hesaplandı', details: `${senaryolar.map(s => s.ad).join(', ')} hesaplandı.`, targetType: 'Senaryo' });
        return { tarih };
    }

    /** Veri kaydedildikten sonra göstergeleri yeniler. Hesaplama hatası kaydı geri almaz, kullanıcıya bildirilir. */
    async yenile(): Promise<{ hesaplandi: boolean }> {
        try {
            await this.hesapla();
            return { hesaplandi: true };
        } catch (e) {
            this.logger.error('Göstergeler yeniden hesaplanamadı', e as Error);
            return { hesaplandi: false };
        }
    }

    // ------------------------------------------------------------ Okuma

    private async sonTarih() {
        return (await this.prisma.gunlukRiskOzet.findFirst({ where: { senaryo_kodu: GERCEKLESEN }, orderBy: { tarih: 'desc' }, select: { tarih: true } }))?.tarih ?? null;
    }

    /** Bütün göstergeler, son hesaplamadaki değerleriyle */
    async liste() {
        const tarih = await this.sonTarih();
        const [ozetler, limitler] = await Promise.all([
            tarih ? this.prisma.gunlukRiskOzet.findMany({ where: { tarih, senaryo_kodu: GERCEKLESEN } }) : [],
            this.prisma.riskLimit.findMany({ orderBy: LIMIT_SIRASI }),
        ]);
        const ozet = new Map(ozetler.map(o => [o.kpi_kodu, o] as const));
        return {
            tarih,
            gostergeler: GOSTERGELER.map(g => {
                const o = ozet.get(g.kod);
                return {
                    kod: g.kod, ad: g.ad, birim: g.birim, alan: g.alan, deger: o?.deger == null ? null : Number(o.deger), seviye: o?.risk_seviyesi ?? null,
                    not: o ? o.veri_notu : 'Henüz hesaplanmadı.',
                    limitler: limitler.filter(l => l.kpi_kodu === g.kod).map(l => ({ id: l.id, seviye: l.seviye, karsilastirma: l.karsilastirma, esik_deger: Number(l.esik_deger) })),
                };
            }),
        };
    }

    async getir(kod: string) {
        const g = GOSTERGE.get(kod);
        if (!g) throw new NotFoundException('Risk göstergesi bulunamadı.');
        const birYilOnce = new Date();
        birYilOnce.setFullYear(birYilOnce.getFullYear() - 1);
        const [{ tarih, gostergeler }, gecmis, acikUyari] = await Promise.all([
            this.liste(),
            this.prisma.gunlukRiskOzet.findMany({
                where: { kpi_kodu: kod, senaryo_kodu: GERCEKLESEN, tarih: { gte: birYilOnce }, deger: { not: null } }, orderBy: { tarih: 'asc' }, select: { tarih: true, deger: true, risk_seviyesi: true },
            }),
            this.prisma.uyari.findFirst({ where: { kpi_kodu: kod, durum: { notIn: ['CLOSED', 'ARCHIVED'] } }, orderBy: { tarih: 'desc' }, select: { uyari_id: true, durum: true } }),
        ]);
        const son = tarih && (await this.prisma.gunlukRiskOzet.findFirst({ where: { kpi_kodu: kod, senaryo_kodu: GERCEKLESEN, tarih }, select: { detay: true } }));
        const detay = JSON.parse(son?.detay ?? '{}') as { kalemler?: Kalem[]; dagilimlar?: Dagilim[] };
        return {
            ...gostergeler.find(x => x.kod === kod)!, tarih, hesaplama: g.hesaplama, dayanak: g.dayanak, veri: g.veri, onlem: g.onlem,
            kalemler: detay.kalemler ?? [], dagilimlar: detay.dagilimlar ?? [], acikUyari,
            gecmis: gecmis.map(o => ({ tarih: o.tarih, deger: Number(o.deger), seviye: o.risk_seviyesi })),
        };
    }

    // ------------------------------------------------------------ Limitler

    async limitleriGuncelle(kod: string, dto: LimitlerDto) {
        const g = GOSTERGE.get(kod);
        const mevcut = await this.prisma.riskLimit.findMany({ where: { kpi_kodu: kod } });
        if (!g || !mevcut.length) throw new NotFoundException('Göstergenin limiti bulunamadı.');
        const yeni = new Map(dto.limitler.map(l => [l.id, l.esik_deger]));
        if (dto.limitler.some(l => !mevcut.some(m => m.id === l.id))) throw new BadRequestException('Limitler bu göstergeye ait değil.');
        const sonuc = mevcut.map(m => ({ ...m, esik_deger: yeni.get(m.id) ?? Number(m.esik_deger) }));
        const hata = limitHatasi(sonuc, g.birim);
        if (hata) throw new BadRequestException(hata);
        const degisen = sonuc.filter(l => l.esik_deger !== Number(mevcut.find(m => m.id === l.id)!.esik_deger));
        if (!degisen.length) throw new BadRequestException('Limitlerde değişiklik yok.');
        await this.prisma.$transaction(degisen.map(l => this.prisma.riskLimit.update({ where: { id: l.id }, data: { esik_deger: l.esik_deger } })));
        const ozet = degisen.map(l => `${l.seviye === 'RED' ? 'Kritik limit' : 'Erken uyarı eşiği'} ${gostergeDegeri(Number(mevcut.find(m => m.id === l.id)!.esik_deger), g.birim)} iken ${gostergeDegeri(l.esik_deger, g.birim)} yapıldı`);
        await this.kayitlar.createLog({ action: 'Risk limiti değiştirildi', details: `${g.ad}: ${ozet.join(', ')}. Gerekçe: ${dto.gerekce}`, targetType: 'RiskLimit', targetId: kod });
        return this.yenile();
    }

    // ------------------------------------------------------------ Senaryolar

    senaryolar() {
        return this.prisma.senaryo.findMany({ orderBy: { created_at: 'asc' } }).then(l => l.sort((a, b) => Number(b.senaryo_kodu === GERCEKLESEN) - Number(a.senaryo_kodu === GERCEKLESEN)));
    }

    /** Göstergelerin son hesaplamadaki değerleri, senaryolar yan yana */
    async karsilastirma() {
        const [senaryolar, { tarih, gostergeler }] = await Promise.all([this.senaryolar(), this.liste()]);
        const ozetler = tarih ? await this.prisma.gunlukRiskOzet.findMany({ where: { tarih }, select: { senaryo_kodu: true, kpi_kodu: true, deger: true, risk_seviyesi: true } }) : [];
        const bul = new Map(ozetler.map(o => [`${o.senaryo_kodu}|${o.kpi_kodu}`, o]));
        return {
            tarih,
            senaryolar: senaryolar.map(s => ({ ...s, gerceklesen: s.senaryo_kodu === GERCEKLESEN })),
            gostergeler: gostergeler.map(g => ({
                kod: g.kod, ad: g.ad, birim: g.birim, not: g.not,
                sonuclar: Object.fromEntries(senaryolar.map(s => {
                    const o = bul.get(`${s.senaryo_kodu}|${g.kod}`);
                    return [s.senaryo_kodu, { deger: o?.deger == null ? null : Number(o.deger), seviye: o?.risk_seviyesi ?? null }];
                })),
            })),
        };
    }

    async senaryoKaydet(dto: SenaryoDto, kod?: string) {
        if (kod === GERCEKLESEN) throw new BadRequestException('Baz senaryo gerçekleşen değerleri gösterir, değiştirilemez.');
        const data = { ad: dto.ad, iptalArtisi: dto.iptalArtisi, gecikmeArtisi: dto.gecikmeArtisi, teslimatArtisi: dto.teslimatArtisi, likiditeDususu: dto.likiditeDususu };
        if (![dto.iptalArtisi, dto.gecikmeArtisi, dto.teslimatArtisi, dto.likiditeDususu].some(Boolean)) throw new BadRequestException('En az bir varsayım girin.');
        try {
            const s = kod ? await this.prisma.senaryo.update({ where: { senaryo_kodu: kod }, data }) : await this.prisma.senaryo.create({ data });
            await this.kayitlar.createLog({
                action: kod ? 'Senaryo değiştirildi' : 'Senaryo eklendi', targetType: 'Senaryo', targetId: s.senaryo_kodu,
                details: `${s.ad}: iptal ${yuzde(s.iptalArtisi)}, gecikme ${yuzde(s.gecikmeArtisi)}, teslimat ${yuzde(s.teslimatArtisi)}, likidite ${yuzde(-s.likiditeDususu)}.`,
            });
        } catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Bu adla bir senaryo var.');
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') throw new NotFoundException('Senaryo bulunamadı.');
            throw e;
        }
        return this.yenile();
    }

    async senaryoSil(kod: string) {
        if (kod === GERCEKLESEN) throw new BadRequestException('Baz senaryo silinemez.');
        const s = await this.prisma.senaryo.findUnique({ where: { senaryo_kodu: kod } });
        if (!s) throw new NotFoundException('Senaryo bulunamadı.');
        await this.prisma.$transaction([this.prisma.gunlukRiskOzet.deleteMany({ where: { senaryo_kodu: kod } }), this.prisma.senaryo.delete({ where: { senaryo_kodu: kod } })]);
        await this.kayitlar.createLog({ action: 'Senaryo silindi', details: `${s.ad} ve hesaplama sonuçları silindi.`, targetType: 'Senaryo', targetId: kod });
        return { silindi: true };
    }
}

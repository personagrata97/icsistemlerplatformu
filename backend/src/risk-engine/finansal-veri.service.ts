import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditLogService } from '../common/logs/audit-log.service';
import { gunAnahtari } from '../common/is-gunu';
import { PrismaService } from '../common/prisma.service';
import { BilancoDto, PozisyonDto } from './gosterge.dto';
import { GostergeService } from './gosterge.service';
import { gunlukLyo, LYO, LYO_DURUMU, lyoIzleme, sonHaftaOrtalamasi } from './likidite';
import { bosDegilseSayi, ozKaynak, pozisyonaCevir } from './portfoy';

/** YYYY-MM-DD gününün başı */
export const gunBasi = (tarih: string) => new Date(`${tarih.slice(0, 10)}T00:00:00.000Z`);
const yaz = (d: Date) => gunAnahtari(d).split('-').reverse().join('.');
const tl = (n: number) => `${n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} TL`;

const ileri = (tarih: string) => gunAnahtari(gunBasi(tarih)) > gunAnahtari(new Date());

/** Ekrandan girişte ve dosyadan yüklemede aynı kurallar geçerlidir. */
export const pozisyonHatasi = (p: PozisyonDto): string | null => {
    if (ileri(p.tarih)) return 'Pozisyon tarihi ileri bir gün olamaz.';
    return p.kisaVadeliYukumluluk + p.teslimatYukumlulugu > 0 ? null : 'Kısa vadeli yükümlülük ya da teslimat yükümlülüğü girin.';
};
export const bilancoHatasi = (b: BilancoDto): string | null => {
    if (ileri(b.donemTarihi)) return 'Bilanço dönemi ileri bir tarih olamaz.';
    return b.odenmisSermaye > 0 ? null : 'Ödenmiş sermaye sıfır olamaz.';
};

/** Göstergelerin dayandığı günlük likidite pozisyonları ve bilançolar */
@Injectable()
export class FinansalVeriService {
    constructor(private prisma: PrismaService, private gostergeler: GostergeService, private kayitlar: AuditLogService) { }

    /** Göstergelerin dayandığı üç kaynağın son hâli */
    async veriDurumu() {
        const [sozlesmeSayisi, sonYukleme, pozisyon, bilanco] = await Promise.all([
            this.prisma.sozlesme.count(),
            this.prisma.auditLog.findFirst({ where: { targetType: 'DataImport' }, orderBy: { date: 'desc' }, select: { date: true } }),
            this.prisma.likiditePozisyonu.findFirst({ orderBy: { tarih: 'desc' }, select: { tarih: true } }),
            this.prisma.riskBilanco.findFirst({ orderBy: { donemTarihi: 'desc' }, select: { donemTarihi: true } }),
        ]);
        return { sozlesmeSayisi, sonYukleme: sonYukleme?.date ?? null, pozisyonTarihi: pozisyon?.tarih ?? null, bilancoDonemi: bilanco?.donemTarihi ?? null };
    }

    // ------------------------------------------------------------ Likidite

    async likidite() {
        const satirlar = await this.prisma.likiditePozisyonu.findMany({ orderBy: { tarih: 'desc' }, take: 400 });
        const pozisyonlar = satirlar.map(pozisyonaCevir);
        return {
            pozisyonlar: satirlar.map((s, i) => ({ id: s.id, ...gunlukLyo(pozisyonlar[i]) })),
            sonHafta: sonHaftaOrtalamasi(pozisyonlar),
            izleme: lyoIzleme(pozisyonlar, new Date().getFullYear()),
            esikler: LYO, durumlar: LYO_DURUMU,
        };
    }

    /** Aynı günün pozisyonu varsa üzerine yazılır; göstergeleri çağıran yeniler. */
    async pozisyonYaz(dto: PozisyonDto) {
        const tarih = gunBasi(dto.tarih);
        const hata = pozisyonHatasi(dto);
        if (hata) throw new BadRequestException(hata);
        const veri = { nakit: dto.nakit, likit_varlik: dto.likitVarlik, kisa_vadeli_yukumluluk: dto.kisaVadeliYukumluluk, teslimat_yukumlulugu_30gun: dto.teslimatYukumlulugu };
        await this.prisma.likiditePozisyonu.upsert({ where: { tarih }, update: veri, create: { tarih, ...veri } });
    }

    async pozisyonKaydet(dto: PozisyonDto) {
        await this.pozisyonYaz(dto);
        return this.gostergeler.yenile();
    }

    async pozisyonSil(id: string, gerekce: string) {
        const p = await this.prisma.likiditePozisyonu.findUnique({ where: { id } });
        if (!p) throw new NotFoundException('Likidite pozisyonu bulunamadı.');
        await this.prisma.likiditePozisyonu.delete({ where: { id } });
        await this.kayitlar.createLog({ action: 'Likidite pozisyonu silindi', details: `${yaz(p.tarih)} tarihli pozisyon. Gerekçe: ${gerekce}`, targetType: 'LikiditePozisyonu', targetId: id });
        return this.gostergeler.yenile();
    }

    // ------------------------------------------------------------ Bilanço

    async bilancolar() {
        const liste = await this.prisma.riskBilanco.findMany({ orderBy: { donemTarihi: 'desc' }, include: { kaydeden: { select: { displayName: true } } } });
        return liste.map(b => ({
            id: b.id, donemTarihi: b.donemTarihi, odenmisSermaye: Number(b.odenmisSermaye), yedekAkceler: Number(b.yedekAkceler), gecmisYilKarZarar: Number(b.gecmisYilKarZarar),
            donemNetKarZarar: Number(b.donemNetKarZarar), sermayeBenzeriKrediler: Number(b.sermayeBenzeriKrediler), indirimKalemleri: Number(b.indirimKalemleri),
            ozKaynak: ozKaynak(b), tasarrufFonHavuzu: bosDegilseSayi(b.tasarrufFonHavuzu), disMaliYukumluluk: bosDegilseSayi(b.disMaliYukumluluk),
            kaydeden: b.kaydeden?.displayName ?? null, updated_at: b.updated_at,
        }));
    }

    /** Bilançoyu yazar; göstergeleri çağıran yeniler (dosyadan yüklemede bir kez hesaplanır). */
    async bilancoYaz(dto: BilancoDto, kullaniciId: string | null) {
        const donemTarihi = gunBasi(dto.donemTarihi);
        const hata = bilancoHatasi(dto);
        if (hata) throw new BadRequestException(hata);
        const kalemler = {
            odenmisSermaye: dto.odenmisSermaye, yedekAkceler: dto.yedekAkceler ?? 0, gecmisYilKarZarar: dto.gecmisYilKarZarar ?? 0, donemNetKarZarar: dto.donemNetKarZarar ?? 0,
            sermayeBenzeriKrediler: dto.sermayeBenzeriKrediler ?? 0, indirimKalemleri: dto.indirimKalemleri ?? 0,
        };
        const veri: Prisma.RiskBilancoUncheckedUpdateInput & typeof kalemler = {
            ...kalemler, tasarrufFonHavuzu: dto.tasarrufFonHavuzu ?? null, disMaliYukumluluk: dto.disMaliYukumluluk ?? null, kaydedenId: kullaniciId,
        };
        const b = await this.prisma.riskBilanco.upsert({ where: { donemTarihi }, update: veri, create: { ...(veri as Prisma.RiskBilancoUncheckedCreateInput), donemTarihi } });
        await this.kayitlar.createLog({ action: 'Bilanço kaydedildi', details: `${yaz(donemTarihi)} dönemi; öz kaynak ${tl(ozKaynak(kalemler))}.`, targetType: 'RiskBilanco', targetId: b.id });
    }

    async bilancoKaydet(dto: BilancoDto, kullaniciId: string) {
        await this.bilancoYaz(dto, kullaniciId);
        return this.gostergeler.yenile();
    }

    async bilancoSil(id: string, gerekce: string) {
        const b = await this.prisma.riskBilanco.findUnique({ where: { id } });
        if (!b) throw new NotFoundException('Bilanço bulunamadı.');
        await this.prisma.riskBilanco.delete({ where: { id } });
        await this.kayitlar.createLog({ action: 'Bilanço silindi', details: `${yaz(b.donemTarihi)} dönemi; öz kaynak ${tl(ozKaynak(b))}. Gerekçe: ${gerekce}`, targetType: 'RiskBilanco', targetId: id });
        return this.gostergeler.yenile();
    }
}

import { Controller, Get, Injectable, NotFoundException, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { belgeKur, type Renk } from '../common/belge/belge';
import { belgeyiGonder } from '../common/belge/gonder';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import { ESLESME_SURUYOR } from './eslesme/eslesme-akisi';
import { tarihSaatYaz, tarihYaz } from '../common/tarih';

/** Ekrandaki adlar; frontend/lib/yaptirim.ts ile aynı tutulur. */
const NEDEN: Record<string, string> = { PERIYODIK: 'Günlük tarama', MANUEL: 'Elle başlatılan tarama', VERI_YUKLEME: 'Veri yükleme', LISTE_GUNCELLEME: 'Liste yenileme', SORGU: 'Sorgu' };
const TUR: Record<string, string> = { KIMLIK: 'Kimlik numarası', TAM: 'Ad', TAKMA_AD: 'Diğer ad', FONETIK: 'Adın farklı yazımı', BULANIK: 'Benzer ad' };
const DURUM: Record<string, [string, Renk]> = { ACIK: ['Yüksek Benzerlik', 'turuncu'], INCELEMEDE: ['İnceleme Bekliyor', 'turuncu'], ONAYDA: ['Onay Bekliyor', 'turuncu'], DOGRULANDI: ['Eşleşme Doğrulandı', 'kirmizi'], YANLIS_ESLESME: ['Yanlış Eşleşme', 'gri'] };

@Injectable()
export class YaptirimBelgeleriService {
    constructor(private readonly prisma: PrismaService, private readonly kayitlar: AuditLogService) { }

    /** Tarama sonucu: ne zaman, hangi nedenle, kaç müşteri tarandı, hangi eşleşme için ne karar verildi */
    async tarama(id: string) {
        const t = await this.prisma.sanctionScreening.findUnique({
            where: { id }, include: { matches: { include: { musteri: { select: { musteri_id: true, ad_soyad: true } }, entity: { include: { list: { select: { ad: true } } } } }, orderBy: { skor: 'desc' } } },
        });
        if (!t) throw new NotFoundException('Tarama bulunamadı.');
        const kararVeren = new Map((await this.prisma.user.findMany({ where: { id: { in: t.matches.flatMap(m => m.kararVerenId ?? []) } }, select: { id: true, displayName: true } })).map(k => [k.id, k.displayName]));
        const birim = (await this.prisma.orgUnit.findUnique({ where: { code: 'UYUM_BIRIMI' }, select: { name: true } }))?.name ?? 'Uyum';
        const listeler = await this.prisma.sanctionList.findMany({ orderBy: { ad: 'asc' }, include: { _count: { select: { entities: { where: { cikarilmaTarihi: null } } } } } });
        const ad = 'Yaptırım Taraması Raporu', b = belgeKur({ ad, kayit: tarihSaatYaz(t.baslangic) ?? undefined, birim, hazirlayan: t.calistiran });
        b.belgeBasligi(ad, tarihSaatYaz(t.baslangic));
        b.bilgi([['Tarama Nedeni', NEDEN[t.tetikleyici] ?? t.tetikleyici], ['Başlatan', t.calistiran], ['Başlangıç', tarihSaatYaz(t.baslangic)], ['Bitiş', tarihSaatYaz(t.bitis) ?? 'Tamamlanmadı']]);
        b.sayilar([
            { ad: 'Taranan müşteri', deger: t.tarananKayitSayisi.toLocaleString('tr-TR'), renk: 'mavi' }, { ad: 'Bulunan eşleşme', deger: t.matches.length, renk: 'turuncu' },
            { ad: 'Karar bekleyen', deger: t.matches.filter(m => ESLESME_SURUYOR.includes(m.durum)).length, renk: 'turuncu' }, { ad: 'Doğrulanan', deger: t.matches.filter(m => m.durum === 'DOGRULANDI').length, renk: 'kirmizi' },
        ]);
        b.baslik('Eşleşmeler');
        b.tablo({
            kolonlar: [{ ad: 'Müşteri', hiza: 'left' }, { ad: 'Listedeki Ad', hiza: 'left' }, 'Eşleşen', 'Benzerlik', { ad: 'Durum', etiket: s => Object.values(DURUM).find(([a]) => a === s)?.[1] ?? 'gri' }, 'Karar Veren'],
            satirlar: t.matches.map(m => [m.musteri.ad_soyad, [m.eslesenAd || m.entity.adSoyad, m.entity.list.ad], TUR[m.eslesmeTuru] ?? m.eslesmeTuru, m.skor, DURUM[m.durum]?.[0] ?? m.durum, [kararVeren.get(m.kararVerenId ?? ''), tarihSaatYaz(m.kararTarihi)]]),
            bos: 'Taramada eşleşme bulunmadı.',
        });
        b.baslik('Listeler');
        b.paragraf('Raporun alındığı günde sistemde kayıtlı listeler.');
        b.tablo({ kolonlar: [{ ad: 'Liste', hiza: 'left' }, 'Kayıt Sayısı'], satirlar: listeler.map(l => [l.ad, l._count.entities.toLocaleString('tr-TR')]) });
        const icerik = await b.bitir();
        await this.kayitlar.createLog({ action: 'BELGE_İNDİRİLDİ', details: `${ad} ${tarihSaatYaz(t.baslangic)}`, targetType: 'SanctionScan', targetId: id });
        return { icerik, ad: `${ad} ${tarihYaz(t.baslangic)}`, bicim: 'pdf' as const };
    }
}

@Controller('sanction/belgeler')
export class YaptirimBelgeleriController {
    constructor(private readonly belgeler: YaptirimBelgeleriService) { }

    @Get('tarama/:id')
    @RequirePermissions('SANCTION:VIEW')
    async tarama(@Param('id') id: string, @Res() res: Response) { belgeyiGonder(res, await this.belgeler.tarama(id)); }
}

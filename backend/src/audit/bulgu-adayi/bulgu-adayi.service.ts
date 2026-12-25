import { gecikmis } from '../../common/aksiyon';
import { EKSIKLIK, EKSIKLIK_ACIK } from '../../control/eksiklik-akisi';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { UYARI_BITTI } from '../../alert-system/uyari-akisi';
import { buildPaginatedResponse, parsePaginationParams } from '../../common/pagination.util';
import { PrismaService } from '../../common/prisma.service';
import { gostergeDegeri } from '../../risk-engine/limitler';
import { AdaydanBulguDto, AdayGerekGorulmediDto, AdayListesiDto } from '../dto/bulgu-adayi.dto';
import { FindingService } from '../finding.service';
import { ADAY_DURUMU, ADAY_KARARI, ADAY_KAYNAGI, adayKarari, BulguAdayi } from './bulgu-adayi';

/** Birime iletilmiş ve süren eksiklikler; İç Kontrol'ün taslağı Teftiş Kurulu'na görünmez. */
const SUREN = EKSIKLIK_ACIK.filter(d => d !== EKSIKLIK.TASLAK);
const RISK_SIRASI = ['Düşük', 'Orta', 'Yüksek', 'Kritik'];
const KARAR_ALANLARI = { kararVeren: { select: { displayName: true } }, bulgu: { select: { id: true, code: true, isDeleted: true } } } as const;
const anahtar = (tur: string, id: string) => `${tur}:${id}`;

/**
 * Risk Yönetimi ile İç Kontrolde açık duran önemli kayıtlar. Listeye girmesi bulgu demek değildir:
 * bulgu açılıp açılmayacağına ve risk seviyesine müfettiş karar verir. Kaynak kayda hiç yazılmaz.
 */
@Injectable()
export class BulguAdayiService {
    constructor(private prisma: PrismaService, private findingService: FindingService) { }

    async listele(filtre: AdayListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams(filtre);
        const bol = (x?: string) => (x ?? '').split(',').filter(Boolean);
        const [kaynaklar, durumlar] = [bol(filtre.kaynak), bol(filtre.durum)];
        const kucuk = (x?: string | null) => (x ?? '').toLocaleLowerCase('tr-TR');
        const ara = kucuk(filtre.ara);

        const hepsi = await this.adaylar();
        const say = (durum: string) => hepsi.filter(a => a.durum === durum).length;
        const deger = (a: BulguAdayi) => {
            switch (filtre.sortBy) {
                case 'risk': return RISK_SIRASI.indexOf(a.risk);
                case 'birim': return a.birim ?? '';
                case 'durum': return a.durum;
                case 'baslik': return a.baslik;
                default: return a.tarih.getTime();
            }
        };
        const yon = filtre.sortDir === 'asc' ? 1 : -1;
        const uyan = hepsi
            .filter(a => (!kaynaklar.length || kaynaklar.includes(a.kaynakTuru)) && (!durumlar.length || durumlar.includes(a.durum))
                && (!ara || [a.baslik, a.kod, a.birim].some(x => kucuk(x).includes(ara))))
            .sort((a, b) => {
                const [x, y] = [deger(a), deger(b)];
                return (typeof x === 'string' ? x.localeCompare(String(y), 'tr') : x - Number(y)) * yon || a.kaynakId.localeCompare(b.kaynakId);
            });
        return {
            ...buildPaginatedResponse(uyan.slice(skip, skip + take), uyan.length, page, pageSize),
            ozet: { bekleyen: say(ADAY_DURUMU.BEKLIYOR), bulguAcilan: say(ADAY_DURUMU.BULGU), gerekGorulmeyen: say(ADAY_DURUMU.GEREK_GORULMEDI) },
        };
    }

    async bulguAc({ kaynakTuru, kaynakId, denetimId, risk }: AdaydanBulguDto, user: any) {
        const aday = await this.bul(kaynakTuru, kaynakId);
        const onceki = await this.kararYaz(aday, { karar: ADAY_KARARI.BULGU, gerekce: null, bulguId: null }, user);
        try {
            const bulgu = await this.findingService.createFinding({ auditId: denetimId, title: aday.baslik, description: aday.aciklama, risk }, user);
            await this.prisma.bulguAdayiKarari.update({ where: { kaynakTuru_kaynakId: { kaynakTuru, kaynakId } }, data: { bulguId: bulgu.id } });
            return { id: bulgu.id, code: bulgu.code };
        } catch (e) {
            // Bulgu açılamadıysa aday eski durumuna döner
            const where = { kaynakTuru_kaynakId: { kaynakTuru, kaynakId } };
            if (onceki) await this.prisma.bulguAdayiKarari.update({ where, data: onceki });
            else await this.prisma.bulguAdayiKarari.delete({ where });
            throw e;
        }
    }

    async gerekGorulmedi({ kaynakTuru, kaynakId, gerekce }: AdayGerekGorulmediDto, user: any) {
        const aday = await this.bul(kaynakTuru, kaynakId);
        if (aday.durum === ADAY_DURUMU.GEREK_GORULMEDI) throw new ConflictException('Bu kayıt için zaten gerek görülmediği yazılmış.');
        await this.kararYaz(aday, { karar: ADAY_KARARI.GEREK_GORULMEDI, gerekce, bulguId: null }, user);
        return { tamam: true };
    }

    /** Aynı anda gelen iki karardan yalnızca biri yazılır. Önceki karar varsa döner. */
    private async kararYaz(aday: BulguAdayi, yeni: { karar: string; gerekce: string | null; bulguId: string | null }, user: any) {
        const { kaynakTuru, kaynakId } = aday;
        const cakisma = () => new ConflictException('Bu kaydı az önce başka biri değerlendirdi. Listeyi yenileyin.');
        const onceki = await this.prisma.bulguAdayiKarari.findUnique({ where: { kaynakTuru_kaynakId: { kaynakTuru, kaynakId } } });
        const data = { ...yeni, kararVerenId: user.id, tarih: new Date() };
        if (!onceki) {
            await this.prisma.bulguAdayiKarari.create({ data: { kaynakTuru, kaynakId, ...data } }).catch(e => { throw e?.code === 'P2002' ? cakisma() : e; });
            return null;
        }
        const { count } = await this.prisma.bulguAdayiKarari.updateMany({ where: { id: onceki.id, tarih: onceki.tarih }, data });
        if (!count) throw cakisma();
        const { karar, gerekce, bulguId, kararVerenId, tarih } = onceki;
        return { karar, gerekce, bulguId, kararVerenId, tarih };
    }

    private async bul(kaynakTuru: string, kaynakId: string) {
        const aday = (await this.adaylar({ kaynakTuru, kaynakId }))[0];
        if (!aday) throw new NotFoundException('Kayıt bulunamadı ya da kaynağında kapatılmış.');
        if (aday.durum === ADAY_DURUMU.BULGU) throw new ConflictException(`Bu kayıt için ${aday.bulgu?.code ?? 'bir'} bulgusu açılmış.`);
        return aday;
    }

    /** Kaynağında açık olanlar ile kararı verilmiş olanlar */
    private async adaylar(tek?: { kaynakTuru: string; kaynakId: string }): Promise<BulguAdayi[]> {
        const kararlar = await this.prisma.bulguAdayiKarari.findMany({ where: tek, include: KARAR_ALANLARI });
        const karar = new Map(kararlar.map(k => [anahtar(k.kaynakTuru, k.kaynakId), k]));
        const kararliler = (tur: string) => kararlar.filter(k => k.kaynakTuru === tur).map(k => k.kaynakId);
        const istenen = (tur: string) => !tek || tek.kaynakTuru === tur;

        const [uyarilar, eksiklikler] = await Promise.all([
            istenen(ADAY_KAYNAGI.RISK_UYARISI) ? this.prisma.uyari.findMany({
                where: {
                    ...(tek && { uyari_id: tek.kaynakId }),
                    OR: [{ risk_seviyesi: 'RED', durum: { notIn: UYARI_BITTI } }, { uyari_id: { in: kararliler(ADAY_KAYNAGI.RISK_UYARISI) } }],
                },
                select: { uyari_id: true, mesaj: true, tarih: true, birimId: true, gerceklesen_deger: true, esik_deger: true, kpi: { select: { aciklama: true, birim: true } } },
            }) : [],
            istenen(ADAY_KAYNAGI.KONTROL_EKSIKLIGI) ? this.prisma.controlDeficiency.findMany({
                where: {
                    ...(tek && { id: tek.kaynakId }),
                    OR: [
                        { status: { in: SUREN }, severity: { in: ['Kritik', 'Yüksek'] } },
                        { status: EKSIKLIK.AKSIYONDA, aksiyonlar: { some: gecikmis() } },
                        { id: { in: kararliler(ADAY_KAYNAGI.KONTROL_EKSIKLIGI) } },
                    ],
                },
                select: { id: true, code: true, title: true, description: true, severity: true, responsibleUnit: true, created_at: true, control: { select: { code: true, title: true } } },
            }) : [],
        ]);

        return [
            ...uyarilar.map(u => {
                const [deger, limit] = [gostergeDegeri(Number(u.gerceklesen_deger), u.kpi.birim), gostergeDegeri(Number(u.esik_deger), u.kpi.birim)];
                return {
                    kaynakTuru: ADAY_KAYNAGI.RISK_UYARISI, kaynakId: u.uyari_id, kod: null, baslik: u.mesaj || `${u.kpi.aciklama} limit aşımı`,
                    aciklama: `${u.kpi.aciklama}: gerçekleşen ${deger}, limit ${limit}.`,
                    birim: u.birimId, risk: 'Kritik', tarih: u.tarih, ...adayKarari(karar.get(anahtar(ADAY_KAYNAGI.RISK_UYARISI, u.uyari_id))),
                };
            }),
            ...eksiklikler.map(e => ({
                kaynakTuru: ADAY_KAYNAGI.KONTROL_EKSIKLIGI, kaynakId: e.id, kod: e.code, baslik: e.title,
                aciklama: [e.description, e.control && `İlgili kontrol: ${[e.control.code, e.control.title].filter(Boolean).join(' ')}`, e.code && `İç Kontrol eksiklik no: ${e.code}`].filter(Boolean).join('\n\n'),
                birim: e.responsibleUnit, risk: e.severity, tarih: e.created_at, ...adayKarari(karar.get(anahtar(ADAY_KAYNAGI.KONTROL_EKSIKLIGI, e.id))),
            })),
        ];
    }
}

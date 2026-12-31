import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { NotificationService } from '../../common/notification/notification.service';
import { PrismaService } from '../../common/prisma.service';
import { IncelemeService } from '../inceleme/inceleme.service';
import { MusteriRiskiService } from '../inceleme/musteri-riski.service';
import { MasakService } from '../masak.service';
import { AyarDegerleri, ayarlariOku, TARAMA_AYARLARI, TaramaAyari, ulkeKodlari } from '../tarama-ayarlari';
import { ikinciOnayGerekir } from '../uyum-notu';
import { SENARYOLAR } from '../vaka/senaryolar';
import { AyarDegisikligiDto } from './ayar.dto';

/** Küçük olan, büyük olan ve uyarı metni */
const SIRALI: [string, string, string][] = [
    ['eslesmeSupheliEsigi', 'eslesmeKesinEsigi', 'İnceleme eşiği, yüksek benzerlik eşiğinden büyük olamaz.'],
    ['riskOrtaEsigi', 'riskYuksekEsigi', 'Orta risk eşiği, yüksek risk eşiğinden büyük olamaz.'],
];
/** Risk puanına giren, başka grupta duran ayar */
const RISKI_ETKILEYEN = (a: TaramaAyari) => a.grup === 'RISK' || a.kod === 'riskliUlkeler';
export interface AyarEtkisi { baslik: string; satirlar: { ad: string; simdi: number; yeni: number }[] }

/** MASAK Uyum ayarları. Değişiklik gerekçeyle önerilir, ikinci yetkilinin onayıyla geçerli olur. */
@Injectable()
export class AyarService {
    constructor(
        private readonly prisma: PrismaService, private readonly kayitlar: AuditLogService, private readonly bildirimler: NotificationService,
        private readonly masak: MasakService, private readonly riskler: MusteriRiskiService, private readonly incelemeler: IncelemeService,
    ) { }

    async listele(user: any) {
        const kayitli = new Map((await this.prisma.sanctionParameter.findMany()).map(p => [p.kod, p]));
        const onerenler = new Map((await this.prisma.user.findMany({ where: { id: { in: [...kayitli.values()].flatMap(p => p.onerenId ?? []) } }, select: { id: true, displayName: true } })).map(k => [k.id, k.displayName]));
        // Ad, sınır ve açıklama koddan gelir; veritabanındaki değer korunur.
        return TARAMA_AYARLARI.map(a => {
            const p = kayitli.get(a.kod);
            return {
                ...a, deger: p?.deger ?? a.varsayilan, guncelleyen: p?.guncelleyen ?? '', updated_at: p?.updated_at ?? null,
                oneri: p?.onerenId ? { deger: p.oneri ?? '', gerekce: p.oneriGerekce, oneren: onerenler.get(p.onerenId) ?? null, tarih: p.oneriTarihi, benim: p.onerenId === user?.id } : null,
            };
        });
    }

    private tanim(kod: string) {
        const a = TARAMA_AYARLARI.find(t => t.kod === kod);
        if (!a) throw new NotFoundException('Ayar bulunamadı.');
        return a;
    }

    /** Girilen değeri denetler, saklanacak biçimiyle döndürür. */
    private gecerliDeger(a: TaramaAyari, girilen: string | undefined, ayar: AyarDegerleri): string {
        const metin = (girilen ?? '').trim();
        if (a.birim === 'METIN') {
            const yanlis = a.kod === 'riskliUlkeler' ? [...ulkeKodlari(metin)].filter(k => !/^[A-Z]{2}$/.test(k)) : [];
            if (yanlis.length) throw new BadRequestException(`Ülke kodu iki harften oluşur: ${yanlis.join(', ')}`);
            return metin;
        }
        const sayi = Number(metin.replace(',', '.'));
        if (!metin || !Number.isFinite(sayi)) throw new BadRequestException(`${a.ad} için sayı girin.`);
        if (a.birim !== 'TL' && !Number.isInteger(sayi)) throw new BadRequestException(`${a.ad} için tam sayı girin.`);
        if (a.minVal !== null && sayi < a.minVal) throw new BadRequestException(`En az ${a.minVal.toLocaleString('tr-TR')} girin.`);
        if (a.maxVal !== null && sayi > a.maxVal) throw new BadRequestException(`En çok ${a.maxVal.toLocaleString('tr-TR')} girin.`);
        for (const [kucuk, buyuk, ileti] of SIRALI) {
            if ((a.kod === kucuk && sayi > ayar.sayi(buyuk)) || (a.kod === buyuk && sayi < ayar.sayi(kucuk))) throw new BadRequestException(ileti);
        }
        return String(sayi);
    }

    /** Değişikliğin eldeki veride neyi değiştireceği; kaydetmeden önce gösterilir. */
    async etki(kod: string, girilen: string | undefined): Promise<AyarEtkisi | null> {
        const a = this.tanim(kod), simdiki = await ayarlariOku(this.prisma), deger = this.gecerliDeger(a, girilen, simdiki);
        const yeni: AyarDegerleri = { metin: k => (k === kod ? deger : simdiki.metin(k)), sayi: k => (k === kod ? Number(deger) : simdiki.sayi(k)) };
        if (RISKI_ETKILEYEN(a) && kod !== 'incelemeAraligi') {
            const [s, y] = [await this.riskler.dagilim(simdiki), await this.riskler.dagilim(yeni)];
            return { baslik: 'Müşterilerin risk seviyesi', satirlar: [['YUKSEK', 'Yüksek'], ['ORTA', 'Orta'], ['DUSUK', 'Düşük']].map(([k, ad]) => ({ ad, simdi: s[k], yeni: y[k] })) };
        }
        if (a.grup !== 'SENARYO') return null;
        const [s, y] = [await this.masak.uyariSayilari(simdiki), await this.masak.uyariSayilari(yeni)];
        return { baslik: 'Son 90 günün işlemlerinde üretilen uyarı', satirlar: Object.entries(SENARYOLAR).map(([k, { ad }]) => ({ ad, simdi: s[k] ?? 0, yeni: y[k] ?? 0 })).filter(r => r.simdi || r.yeni) };
    }

    async degistir(kod: string, dto: AyarDegisikligiDto, user: any) {
        const a = this.tanim(kod), ayar = await ayarlariOku(this.prisma), deger = this.gecerliDeger(a, dto.deger, ayar);
        if (deger === ayar.metin(kod)) throw new BadRequestException('Değer değişmedi.');
        const bekleyen = await this.prisma.sanctionParameter.findUnique({ where: { kod } });
        if (bekleyen?.onerenId) throw new ConflictException('Bu ayarın onay bekleyen bir değişikliği var.');
        if (!await ikinciOnayGerekir(this.prisma, 'SANCTION:PARAM_EDIT', user)) {
            await this.uygula(a, deger, user.displayName, `${this.fark(a, ayar.metin(kod), deger)} Gerekçe: ${dto.gerekce}`);
            return { onayda: false };
        }
        const oneri = { oneri: deger, oneriGerekce: dto.gerekce, onerenId: user.id, oneriTarihi: new Date() };
        const { grup: _g, ...ilk } = a;
        await this.prisma.sanctionParameter.upsert({ where: { kod }, create: { ...ilk, deger: a.varsayilan, guncelleyen: '', ...oneri }, update: oneri });
        await this.gunluk('Ayar değişikliği onaya gönderildi', kod, `${this.fark(a, ayar.metin(kod), deger)} Gerekçe: ${dto.gerekce}`);
        await this.bildirimler.notifyByPermission('SANCTION:PARAM_EDIT', { title: 'Onay bekleyen ayar değişikliği', description: `${a.ad} için önerilen değişiklik onayınızı bekliyor.`, type: 'warning', module: 'sanction', link: '/settings/compliance' });
        return { onayda: true };
    }

    async sonuclandir(kod: string, islem: 'ONAYLA' | 'GERI_CEVIR' | 'GERI_CEK', user: any, gerekce?: string) {
        const a = this.tanim(kod), p = await this.prisma.sanctionParameter.findUnique({ where: { kod } });
        if (!p?.onerenId) throw new ConflictException('Bekleyen değişiklik yok. Sayfayı yenileyin.');
        const benim = p.onerenId === user.id;
        if (islem === 'GERI_CEK' ? !benim : benim) throw new ForbiddenException(benim ? 'Kendi önerdiğiniz değişikliği onaylayamaz ya da geri çeviremezsiniz.' : 'Değişikliği yalnızca öneren geri çeker.');
        const fark = this.fark(a, p.deger, p.oneri ?? '');
        if (islem === 'ONAYLA') {
            const deger = this.gecerliDeger(a, p.oneri ?? '', await ayarlariOku(this.prisma));
            return this.uygula(a, deger, user.displayName, `${fark} Gerekçe: ${p.oneriGerekce}`, p.onerenId);
        }
        await this.prisma.sanctionParameter.update({ where: { kod }, data: { oneri: null, oneriGerekce: null, onerenId: null, oneriTarihi: null } });
        await this.gunluk(islem === 'GERI_CEK' ? 'Ayar değişikliği geri çekildi' : 'Ayar değişikliği geri çevrildi', kod, `${fark}${gerekce ? ` Gerekçe: ${gerekce}` : ''}`);
        if (islem === 'GERI_CEVIR') await this.bildirimler.create({ userId: p.onerenId, title: 'Ayar değişikliği geri çevrildi', description: `${a.ad}. Gerekçe: ${gerekce}`, type: 'warning', module: 'sanction', link: '/settings/compliance' });
    }

    private async uygula(a: TaramaAyari, deger: string, guncelleyen: string, ayrinti: string, onerenId?: string) {
        const { grup: _g, ...ilk } = a, data = { deger, guncelleyen, oneri: null, oneriGerekce: null, onerenId: null, oneriTarihi: null };
        await this.prisma.sanctionParameter.upsert({ where: { kod: a.kod }, create: { ...ilk, ...data }, update: data });
        await this.gunluk('Ayar değiştirildi', a.kod, ayrinti);
        if (onerenId) await this.bildirimler.create({ userId: onerenId, title: 'Ayar değişikliği onaylandı', description: `${a.ad} artık önerdiğiniz değerle uygulanıyor.`, type: 'success', module: 'sanction', link: '/settings/compliance' });
        if (RISKI_ETKILEYEN(a)) await this.incelemeler.puanlariYenile();
    }

    private fark(a: TaramaAyari, eski: string, yeni: string) {
        const yaz = (d: string) => (a.birim === 'EVET_HAYIR' ? (d === '1' ? 'Açık' : 'Kapalı') : a.birim === 'METIN' ? d || 'boş' : `${a.birim === 'YUZDE' ? '%' : ''}${Number(d).toLocaleString('tr-TR')}`);
        return `${a.ad}: ${yaz(eski)} yerine ${yaz(yeni)}.`;
    }
    private async gunluk(action: string, kod: string, details: string) {
        const p = await this.prisma.sanctionParameter.findUnique({ where: { kod }, select: { id: true } });
        await this.kayitlar.createLog({ action, details, targetType: 'SanctionParameter', targetId: p!.id });
    }
}

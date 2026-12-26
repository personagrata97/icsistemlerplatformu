import { ekDurumu, ekOnayIster } from '../../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../../common/akis-ayari/ilerleme';
import { ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma, SanctionMatch } from '@prisma/client';
import { aramaKosulu } from '../../common/arama';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { NotificationService } from '../../common/notification/notification.service';
import { buildPaginatedResponse, parsePaginationParams } from '../../common/pagination.util';
import { PrismaService } from '../../common/prisma.service';
import { IncelemeService } from '../inceleme/inceleme.service';
import { ikinciOnayGerekir, notEkle, notlariOku } from '../uyum-notu';
import { VakaService } from '../vaka/vaka.service';
import { maskele } from '../yaptirim-tarama.service';
import { ESLESME, ESLESME_ADI, ESLESME_ISLEMLERI, eslesmeAkisi, EslesmeIslemi } from './eslesme-akisi';
import { EslesmeIslemDto, EslesmeKarariDto, EslesmeListesiDto } from './eslesme.dto';

const ICERIK = { musteri: true, entity: { include: { list: true } } } as const;
type Satir = Prisma.SanctionMatchGetPayload<{ include: typeof ICERIK }>;
const dizi = (json: string | null) => (json ? JSON.parse(json) : []);

/** Müşterilerin yaptırım listeleriyle eşleşmeleri */
@Injectable()
export class EslesmeService implements OnModuleInit {
    constructor(
        private readonly prisma: PrismaService, private readonly bildirimler: NotificationService, private readonly kayitlar: AuditLogService, private readonly vakalar: VakaService,
        private readonly incelemeler: IncelemeService,
    ) { }

    onModuleInit() {
        akisBagla('YAPTIRIM_ESLESMESI', {
            targetType: 'SanctionMatch', gizli: true, notYaz: (id, islem, not, userId) => notEkle(this.prisma, 'ESLESME', id, islem, not, userId),
            oku: async id => ({ baglam: await this.bul(id), ad: 'Yaptırım eşleşmesi', link: `/sanction/results?kayit=${id}` }),
            bekleyenler: durumlar => this.prisma.sanctionMatch.findMany({ where: { durum: { in: durumlar } }, select: { id: true, durum: true, created_at: true } }),
        });
    }

    private async bul(id: string) {
        const m = await this.prisma.sanctionMatch.findUnique({ where: { id }, include: ICERIK });
        if (!m) throw new NotFoundException('Eşleşme bulunamadı.');
        return { ...m, ek: await ekDurumu(this.prisma, 'YAPTIRIM_ESLESMESI', m) };
    }

    async listele(f: EslesmeListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams(f);
        const where: Prisma.SanctionMatchWhereInput = {
            ...(f.durum ? { durum: { in: f.durum.split(',') } } : {}),
            ...(f.liste ? { entity: { list: { kod: { in: f.liste.split(',') } } } } : {}),
            ...aramaKosulu(f.ara, ['musteri.ad_soyad', 'eslesenAd']),
        };
        const [toplam, satirlar] = await Promise.all([
            this.prisma.sanctionMatch.count({ where }),
            this.prisma.sanctionMatch.findMany({ where, include: ICERIK, orderBy: [{ [f.sortBy ?? 'skor']: f.sortDir ?? 'desc' }, { id: 'asc' }], skip, take }),
        ]);
        return buildPaginatedResponse(satirlar.map(m => this.gorunum(m)), toplam, page, pageSize);
    }

    /** Müşteri ile listedeki kaydın karşılaştırılacak bilgileri birlikte döner. */
    private gorunum(m: Satir) {
        return {
            id: m.id, skor: m.skor, eslesmeTuru: m.eslesmeTuru, durum: m.durum, created_at: m.created_at, eslesenAd: m.eslesenAd, oneri: m.oneri,
            musteri: { ad: m.musteri.ad_soyad, kimlik: maskele(m.musteri.tckn || m.musteri.vergiNo || m.musteri.pasaportNo), dogumTarihi: m.musteri.dogumTarihi, uyruk: m.musteri.uyruk, tur: m.musteri.musteriTuru },
            kayit: {
                ad: m.entity.adSoyad, digerAdlar: dizi(m.entity.takmaAdlar).map((a: { ad: string }) => a.ad), dogumTarihleri: dizi(m.entity.dogumTarihleri), uyruk: m.entity.uyruk, kararNo: m.entity.kararNo,
                aciklama: m.entity.aciklama, tur: m.entity.tur, liste: m.entity.list.ad, listedenCikti: !!m.entity.cikarilmaTarihi,
            },
        };
    }

    async getir(id: string, user: any) {
        const m = await this.bul(id);
        return {
            ...this.gorunum(m),
            notlar: await notlariOku(this.prisma, 'ESLESME', id),
            islemler: eslesmeAkisi.sunulan(m, user, null),
            onayGerekir: { [ESLESME.DOGRULANDI]: await this.onayGerekir(m, ESLESME.DOGRULANDI, user), [ESLESME.YANLIS]: await this.onayGerekir(m, ESLESME.YANLIS, user) },
        };
    }

    /** Kesin eşiğin altındaki benzerlik tek kişiyle kapatılabilir. Tek onay yetkilisi inceleyenin kendisiyse karar doğrudan geçerlidir. */
    private async onayGerekir(m: SanctionMatch, sonuc: string, user: any) {
        if (sonuc === ESLESME.YANLIS && m.ilkDurum !== ESLESME.ACIK) return false;
        return ikinciOnayGerekir(this.prisma, 'SANCTION:MATCH_APPROVE', user);
    }

    private async denetle(id: string, islem: EslesmeIslemi, user: any, not?: string) {
        const m = await this.bul(id);
        return { m, not: eslesmeAkisi.denetle(islem, m, user, null, not, 'Eşleşme') };
    }

    async karar(id: string, dto: EslesmeKarariDto, user: any) {
        const { m, not } = await this.denetle(id, 'KARAR', user, dto.gerekce);
        const sonucAdi = ESLESME_ADI[dto.sonuc];
        if (await this.onayGerekir(m, dto.sonuc, user)) {
            await this.yaz(m, 'Eşleşme sonucu onaya gönderildi', user, { durum: ESLESME.ONAYDA, oneri: dto.sonuc, onerenId: user.id, oneriTarihi: new Date() }, not, sonucAdi);
            if (!ekOnayIster('YAPTIRIM_ESLESMESI', 'ONAYLA', m.created_at)) await this.bildirimler.notifyByPermission('SANCTION:MATCH_APPROVE', {
                title: 'Onay bekleyen yaptırım eşleşmesi', description: 'İncelenen bir eşleşmenin sonucu onayınızı bekliyor.', type: 'warning', module: 'sanction', link: '/sanction/results?durum=ONAYDA',
            });
        } else {
            await this.yaz(m, ESLESME_ISLEMLERI.KARAR.kayit, user, { durum: dto.sonuc, oneri: null, onerenId: null, oneriTarihi: null, kararVerenId: user.id, kararTarihi: new Date() }, not, sonucAdi);
            await this.kesinlesti(m, dto.sonuc, user);
        }
        return this.getir(id, user);
    }

    async islem(id: string, dto: EslesmeIslemDto, user: any) {
        const { m, not } = await this.denetle(id, dto.islem, user, dto.not);
        const ad = ESLESME_ISLEMLERI[dto.islem].kayit;
        const basa = { durum: m.ilkDurum, oneri: null, onerenId: null, oneriTarihi: null, kararVerenId: null, kararTarihi: null };
        if (dto.islem === 'ONAYLA') {
            await this.yaz(m, ad, user, { durum: m.oneri!, kararVerenId: user.id, kararTarihi: new Date() }, not, ESLESME_ADI[m.oneri!]);
            await this.kesinlesti(m, m.oneri!, user);
        } else {
            await this.yaz(m, ad, user, basa, not);
            if (dto.islem === 'YENIDEN_AC') await this.incelemeler.puanlariYenile([m.musteriId]);
            if (dto.islem === 'IADE_ET' && m.onerenId) {
                await this.bildirimler.create({ userId: m.onerenId, title: 'Yaptırım eşleşmesi iade edildi', description: `Gerekçe: ${not}`, type: 'warning', module: 'sanction', link: `/sanction/results?kayit=${m.id}` });
            }
        }
        return this.getir(id, user);
    }

    /** Karar müşterinin risk puanına yansır, yüksek riskli olduysa incelemesi açılır; doğrulanan eşleşme şüpheli işlem vakası olarak incelenir. */
    private async kesinlesti(m: Satir, sonuc: string, user: any) {
        await this.incelemeler.puanlariYenile([m.musteriId]);
        if (sonuc !== ESLESME.DOGRULANDI) return;
        const { vakaIds: [vakaId] } = await this.vakalar.uyariEkle([{
            kaynak: 'YAPTIRIM', anahtar: `YAPTIRIM-${m.id}-${Date.now()}`, konu: m.musteri.ad_soyad, musteriId: m.musteriId, olusturanId: user.id,
            aciklama: `${m.entity.list.ad} listesindeki ${m.entity.adSoyad} kaydıyla eşleşme doğrulandı.${m.entity.kararNo ? ` Karar no: ${m.entity.kararNo}.` : ''}`,
        }]);
        await this.vakalar.isBildir(vakaId, user.id);
    }

    /** Durum bu sırada değiştiyse yazmaz. */
    private async yaz(m: SanctionMatch, kayit: string, user: any, data: Prisma.SanctionMatchUncheckedUpdateManyInput, not: string | null, sonuc?: string) {
        const { count } = await this.prisma.sanctionMatch.updateMany({ where: { id: m.id, durum: m.durum, onerenId: m.onerenId }, data });
        if (!count) throw new ConflictException('Eşleşme bu sırada güncellendi. Yeniden açıp tekrar deneyin.');
        const islem = sonuc ? `${kayit}: ${sonuc}` : kayit;
        if (not) await notEkle(this.prisma, 'ESLESME', m.id, islem, not, user.id);
        await this.kayitlar.createLog({ action: kayit, details: [sonuc && `Sonuç: ${sonuc}.`, not && `Gerekçe: ${not}`].filter(Boolean).join(' ') || undefined, targetType: 'SanctionMatch', targetId: m.id });
        await akisIlerledi('YAPTIRIM_ESLESMESI', m.id);
    }
}

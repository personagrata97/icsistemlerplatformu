import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuthService } from '../auth/auth.service';
import type { YetkiKodu } from '../auth/permission-catalog';
import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import type { Imzaci } from '../common/belge/belge';
import { belgeCiz, icerikOzeti } from '../common/belge/belge-kaydi';
import type { BelgeYazici } from '../common/belge/word';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';

export const IMZA = { BEKLIYOR: 'İmza Bekliyor', TAMAM: 'İmzalandı', GECERSIZ: 'Geçersiz' } as const;

/** İmzaya açılabilen kayıtlar: imza listesini yöneten yetki ve belgenin bulunduğu ekran */
const KAYNAKLAR = {
    Audit: { yonetim: 'AUDIT:AUDIT_APPROVE', modul: 'audit', yol: (id: string) => `/audit/audits/${id}?tab=report` },
    GeneratedReport: { yonetim: 'AUDIT:AUDIT_APPROVE', modul: 'audit', yol: () => '/audit/reports' },
    AiDocument: { yonetim: 'CONTROL:STAFF_MANAGE', modul: 'control', yol: () => '/control/reports' },
    // İmzalayacak yöneticiyi talebin akışı belirler, listeden kişi çıkarılmaz.
    RiskKabulu: { yonetim: null, modul: 'risk', yol: (id: string) => `/risk/acceptances/${id}` },
    // Kişi kendi beyanını verirken imzalar.
    BagimsizlikBeyani: { yonetim: null, modul: 'audit', yol: () => '/audit/profile?tab=independence' },
} as const satisfies Record<string, { yonetim: YetkiKodu | null; modul: string; yol: (id: string) => string }>;
export type ImzaKaynagi = keyof typeof KAYNAKLAR;

/** Ya belirli bir kişi ya da belirli bir yetkiyi taşıyan herhangi bir kişi imzalar. Sırası küçük olan önce imzalar. */
export interface ImzaciTanimi { userId?: string; yetki?: YetkiKodu; ad?: string; unvan: string; sira?: number }
/** İmzada yazan ünvan ve makam. Makam ünvanı da anlatıyorsa (Genel Müdür Yardımcısı, Operasyon Genel Müdür Yardımcısı) yalnız makam yazılır. */
export const makamliUnvan = (unvan: string | null, makam: string): [string, string?] => (!unvan || makam.includes(unvan) ? [makam] : [unvan, makam]);

/** Onayı kendi akışında verilen belgenin imzası. Sıradaki makam varsa belge onun imzasını bekler. */
export interface AkisImzasi { userId: string; ad: string; unvan: string | null; makam: string; aciklama: string; tarih: Date; sonrakiMakam: string | null }

const IMZALARIYLE = { imzalar: { orderBy: [{ sira: 'asc' }, { no: 'asc' }] } } satisfies Prisma.SignedDocumentInclude;
export type ImzaliBelge = Prisma.SignedDocumentGetPayload<{ include: typeof IMZALARIYLE }>;

/**
 * Belgelerin sistemde imzalanması. İmzaya açılan belgenin içeriği dondurulur; herkes aynı metni imzalar ve belge
 * sonradan indirildiğinde de o metin çıkar. Belgeyi kimin görebileceğine kaydın kendi servisi karar verir.
 */
@Injectable()
export class ImzaService {
    constructor(private readonly prisma: PrismaService, private readonly giris: AuthService, private readonly kayitlar: AuditLogService, private readonly bildirimler: NotificationService) { }

    async imzayaAc(kaynak: ImzaKaynagi, kaynakId: string, ad: string, icerik: string, imzacilar: ImzaciTanimi[], yontem: string = getActiveGovernanceConfig().workflow.signatureMethod): Promise<void> {
        if (!imzacilar.length) throw new BadRequestException('Belgeyi imzalayacak kişi yok.');
        const belge = await this.prisma.$transaction(async tx => {
            await tx.signedDocument.updateMany({ where: { kaynak, kaynakId, durum: { not: IMZA.GECERSIZ } }, data: { durum: IMZA.GECERSIZ } });
            return tx.signedDocument.create({
                data: {
                    kaynak, kaynakId, ad, icerik, ozet: icerikOzeti(icerik), yontem, durum: IMZA.BEKLIYOR,
                    imzalar: { create: imzacilar.map((i, no) => ({ no, sira: i.sira ?? 1, userId: i.userId, yetki: i.yetki, ad: i.ad, unvan: i.unvan })) },
                }, include: IMZALARIYLE,
            });
        });
        await this.kaydet(belge, 'BELGE_İMZAYA_AÇILDI', `İçerik özeti: ${belge.ozet}`);
        if (belge.yontem === 'SISTEM') await this.siradakilereBildir(belge);
    }

    /** Yöneticinin onayı, belgeyi imzalamasıdır: şifre ve içerik denetimi öteki imzalarla aynıdır, kimin onaylayacağına akış karar verir. */
    async akisImzasiniDenetle(kaynak: ImzaKaynagi, kaynakId: string, sifre: string, userId: string): Promise<ImzaliBelge> {
        const belge = await this.aktif(kaynak, kaynakId);
        if (belge?.durum !== IMZA.BEKLIYOR) throw new ConflictException('Belge imza beklemiyor.');
        this.icerigiDenetle(belge);
        await this.giris.sifreyiDogrula(userId, sifre);
        return belge;
    }

    /** Akış, durum değişikliğini ve imzayı aynı işlemde yazar. İmzanın kaydı, akışın kendi kaydından sonra yazılsın diye döndürülür. */
    async akistaImzala(tx: Prisma.TransactionClient, belge: ImzaliBelge, i: AkisImzasi): Promise<() => Promise<unknown>> {
        const [bekleyen] = this.siradakiler(belge);
        const { count } = await tx.documentSignature.updateMany({
            where: { id: bekleyen.id, imzaTarihi: null, belge: { durum: IMZA.BEKLIYOR } },
            data: { userId: i.userId, ad: i.ad, ...((([unvan, makam]) => ({ unvan, makam: makam ?? null }))(makamliUnvan(i.unvan, i.makam))), aciklama: i.aciklama, imzaTarihi: i.tarih },
        });
        if (!count) throw new ConflictException('Belge bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        if (i.sonrakiMakam) await tx.documentSignature.create({ data: { belgeId: belge.id, no: bekleyen.no + 1, sira: bekleyen.sira + 1, unvan: i.sonrakiMakam } });
        else await tx.signedDocument.update({ where: { id: belge.id }, data: { durum: IMZA.TAMAM } });
        return () => this.kaydet(belge, 'BELGE_İMZALANDI', `${i.ad} şifresini doğrulayarak imzaladı. İçerik özeti: ${belge.ozet}`);
    }

    /** Tek kişinin verirken imzaladığı belge (bağımsızlık beyanı) kaydıyla aynı işlemde imzalı olarak saklanır. Şifreyi çağıran doğrular. */
    async imzaliSakla(tx: Prisma.TransactionClient, kaynak: ImzaKaynagi, kaynakId: string, ad: string, icerik: string, i: { userId: string; ad: string; unvan: string | null; tarih: Date }): Promise<() => Promise<unknown>> {
        const belge = await tx.signedDocument.create({
            data: {
                kaynak, kaynakId, ad, icerik, ozet: icerikOzeti(icerik), yontem: 'SISTEM', durum: IMZA.TAMAM,
                imzalar: { create: [{ no: 0, sira: 1, userId: i.userId, ad: i.ad, unvan: i.unvan ?? '', imzaTarihi: i.tarih }] },
            }, include: IMZALARIYLE,
        });
        return () => this.kaydet(belge, 'BELGE_İMZALANDI', `${i.ad} şifresini doğrulayarak imzaladı. İçerik özeti: ${belge.ozet}`);
    }
    sifreyiDenetle = (userId: string, sifre: string) => this.giris.sifreyiDogrula(userId, sifre);

    /** Onaylayacak yönetici ayrılınca imza yeni makamdan beklenir. */
    async bekleyenMakamiDegistir(kaynak: ImzaKaynagi, kaynakId: string, makam: string): Promise<void> {
        await this.prisma.documentSignature.updateMany({ where: { imzaTarihi: null, belge: { kaynak, kaynakId, durum: IMZA.BEKLIYOR } }, data: { unvan: makam } });
    }

    /** Kayıt yeniden açıldığında eski metnin imzaları geçerliliğini yitirir. */
    async gecersizKil(kaynak: ImzaKaynagi, kaynakId: string, neden = 'Kayıt yeniden açıldığı için'): Promise<void> {
        const belge = await this.aktif(kaynak, kaynakId);
        if (!belge) return;
        await this.prisma.signedDocument.update({ where: { id: belge.id }, data: { durum: IMZA.GECERSIZ } });
        await this.kaydet(belge, 'İMZALAR_GEÇERSİZ', `${neden} belgenin imzaları geçersiz sayıldı.`);
    }

    aktif(kaynak: ImzaKaynagi, kaynakId: string): Promise<ImzaliBelge | null> {
        return this.prisma.signedDocument.findFirst({ where: { kaynak, kaynakId, durum: { not: IMZA.GECERSIZ } }, orderBy: { created_at: 'desc' }, include: IMZALARIYLE });
    }

    private icerigiDenetle(belge: ImzaliBelge) {
        if (icerikOzeti(belge.icerik) !== belge.ozet) throw new ConflictException('Belgenin içeriği imzaya açıldıktan sonra değişmiş. Sistem yöneticisine bildirin.');
    }

    ciz(belge: ImzaliBelge, dosya: 'pdf' | 'docx' = 'pdf', sonrasi?: (b: BelgeYazici) => void): Promise<Buffer> {
        this.icerigiDenetle(belge);
        const disarida = belge.yontem === 'DISARIDA';
        // Word dosyası değiştirilebildiği için elektronik imza bilgisi taşımaz.
        const imzacilar: Imzaci[] = !disarida && dosya === 'docx' ? [] : belge.imzalar.filter(i => !i.cikarmaGerekcesi).map(i => ({ ad: i.ad, unvan: i.unvan, makam: i.makam, aciklama: i.aciklama, ...(!disarida && { imza: i.imzaTarihi }) }));
        return belgeCiz(belge.icerik, dosya, imzacilar, sonrasi);
    }

    /** Ekranda gösterilen imza durumu */
    gorunum(belge: ImzaliBelge | null, user: any) {
        if (!belge) return null;
        const benim = this.imzasi(belge, user);
        return {
            id: belge.id, ad: belge.ad, durum: belge.durum, yontem: belge.yontem, acilis: belge.created_at,
            imzalayabilir: !!benim, yonetebilir: belge.durum === IMZA.BEKLIYOR && belge.yontem === 'SISTEM' && this.yonetir(belge, user),
            imzalar: belge.imzalar.map(i => ({ id: i.id, ad: i.ad, unvan: i.unvan, makam: i.makam, aciklama: i.aciklama, imzaTarihi: i.imzaTarihi, cikarmaGerekcesi: i.cikarmaGerekcesi })),
        };
    }

    async gorunumler(kaynak: ImzaKaynagi, kimlikler: string[], user: any) {
        const belgeler = await this.prisma.signedDocument.findMany({ where: { kaynak, kaynakId: { in: kimlikler }, durum: { not: IMZA.GECERSIZ } }, include: IMZALARIYLE });
        return new Map(belgeler.map(b => [b.kaynakId, this.gorunum(b, user)]));
    }

    /** Kişinin sırası gelmiş, imzasını bekleyen belgeler */
    async bekleyenler(user: any, modul?: string) {
        const belgeler = await this.prisma.signedDocument.findMany({ where: { durum: IMZA.BEKLIYOR, yontem: 'SISTEM' }, orderBy: { created_at: 'asc' }, include: IMZALARIYLE });
        const benim = belgeler.filter(b => (!modul || KAYNAKLAR[b.kaynak as ImzaKaynagi]?.modul === modul) && this.imzasi(b, user));
        const silinen = new Set(await this.silinenler(benim));
        return benim.filter(b => !silinen.has(b.id)).map(b => ({ id: b.id, ad: b.ad, yol: KAYNAKLAR[b.kaynak as ImzaKaynagi].yol(b.kaynakId), tarih: b.created_at }));
    }

    async imzala(id: string, sifre: string, user: any) {
        const belge = await this.bul(id);
        if ((await this.silinenler([belge])).length) throw new BadRequestException('Belge silinmiş, imzalanamaz.');
        if (belge.yontem !== 'SISTEM') throw new BadRequestException('Bu belge sistem dışında imzalanır.');
        if (belge.durum !== IMZA.BEKLIYOR) throw new ConflictException('Belge imza beklemiyor.');
        const imza = this.imzasi(belge, user);
        if (!imza) throw new ForbiddenException('Bu belgede sizden beklenen imza yok.');
        this.icerigiDenetle(belge);
        await this.giris.sifreyiDogrula(user.id, sifre);

        const kisi = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { displayName: true, title: true } });
        await this.prisma.$transaction(async tx => {
            const { count } = await tx.documentSignature.updateMany({
                where: { id: imza.id, imzaTarihi: null, cikarmaGerekcesi: null, belge: { durum: IMZA.BEKLIYOR } },
                data: { imzaTarihi: new Date(), userId: user.id, ad: kisi.displayName, ...(imza.yetki && kisi.title && { unvan: kisi.title }) },
            });
            if (!count) throw new ConflictException('Belge bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        });
        await this.kaydet(belge, 'BELGE_İMZALANDI', `${kisi.displayName} şifresini doğrulayarak imzaladı. İçerik özeti: ${belge.ozet}`);
        await this.ilerlet(id, belge);
        return { success: true };
    }

    /** İşten ayrılan ya da imzalayamayacak durumdaki kişi gerekçeyle listeden çıkarılır. */
    async cikar(id: string, imzaId: string, gerekce: string, user: any) {
        const belge = await this.bul(id);
        if (!this.yonetir(belge, user)) throw new ForbiddenException('İmza listesini değiştirme yetkiniz yok.');
        const imza = belge.imzalar.find(i => i.id === imzaId);
        if (!imza) throw new NotFoundException('İmza kaydı bulunamadı.');
        if (belge.durum !== IMZA.BEKLIYOR || imza.imzaTarihi || imza.cikarmaGerekcesi) throw new ConflictException('Yalnızca imzası beklenen kişi çıkarılabilir.');
        if (belge.imzalar.filter(i => !i.cikarmaGerekcesi).length === 1) throw new BadRequestException('Belgede en az bir imza kalır.');
        const { count } = await this.prisma.documentSignature.updateMany({ where: { id: imzaId, imzaTarihi: null, cikarmaGerekcesi: null }, data: { cikarmaGerekcesi: gerekce.trim() } });
        if (!count) throw new ConflictException('Belge bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        await this.kaydet(belge, 'İMZACI_ÇIKARILDI', `${imza.ad ?? imza.unvan} imza listesinden çıkarıldı. Gerekçe: ${gerekce.trim()}`);
        await this.ilerlet(id, belge);
        return { success: true };
    }

    private yonetir(belge: ImzaliBelge, user: any): boolean {
        const { yonetim } = KAYNAKLAR[belge.kaynak as ImzaKaynagi];
        return !!yonetim && yetkiliMi(user, yonetim);
    }

    private async bul(id: string) {
        const belge = await this.prisma.signedDocument.findUnique({ where: { id }, include: IMZALARIYLE });
        if (!belge) throw new NotFoundException('Belge bulunamadı.');
        return belge;
    }

    private siradakiler(belge: ImzaliBelge) {
        const bekleyen = belge.imzalar.filter(i => !i.imzaTarihi && !i.cikarmaGerekcesi), sira = Math.min(...bekleyen.map(i => i.sira));
        return bekleyen.filter(i => i.sira === sira);
    }

    /** Kişinin şimdi atabileceği imza. Aynı kişi bir belgeyi iki kez imzalamaz. */
    private imzasi(belge: ImzaliBelge, user: any) {
        if (belge.durum !== IMZA.BEKLIYOR || belge.yontem !== 'SISTEM' || !user?.id) return null;
        const siradaki = this.siradakiler(belge), adina = siradaki.find(i => i.userId === user.id);
        if (adina) return adina;
        if (belge.imzalar.some(i => i.userId === user.id && !i.cikarmaGerekcesi)) return null;
        return siradaki.find(i => !i.userId && i.yetki && yetkiliMi(user, i.yetki as YetkiKodu)) ?? null;
    }

    private async ilerlet(id: string, onceki: ImzaliBelge) {
        const belge = await this.bul(id);
        if (belge.imzalar.every(i => i.imzaTarihi || i.cikarmaGerekcesi)) {
            const { count } = await this.prisma.signedDocument.updateMany({ where: { id, durum: IMZA.BEKLIYOR }, data: { durum: IMZA.TAMAM } });
            if (!count) return;
            const alicilar = [...new Set(belge.imzalar.map(i => i.userId).filter((x): x is string => !!x))];
            await this.bildir(belge, alicilar, 'Belge imzalandı', 'Bütün imzalar tamamlandı.', 'success');
        } else if (this.siradakiler(belge)[0]?.sira !== this.siradakiler(onceki)[0]?.sira) await this.siradakilereBildir(belge);
    }

    private async siradakilereBildir(belge: ImzaliBelge) {
        const alicilar = new Set<string>();
        for (const i of this.siradakiler(belge)) {
            if (i.userId) alicilar.add(i.userId);
            else if (i.yetki) for (const k of await this.prisma.user.findMany({ where: etkinYetkili(i.yetki as YetkiKodu), select: { id: true } })) alicilar.add(k.id);
        }
        await this.bildir(belge, [...alicilar], 'İmzanızı bekleyen belge', null, 'warning');
    }

    private async bildir(belge: ImzaliBelge, alicilar: string[], title: string, ek: string | null, type: 'success' | 'warning') {
        const { modul, yol } = KAYNAKLAR[belge.kaynak as ImzaKaynagi];
        await Promise.allSettled(alicilar.map(userId => this.bildirimler.create({ userId, title, description: [belge.ad, ek].filter(Boolean).join('. '), type, category: 'İmza', link: yol(belge.kaynakId), module: modul })));
    }

    private async silinenler(belgeler: ImzaliBelge[]): Promise<string[]> {
        const kimlik = (k: ImzaKaynagi) => belgeler.filter(b => b.kaynak === k).map(b => b.kaynakId);
        const [d, r, a, k] = await Promise.all([
            this.prisma.audit.findMany({ where: { id: { in: kimlik('Audit') }, isDeleted: false }, select: { id: true } }),
            this.prisma.generatedReport.findMany({ where: { id: { in: kimlik('GeneratedReport') }, isDeleted: false }, select: { id: true } }),
            this.prisma.aiDocument.findMany({ where: { id: { in: kimlik('AiDocument') } }, select: { id: true } }),
            this.prisma.riskKabulu.findMany({ where: { id: { in: kimlik('RiskKabulu') } }, select: { id: true } }),
        ]);
        const duran = new Set([...d, ...r, ...a, ...k].map(x => x.id));
        return belgeler.filter(b => !duran.has(b.kaynakId)).map(b => b.id);
    }

    private kaydet(belge: ImzaliBelge, action: string, details: string) {
        return this.kayitlar.createLog({ action, details: `${belge.ad}: ${details}`, targetType: belge.kaynak, targetId: belge.kaynakId });
    }
}

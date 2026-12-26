import { ekDurumlari, ekOnayIster } from '../../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../../common/akis-ayari/ilerleme';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { AuditWorkpaper, Prisma } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { NotificationService } from '../../common/notification/notification.service';
import { PrismaService } from '../../common/prisma.service';
import { dosyayiSakla, saklananDosya, saklananDosyayiSil } from '../../common/yuklenen-dosya';
import { gorulebilirDenetim } from '../audit-access.util';
import { EKIP_ROLU } from '../denetim-ekibi';
import { DENETIM, denetimKapali } from '../denetim-durumu';
import { calisabilir } from '../program/program-akisi';
import { KAGIT, KAGIT_ISLEMLERI, KagitBaglami, KagitIslemi, RAPOR_EKI_TURLERI, kagitAkisi, kagitKosulu } from './kagit-akisi';
import { KagitIslemDto, YeniKagitDto } from './kagit.dto';
import { SablonService } from './sablon.service';

export const KAGIT_UZANTILARI = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.png', '.jpg', '.jpeg', '.zip'];
const ADRES = '/secure-files/workpapers/';
const TURLER: Record<string, string> = { pdf: 'PDF', doc: 'Word', docx: 'Word', xls: 'Excel', xlsx: 'Excel', csv: 'Excel', txt: 'Metin', zip: 'Arşiv', png: 'Resim', jpg: 'Resim', jpeg: 'Resim' };
const dosyaTuru = (dosya: string) => TURLER[path.extname(dosya).slice(1).toLowerCase()] ?? 'Belge';
export const kagitKlasoru = (denetimId: string) => `workpapers/${path.basename(denetimId)}`;
const yalin = (ad: string) => path.basename(ad, path.extname(ad)).trim() || ad;

const KISI = { select: { id: true, displayName: true } } as const;
const AYRINTI = {
    preparer: KISI, reviewer: KISI, supervisor: KISI, lockedBy: KISI,
    notes: { select: { id: true, text: true, authorName: true, created_at: true }, orderBy: { created_at: 'desc' } },
    history: { orderBy: { version: 'desc' } },
} satisfies Prisma.AuditWorkpaperInclude;
type Kagit = Prisma.AuditWorkpaperGetPayload<{ include: typeof AYRINTI }>;
type Denetim = Awaited<ReturnType<KagitService['denetim']>>;

/** Denetimin çalışma kâğıtları ve rapor ekleri */
@Injectable()
export class KagitService implements OnModuleInit {
    constructor(
        private prisma: PrismaService,
        private kayitlar: AuditLogService,
        private bildirimler: NotificationService,
        private sablonlar: SablonService,
    ) { }

    onModuleInit() {
        akisBagla('CALISMA_KAGIDI', {
            targetType: 'AuditWorkpaper',
            oku: async (id, user) => { const { kagit, baglam } = await this.bul(id, user); return { baglam, ad: kagit.title, link: `/audit/audits/${kagit.auditId}?tab=workpapers`, auditId: kagit.auditId }; },
            bekleyenler: durumlar => this.prisma.auditWorkpaper.findMany({ where: { ...kagitKosulu, status: { in: durumlar } }, select: { id: true, status: true, created_at: true } }).then(l => l.map(({ status: durum, ...k }) => ({ ...k, durum }))),
        });
    }

    async liste(denetimId: string, ek: boolean, user: any) {
        const denetim = await this.denetim(denetimId, user);
        const kagitlar = await this.prisma.auditWorkpaper.findMany({
            where: { auditId: denetimId, ...(ek ? { isDeleted: false, category: { in: RAPOR_EKI_TURLERI } } : kagitKosulu) }, include: AYRINTI, orderBy: { created_at: 'desc' },
        });
        const baglam = await this.baglamlar(kagitlar, denetim);
        return {
            eklenebilir: !denetimKapali(denetim.status) && calisabilir(denetim, user),
            imzaliRaporEklenebilir: ek && denetim.status === DENETIM.TAMAMLANDI && calisabilir(denetim, user),
            kagitlar: await Promise.all(kagitlar.map(k => this.gorunum(k, baglam(k), user))),
        };
    }

    async ekle(denetimId: string, dosya: Express.Multer.File | undefined, dto: YeniKagitDto, user: any) {
        await this.eklenebilir(denetimId, dto.ekTuru, user);
        return this.sakla(denetimId, dosya, { title: dto.baslik, aciklama: dto.aciklama || null, category: dto.ekTuru ?? 'Genel' }, user);
    }

    /** Örneklemin seçildiği dosya, denetimin çalışma kâğıtlarında saklanır. */
    evreniSakla(denetimId: string, dosya: Express.Multer.File, baslik: string, user: any) {
        return this.sakla(denetimId, dosya, { title: `Örneklem evreni: ${baslik}`.slice(0, 300), category: 'Örneklem Evreni' }, user);
    }

    async sablondanEkle(denetimId: string, sablonId: string, baslik: string, user: any) {
        const denetim = await this.eklenebilir(denetimId, undefined, user);
        const dosya = await this.sablonlar.denetimeKopyala(sablonId, kagitKlasoru(denetimId), baslik, denetim, user);
        return this.olustur(denetimId, dosya, { title: baslik, category: 'Genel' }, user);
    }

    async yeniSurum(id: string, dosya: Express.Multer.File | undefined, not: string, user: any) {
        const { kagit, baglam } = await this.bul(id, user);
        kagitAkisi.denetle('YENI_SURUM', baglam, user, null, undefined, 'Çalışma kâğıdının');
        const klasor = kagitKlasoru(kagit.auditId);
        const { dosya: ad } = dosyayiSakla(dosya, klasor, KAGIT_UZANTILARI);
        try {
            await this.prisma.$transaction(async tx => {
                const { count } = await tx.auditWorkpaper.updateMany({
                    where: { id, version: kagit.version, status: kagit.status, isDeleted: false },
                    data: {
                        fileUrl: ADRES + `${kagit.auditId}/${ad}`, fileType: dosyaTuru(ad), version: { increment: 1 }, status: KAGIT.TASLAK, surumNotu: not,
                        preparerId: user.id, preparedAt: new Date(), lockedById: null, lockedAt: null,
                    },
                });
                if (!count) throw new ConflictException('Çalışma kâğıdı siz yüklerken değişti. Sayfayı yenileyin.');
                await tx.auditWorkpaperHistory.create({
                    data: { workpaperId: id, version: kagit.version, fileUrl: kagit.fileUrl, fileType: kagit.fileType, changeReason: kagit.surumNotu, createdBy: kagit.preparerId, createdAt: kagit.preparedAt ?? kagit.created_at },
                });
            });
        } catch (hata) {
            saklananDosyayiSil(klasor, ad);
            throw hata;
        }
        await this.kayitlar.createLog({ action: KAGIT_ISLEMLERI.YENI_SURUM.kayit, details: `${kagit.title}, ${kagit.version + 1}. sürüm. ${not}`, targetType: 'AuditWorkpaper', targetId: id, auditId: kagit.auditId });
        await akisIlerledi('CALISMA_KAGIDI', id);
        if (kagit.status === KAGIT.REVIZYON) await this.bildir([kagit.reviewerId], kagit, 'Revize çalışma kâğıdı yüklendi', not, 'info', user);
        return { success: true };
    }

    async islem(id: string, dto: KagitIslemDto, user: any) {
        const { kagit, baglam } = await this.bul(id, user);
        const not = kagitAkisi.denetle(dto.islem, baglam, user, null, dto.not, 'Çalışma kâğıdının');
        const simdi = new Date();
        const degisiklik: Record<Exclude<KagitIslemi, 'YENI_SURUM'>, Prisma.AuditWorkpaperUncheckedUpdateManyInput> = {
            DUZENLEMEYE_AL: { lockedById: user.id, lockedAt: simdi },
            DUZENLEMEYI_BIRAK: { lockedById: null, lockedAt: null },
            GOZDEN_GECIR: { status: KAGIT.INCELENDI, reviewerId: user.id, reviewedAt: simdi },
            ONAYLA: { status: KAGIT.ONAYLANDI, supervisorId: user.id, supervisorApprovedAt: simdi },
            REVIZYON_ISTE: { status: KAGIT.REVIZYON, reviewerId: user.id, reviewedAt: null },
            YENIDEN_AC: { status: KAGIT.REVIZYON, reviewerId: user.id, reviewedAt: null, supervisorId: null, supervisorApprovedAt: null },
            SIL: { isDeleted: true, deletedAt: simdi, deletedById: user.id, deletionReason: not },
        };
        if (dto.islem === 'YENI_SURUM') throw new BadRequestException('Tanımsız işlem.');
        const { count } = await this.prisma.auditWorkpaper.updateMany({
            where: { id, status: kagit.status, version: kagit.version, lockedById: kagit.lockedById, isDeleted: false }, data: degisiklik[dto.islem as Exclude<KagitIslemi, 'YENI_SURUM'>],
        });
        if (!count) throw new ConflictException('Çalışma kâğıdı bu arada değişti. Sayfayı yenileyin.');
        await this.kayitlar.createLog({ action: KAGIT_ISLEMLERI[dto.islem].kayit, details: `${kagit.title}${not ? `. ${not}` : ''}`, targetType: 'AuditWorkpaper', targetId: id, auditId: kagit.auditId });
        if (dto.islem === 'REVIZYON_ISTE' || dto.islem === 'YENIDEN_AC') {
            await this.prisma.reviewNote.create({ data: { text: not!, authorId: user.id, authorName: user.displayName || user.username, type: 'CALISMA_KAGIDI', workpaperId: id } });
        }

        await akisIlerledi('CALISMA_KAGIDI', id);
        if (dto.islem === 'GOZDEN_GECIR' && !ekOnayIster('CALISMA_KAGIDI', 'ONAYLA', kagit.created_at)) await this.bildir(baglam.gozetimSorumlulari, kagit, 'Gözetim onayı bekleyen çalışma kâğıdı', null, 'info', user);
        if (dto.islem === 'ONAYLA') await this.bildir([kagit.preparerId], kagit, 'Çalışma kâğıdınız onaylandı', null, 'success', user);
        if (dto.islem === 'REVIZYON_ISTE') await this.bildir([kagit.preparerId], kagit, 'Çalışma kâğıdınız için revizyon istendi', not, 'warning', user);
        if (dto.islem === 'YENIDEN_AC') await this.bildir([kagit.preparerId], kagit, 'Çalışma kâğıdınız yeniden açıldı', not, 'warning', user);
        return { success: true };
    }

    async dosya(id: string, surum: number | undefined, user: any) {
        const { kagit } = await this.bul(id, user);
        const kaynak = surum === undefined || surum === kagit.version ? kagit : kagit.history.find(h => h.version === surum);
        const yol = kaynak && saklananDosya(kagitKlasoru(kagit.auditId), kaynak.fileUrl);
        if (!yol) throw new NotFoundException('Dosya bulunamadı.');
        const uzanti = path.extname(yol), eski = surum !== undefined && surum !== kagit.version;
        await this.kayitlar.createLog({ action: 'BELGE_GÖRÜNTÜLENDİ', details: `${kagit.title}${eski ? `, ${surum}. sürüm` : ''}`, targetType: 'AuditWorkpaper', targetId: id, auditId: kagit.auditId });
        return { yol, ad: `${kagit.title.toLowerCase().endsWith(uzanti) ? yalin(kagit.title) : kagit.title}${eski ? ` (${surum}. sürüm)` : ''}${uzanti}` };
    }

    private async denetim(id: string, user: any) {
        const d = await this.prisma.audit.findFirst({
            where: { AND: [{ id, isDeleted: false }, gorulebilirDenetim(user)] },
            select: { id: true, auditCode: true, title: true, department: true, status: true, supervisorId: true, period: true, objective: true, scope: true, teamMembers: { where: { aktif: true }, select: { userId: true, rol: true } } },
        });
        if (!d) throw new NotFoundException('Denetim bulunamadı.');
        const gozetimSorumlulari = [...new Set([d.supervisorId, ...d.teamMembers.filter(u => u.rol === EKIP_ROLU.GOZETIM).map(u => u.userId)].filter((k): k is string => !!k))];
        return { ...d, gozetimSorumlulari, gorevliler: [...new Set([...gozetimSorumlulari, ...d.teamMembers.map(u => u.userId)])] };
    }

    private async bul(id: string, user: any) {
        const kagit = await this.prisma.auditWorkpaper.findFirst({ where: { id, isDeleted: false }, include: AYRINTI });
        if (!kagit) throw new NotFoundException('Çalışma kâğıdı bulunamadı.');
        const denetim = await this.denetim(kagit.auditId, user);
        return { kagit, denetim, baglam: (await this.baglamlar([kagit], denetim))(kagit) };
    }

    private async baglamlar(kagitlar: Kagit[], denetim: Denetim): Promise<(k: Kagit) => KagitBaglami> {
        const idler = kagitlar.map(k => k.id);
        const [orneklemler, bulgular] = idler.length ? await Promise.all([
            this.prisma.auditSample.findMany({ where: { populationWorkpaperId: { in: idler } }, select: { populationWorkpaperId: true, title: true } }),
            this.prisma.finding.findMany({ where: { workpaperId: { in: idler }, isDeleted: false }, select: { workpaperId: true, code: true, title: true } }),
        ]) : [[], []];
        const ek = await ekDurumlari(this.prisma, 'CALISMA_KAGIDI', kagitlar);
        return k => {
            const bulgu = bulgular.find(b => b.workpaperId === k.id);
            return {
                durum: k.status, ek: ek(k.id), raporEki: RAPOR_EKI_TURLERI.includes(k.category ?? ''), denetimAcik: !denetimKapali(denetim.status),
                gorevliler: denetim.gorevliler, gozetimSorumlulari: denetim.gozetimSorumlulari,
                hazirlayanlar: [k.preparerId, ...k.history.map(h => h.createdBy)].filter((x): x is string => !!x), gozdenGecirenId: k.status === KAGIT.INCELENDI ? k.reviewerId : null,
                kilitleyen: k.lockedBy && { id: k.lockedBy.id, ad: k.lockedBy.displayName },
                orneklem: orneklemler.find(o => o.populationWorkpaperId === k.id)?.title ?? null, bulgu: bulgu ? bulgu.code ?? bulgu.title : null,
            };
        };
    }

    private async gorunum(k: Kagit, baglam: KagitBaglami, user: any) {
        const yol = saklananDosya(kagitKlasoru(k.auditId), k.fileUrl);
        const kisiler = k.history.length ? await this.prisma.user.findMany({ where: { id: { in: baglam.hazirlayanlar } }, select: KISI.select }) : [];
        return {
            id: k.id, baslik: k.title, aciklama: k.aciklama, tur: k.fileType ?? 'Belge', uzanti: path.extname(k.fileUrl), ekTuru: baglam.raporEki ? k.category : null, durum: baglam.raporEki ? null : k.status, surum: k.version,
            boyut: yol ? (await fs.promises.stat(yol)).size : null,
            hazirlayan: k.preparer?.displayName ?? null, hazirlanma: k.preparedAt ?? k.created_at,
            gozdenGeciren: k.reviewedAt ? k.reviewer?.displayName ?? null : null, gozdenGecirme: k.reviewedAt,
            onaylayan: k.supervisor?.displayName ?? null, onay: k.supervisorApprovedAt,
            duzenleyen: baglam.kilitleyen?.ad ?? null, orneklem: baglam.orneklem,
            notlar: k.notes.map(n => ({ id: n.id, metin: n.text, yazan: n.authorName, tarih: n.created_at })),
            surumler: [
                { surum: k.version, yukleyen: k.preparer?.displayName ?? null, tarih: k.preparedAt ?? k.created_at, not: k.surumNotu },
                ...k.history.map(h => ({ surum: h.version, yukleyen: kisiler.find(u => u.id === h.createdBy)?.displayName ?? null, tarih: h.createdAt, not: h.changeReason })),
            ],
            islemler: kagitAkisi.sunulan(baglam, user, null),
        };
    }

    /** İmzalı rapor denetim tamamlandıktan sonra da eklenir; öteki belgeler sonuçlanmış denetime eklenemez. */
    private async eklenebilir(denetimId: string, ekTuru: string | undefined, user: any) {
        const denetim = await this.denetim(denetimId, user);
        if (!calisabilir(denetim, user)) throw new ForbiddenException('Belgeyi denetimde görevli kişiler ekler.');
        if (denetimKapali(denetim.status) && !(denetim.status === DENETIM.TAMAMLANDI && ekTuru === 'Nihai Rapor')) throw new BadRequestException('Sonuçlanmış denetime belge eklenemez.');
        return denetim;
    }

    private async sakla(denetimId: string, dosya: Express.Multer.File | undefined, bilgi: { title?: string; aciklama?: string | null; category: string }, user: any) {
        const { dosya: saklanan, ad } = dosyayiSakla(dosya, kagitKlasoru(denetimId), KAGIT_UZANTILARI);
        return this.olustur(denetimId, saklanan, { ...bilgi, title: bilgi.title?.trim() || yalin(ad) }, user);
    }

    private async olustur(denetimId: string, dosya: string, bilgi: { title: string; aciklama?: string | null; category: string }, user: any): Promise<Pick<AuditWorkpaper, 'id' | 'title'>> {
        try {
            return await this.prisma.auditWorkpaper.create({
                data: { ...bilgi, auditId: denetimId, fileUrl: ADRES + `${denetimId}/${dosya}`, fileType: dosyaTuru(dosya), status: KAGIT.TASLAK, preparerId: user.id, preparedAt: new Date() }, select: { id: true, title: true },
            });
        } catch (hata) {
            saklananDosyayiSil(kagitKlasoru(denetimId), dosya);
            throw hata;
        }
    }

    private async bildir(alicilar: (string | null)[], kagit: Kagit, title: string, not: string | null, type: 'info' | 'success' | 'warning', user: any) {
        const kimlikler = [...new Set(alicilar)].filter((id): id is string => !!id && id !== user.id);
        await Promise.all(kimlikler.map(userId => this.bildirimler.create({
            userId, title, description: `${kagit.title}${not ? `: ${not}` : ''}`, type, category: 'Çalışma Kâğıdı', module: 'audit', link: `/audit/audits/${kagit.auditId}?tab=attachments`,
        })));
    }
}

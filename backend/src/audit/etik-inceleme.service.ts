import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { EthicsReport, Prisma } from '@prisma/client';
import { etkinYetkili, yetkiliMi } from '../auth/permission.util';
import { akisKurali, ekDurumu } from '../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../common/akis-ayari/ilerleme';
import { aramaKosulu } from '../common/arama';
import { sifrele, sifreCoz, SIFRE_COZULEMEDI } from '../common/field-crypto';
import { gunAnahtari, kalanGun } from '../common/is-gunu';
import { AuditLogService } from '../common/logs/audit-log.service';
import { bildir } from '../common/notification/bildir';
import { NotificationService } from '../common/notification/notification.service';
import { buildPaginatedResponse, parsePaginationParams } from '../common/pagination.util';
import { PrismaService } from '../common/prisma.service';
import { epostaEkle } from '../eposta/kuyruk';
import { gorulebilirBulgu, gorulebilirDenetim } from './audit-access.util';
import { EtikAtamaDto, EtikBeyanDto, EtikBilgisiDto, EtikGizlemeDto, EtikIslemDto, EtikKapatmaDto, EtikListesiDto, EtikSonucuDto, IncelemedenKapatDto } from './dto/ethics.dto';
import { ETIK, ETIK_INCELEYENDE, ETIK_ISLEMLERI, ETIK_SONUCLARI, etikAkisi, EtikBaglami, EtikIslemi, INCELENMEME_NEDENLERI, SURE_KURALI } from './etik-akisi';
import { dosyaAdi, ekiSakla, EtikEki } from './etik-ekleri';
import { adiGecenler, etikYetkilileri, GIZLI, gorebilir } from './etik-gizlilik';

const GUN = 86400000;
/** Süresi bu kadar gün ya da daha az kalan bildirim "yaklaşan" sayılır. */
const YAKLASAN = 3;
export const etikAdresi = (id: string) => `/audit/ethics/${id}`;
const kisiAlanlari = { select: { id: true, displayName: true, title: true } } as const;
const SAHIBI = ['Bildirim sahibi', 'ANONYMOUS', 'SYSTEM_ANONYMOUS'];
const bol = (x?: string) => (x ?? '').split(',').filter(Boolean);
type Veri = Prisma.EthicsReportUncheckedUpdateInput;

/** Önceliğe göre son gün. Bildirim kuruma ulaştığı günden sayılır. */
export const etikSonGunu = (oncelik: string, gelis: Date, acilis = new Date()) => new Date(gelis.getTime() + akisKurali('ETIK_BILDIRIM', SURE_KURALI[oncelik] ?? 'SURE_ORTA', acilis) * GUN);

/**
 * Bildirimlerin incelenmesi: liste, kayıt, akış ve gizleme.
 * Bildirimde adı geçen yetkili kaydı hiçbir uçtan göremez, ona "bulunamadı" yanıtı döner.
 */
@Injectable()
export class EtikIncelemeService implements OnModuleInit {
    private readonly logger = new Logger('Etik bildirimler');

    constructor(private prisma: PrismaService, private kayitlar: AuditLogService, private bildirimler: NotificationService) { }

    onModuleInit() {
        akisBagla('ETIK_BILDIRIM', {
            targetType: 'ETHICS', gizli: true, notYaz: (id, islem, not, yazanId) => this.notYaz(id, `${islem}\n${not}`, yazanId),
            // Kullanıcı verilmemişse ortak hatırlatma işi okuyordur; kişilere gitmeden önce her biri için yeniden sorulur.
            oku: async (id, user) => { const b = user?.id ? await this.bul(id, user) : await this.prisma.ethicsReport.findUnique({ where: { id } }); if (!b) throw new NotFoundException('Bildirim bulunamadı.'); return { baglam: await this.baglam(b), ad: b.recordNo ?? 'Etik bildirim', link: etikAdresi(id) }; },
            bekleyenler: async durumlar => (await this.prisma.ethicsReport.findMany({ where: { status: { in: durumlar } }, select: { id: true, status: true, created_at: true } })).map(b => ({ id: b.id, durum: b.status, created_at: b.created_at })),
        });
    }

    // ---- Erişim ----

    private gorur = (user: any): Prisma.EthicsReportWhereInput => ({ AND: [gorebilir(user.id), yetkiliMi(user, 'ETHICS:VIEW_ALL') ? {} : { assigneeId: user.id }] });

    private async bul(id: string, user: any): Promise<EthicsReport> {
        const b = await this.prisma.ethicsReport.findFirst({ where: { AND: [{ id }, this.gorur(user)] } });
        if (!b) throw new NotFoundException('Bildirim bulunamadı.');
        return b;
    }

    /** Kendisine atanan bildirimin içeriğini kişi, çıkar çatışması olmadığını beyan edince görür. */
    private icerigiGorur = (b: Pick<EthicsReport, 'assigneeId' | 'assigneeConflictDeclared'>, user: any) => yetkiliMi(user, 'ETHICS:VIEW_ALL') || (b.assigneeId === user.id && b.assigneeConflictDeclared);

    /** Bildirim üzerinde çalışabilecek kişi: içeriğini görür, inceler ya da atama yapar. */
    private async calisabilir(id: string, user: any) {
        const b = await this.bul(id, user);
        if (!this.icerigiGorur(b, user) || (b.assigneeId === user.id && !b.assigneeConflictDeclared)) throw new ForbiddenException('Önce çıkar çatışması beyanınızı verin.');
        if (b.status === ETIK.KAPANDI) throw new ConflictException('Kapanan bildirime mesaj, not ve belge eklenemez. Gerekiyorsa bildirimi yeniden açın.');
        return b;
    }

    private gizlenenler = async (id: string) => (await this.prisma.etikGizlenen.findMany({ where: { reportId: id, kaynak: { not: GIZLI.ACILDI } }, select: { userId: true } })).map(g => g.userId);

    private async baglam(b: EthicsReport): Promise<EtikBaglami> {
        const kapatabilen = b.status === ETIK.ONAYDA ? await this.prisma.user.count({ where: { AND: [etkinYetkili('ETHICS:CLOSE'), { id: { notIn: [b.sunanId ?? '', ...await this.gizlenenler(b.id)] } }] } }) : 0;
        return { durum: b.status, ek: await ekDurumu(this.prisma, 'ETIK_BILDIRIM', b), atananId: b.assigneeId, sunanId: b.sunanId, baskaYetkili: kapatabilen > 0 };
    }

    /** Etik yetkililerine haber verir. Bildirimi göremeyen kişiye bildirimin varlığı bile söylenmez. */
    async yetkililereBildir(id: string, yetki: 'ETHICS:ASSIGN' | 'ETHICS:CLOSE' | 'ETHICS:VIEW_ALL', title: string, description: string, haric: (string | null)[] = []) {
        await this.bildirimler.notifyByPermission(yetki, { title, description, type: 'warning', category: 'Etik', link: etikAdresi(id) }, [...await this.gizlenenler(id), ...haric.filter((x): x is string => !!x)]);
    }
    private kisiyeBildir = (id: string, kisiId: string | null, title: string, description: string, type: 'warning' | 'info' = 'warning') => bildir(this.prisma, [kisiId], { title, description, type, category: 'Etik', link: etikAdresi(id) });

    // ---- Liste ----

    async listele(f: EtikListesiDto, user: any) {
        const { page, pageSize, skip, take } = parsePaginationParams(f), kendi = this.gorur(user), bugun = Date.parse(`${gunAnahtari(new Date())}T00:00:00+03:00`);
        const acik: Prisma.EthicsReportWhereInput = { status: { not: ETIK.KAPANDI } };
        const SURE: Record<string, Prisma.EthicsReportWhereInput> = {
            GECIKTI: { ...acik, slaDeadline: { lt: new Date(bugun) } }, YAKLASIYOR: { ...acik, slaDeadline: { gte: new Date(bugun), lt: new Date(bugun + (YAKLASAN + 1) * GUN) } },
        };
        const coklu = (alan: keyof Prisma.EthicsReportWhereInput, x?: string) => (bol(x).length ? { [alan]: { in: bol(x) } } : {});
        const where: Prisma.EthicsReportWhereInput = {
            AND: [kendi, coklu('status', f.durum), coklu('priority', f.oncelik), coklu('type', f.konu), coklu('source', f.kaynak), coklu('assigneeId', f.inceleyen), bol(f.sure).length ? { OR: bol(f.sure).flatMap(s => SURE[s] ?? []) } : {}, aramaKosulu(f.ara, ['recordNo', 'type'])],
        };
        const say = (w: Prisma.EthicsReportWhereInput) => this.prisma.ethicsReport.count({ where: { AND: [kendi, w] } });
        const [items, total, yeni, incelemede, onayda, geciken, konular, sonuclar, inceleyenler] = await Promise.all([
            this.prisma.ethicsReport.findMany({
                where, skip, take, orderBy: [{ [f.sortBy ?? 'created_at']: f.sortDir ?? 'desc' }, { id: 'asc' }],
                select: { id: true, recordNo: true, type: true, priority: true, status: true, source: true, slaDeadline: true, gelisTarihi: true, created_at: true, closedAt: true, investigationOutcome: true, assignee: kisiAlanlari },
            }),
            this.prisma.ethicsReport.count({ where }), say({ status: ETIK.YENI }), say({ status: { in: ETIK_INCELEYENDE } }), say({ status: ETIK.ONAYDA }), say(SURE.GECIKTI),
            this.prisma.ethicsReport.groupBy({ by: ['type'], where: kendi, _count: true }), this.prisma.ethicsReport.groupBy({ by: ['investigationOutcome'], where: { AND: [kendi, { status: ETIK.KAPANDI }] }, _count: true }),
            this.prisma.user.findMany({ where: { assignedEthics: { some: kendi } }, select: { id: true, displayName: true }, orderBy: { displayName: 'asc' } }),
        ]);
        const dagilim = (g: { ad: string | null; adet: number }[]) => g.map(x => ({ ad: x.ad ?? 'Sonuç yazılmamış', adet: x.adet })).sort((a, b) => b.adet - a.adet);
        return {
            ...buildPaginatedResponse(items.map(({ gelisTarihi, created_at, ...b }) => ({ ...b, gelis: gelisTarihi ?? created_at, sure: this.sure(b) })), total, page, pageSize),
            ozet: { yeni, incelemede, onayda, geciken },
            dagilim: { konular: dagilim(konular.map(k => ({ ad: k.type, adet: k._count }))), sonuclar: dagilim(sonuclar.map(s => ({ ad: s.investigationOutcome, adet: s._count }))) },
            inceleyenler,
        };
    }

    private sure({ status, slaDeadline }: Pick<EthicsReport, 'status' | 'slaDeadline'>) {
        if (status === ETIK.KAPANDI || !slaDeadline) return null;
        const kalan = kalanGun(slaDeadline);
        return { sonGun: gunAnahtari(slaDeadline), kalan, durum: kalan < 0 ? 'GECIKTI' : kalan <= YAKLASAN ? 'YAKLASIYOR' : 'NORMAL' };
    }

    // ---- Kayıt ----

    async getir(id: string, user: any) {
        const b = await this.bul(id, user), icerik = this.icerigiGorur(b, user), sonuclu = ([ETIK.ONAYDA, ETIK.KAPANDI] as string[]).includes(b.status);
        const [assignee, sunan, kapatan, mesajlar, ekler, notlar, gizlenen, denetimler, bulgu, gecmis, islemler] = await Promise.all([
            this.kisi(b.assigneeId), this.kisi(b.sunanId), this.kisi(b.closedById),
            icerik ? this.prisma.ethicsMessage.findMany({ where: { reportId: id }, orderBy: { created_at: 'asc' }, include: { sender: kisiAlanlari } }) : [],
            icerik ? this.prisma.ethicsEvidence.findMany({ where: { reportId: id }, orderBy: { created_at: 'asc' } }) : [],
            icerik ? this.prisma.ethicsInvestigationNote.findMany({ where: { reportId: id }, orderBy: { created_at: 'desc' }, include: { author: kisiAlanlari } }) : [],
            yetkiliMi(user, 'ETHICS:VIEW_ALL', 'ETHICS:ASSIGN') ? this.prisma.etikGizlenen.findMany({ where: { reportId: id, kaynak: { not: GIZLI.ACILDI } }, include: { user: kisiAlanlari }, orderBy: { created_at: 'asc' } }) : [],
            icerik ? this.prisma.audit.findMany({ where: { AND: [gorulebilirDenetim(user), { isDeleted: false, linkedEthicsReports: { some: { id } } }] }, select: { id: true, auditCode: true, title: true } }) : [],
            icerik && b.linkedFindingId ? this.prisma.finding.findFirst({ where: { AND: [gorulebilirBulgu(user), { id: b.linkedFindingId, isDeleted: false }] }, select: { id: true, code: true, title: true } }) : null,
            icerik ? this.kayitlar.getHistory({ targetType: 'ETHICS', targetId: id }, true) : [],
            this.baglam(b).then(x => etikAkisi.sunulan(x, user, null)),
        ]);
        const yukleyenler = new Map(await Promise.all([...new Set(ekler.map(e => e.uploadedBy))].map(async k => [k, await this.kisi(k)] as const)));
        return {
            id, recordNo: b.recordNo, type: b.type, priority: b.priority, status: b.status, source: b.source, anonymous: b.anonymous, gelis: b.gelisTarihi ?? b.created_at, created_at: b.created_at, updated_at: b.updated_at,
            assignee, assignedAt: b.assignedAt, beyanVerildi: b.assigneeConflictDeclared, sure: this.sure(b), adiGecenler: sifreCoz(b.adiGecenler), icerikAcik: icerik,
            ...(icerik && { name: sifreCoz(b.name), email: sifreCoz(b.email), phone: sifreCoz(b.phone), description: sifreCoz(b.description) }),
            // İade edilen sonuç, yeniden sunulurken pencereye dolu gelir.
            sonuc: icerik && b.investigationOutcome ? { ad: b.investigationOutcome, ozet: sifreCoz(b.closingSummary), disiplin: this.disiplin(b), gecerli: sonuclu, sunan, sunulma: b.sunulmaTarihi } : null,
            kapatan, closedAt: b.closedAt, denetimler, bulgu, islemler, sonuclar: ETIK_SONUCLARI, nedenler: INCELENMEME_NEDENLERI,
            mesajlar: mesajlar.map(m => ({ id: m.id, metin: sifreCoz(m.content), sahibinden: m.isFromReporter, yazan: m.sender, created_at: m.created_at })),
            notlar: notlar.map(n => ({ id: n.id, metin: sifreCoz(n.content), yazan: n.author, created_at: n.created_at })),
            ekler: ekler.map(e => ({ id: e.id, ad: e.fileName, dosya: dosyaAdi(e.fileUrl), tur: e.fileType, boyut: e.fileSize, kurumdan: e.isInternal, yukleyen: yukleyenler.get(e.uploadedBy) ?? null, created_at: e.created_at })),
            gizlenenler: gizlenen.map(g => ({ ...g.user, kendiliginden: g.kaynak === GIZLI.OTOMATIK })),
            gecmis: gecmis.map(k => ({
                ...k,
                // Eski kayıtlarda kalan IP özeti, tarayıcı bilgisi, takip kodu ve mesaj parçası gösterilmez.
                details: (k.details || '').replace(/\.? ?(IP Hash|Uploader Hash):.*$/, '.').replace(/ ?\(?Takip Kodu:.*$/, '').replace(/(mesaj gönderildi|notu eklendi): ".*$/s, '$1.'),
                user: SAHIBI.includes(k.user) ? 'Bildirim sahibi' : k.user,
            })),
            yazabilir: icerik && b.status !== ETIK.KAPANDI && yetkiliMi(user, 'ETHICS:INVESTIGATE', 'ETHICS:ASSIGN'), epostasiVar: !!b.email,
        };
    }

    private kisi = (id: string | null | undefined) => (id ? this.prisma.user.findUnique({ where: { id }, ...kisiAlanlari }) : null);
    private disiplin(b: Pick<EthicsReport, 'disciplinaryAction' | 'disciplinaryActionDetails'>) {
        const [ad, ...aciklama] = (sifreCoz(b.disciplinaryActionDetails) ?? '').split('\n');
        return b.disciplinaryAction ? { oneri: ad || 'Öneri yazılmamış', aciklama: aciklama.join('\n') || null } : { oneri: null, aciklama: [ad, ...aciklama].join('\n') || null };
    }

    /** İnceleme verilebilecek kişiler. Bildirimi göremeyen ya da bildirimin sahibi olan kişi nedeniyle birlikte döner. */
    async adaylar(id: string, user: any) {
        await this.denetle(id, ['ATA', 'ATAMAYI_DEGISTIR'], user);
        return this.adaylariBul(id);
    }
    private async adaylariBul(id: string) {
        const [kisiler, gizli] = await Promise.all([
            this.prisma.user.findMany({ where: etkinYetkili('ETHICS:INVESTIGATE'), select: { id: true, displayName: true, title: true, _count: { select: { assignedEthics: { where: { status: { in: ETIK_INCELEYENDE } } } } } }, orderBy: { displayName: 'asc' } }),
            this.prisma.etikGizlenen.findMany({ where: { reportId: id, kaynak: { not: GIZLI.ACILDI } } }),
        ]);
        return kisiler.map(({ _count, ...k }) => ({ ...k, acikIs: _count.assignedEthics, engel: gizli.some(g => g.userId === k.id) ? 'Bu bildirimi göremez' : null }));
    }

    /** Sonuca bağlanabilecek denetim ve bulgular. İnceleyen yalnızca görebildiği kayıtları seçer. */
    async baglanabilir(id: string, user: any) {
        await this.denetle(id, ['SONUC_SUN'], user);
        const [denetimler, bulgular] = await Promise.all([
            this.prisma.audit.findMany({ where: { AND: [gorulebilirDenetim(user), { isDeleted: false }] }, orderBy: { created_at: 'desc' }, take: 500, select: { id: true, auditCode: true, title: true } }),
            this.prisma.finding.findMany({ where: { AND: [gorulebilirBulgu(user), { isDeleted: false }] }, orderBy: { created_at: 'desc' }, take: 500, select: { id: true, code: true, title: true } }),
        ]);
        return { denetimler: denetimler.map(d => ({ id: d.id, ad: [d.auditCode, d.title].filter(Boolean).join(' ') })), bulgular: bulgular.map(b => ({ id: b.id, ad: [b.code, b.title].filter(Boolean).join(' ') })) };
    }

    /** Göremeyecek kişileri seçerken gösterilen etik yetkilileri */
    async yetkililer(id: string, user: any) {
        await this.denetle(id, ['GIZLE'], user);
        const gizli = await this.gizlenenler(id);
        return (await etikYetkilileri(this.prisma)).map(({ email: _e, ...k }) => ({ ...k, gizli: gizli.includes(k.id) }));
    }

    // ---- Akış ----

    private async denetle(id: string, islemler: EtikIslemi[], user: any, not?: string) {
        const b = await this.bul(id, user), baglam = await this.baglam(b), islem = islemler.find(i => ETIK_ISLEMLERI[i].kaynak.includes(b.status)) ?? islemler[0];
        return { b, islem, not: etikAkisi.denetle(islem, baglam, user, null, not, 'Bildirimin') };
    }

    /** Durum bu sırada değiştiyse yazmaz. Gerekçe yalnızca inceleme notlarında, şifreli durur; işlem kaydına yazılmaz. */
    private async yaz(b: EthicsReport, islem: EtikIslemi, user: any, data: Veri, not?: string | null) {
        const { count } = await this.prisma.ethicsReport.updateMany({ where: { id: b.id, status: b.status, updated_at: b.updated_at }, data });
        if (!count) throw new ConflictException('Bildirim bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        const { kayit } = ETIK_ISLEMLERI[islem];
        if (not) await this.notYaz(b.id, `${kayit}.\n${not}`, user.id);
        await this.kayitlar.createLog({ action: kayit, details: data.status && data.status !== b.status ? `${b.status} → ${data.status}` : '', targetType: 'ETHICS', targetId: b.id });
        await akisIlerledi('ETIK_BILDIRIM', b.id);
    }

    private notYaz = (reportId: string, metin: string, authorId: string) => this.prisma.ethicsInvestigationNote.create({ data: { reportId, authorId, content: sifrele(metin)! } });

    async ata(id: string, { kisiId, gerekce, oncelik }: EtikAtamaDto, user: any) {
        const { b, islem } = await this.denetle(id, ['ATA', 'ATAMAYI_DEGISTIR'], user), degisim = islem === 'ATAMAYI_DEGISTIR';
        if (degisim && (gerekce?.length ?? 0) < 10) throw new BadRequestException('Değişikliğin gerekçesi için en az 10 karakter yazın.');
        if (!degisim && !oncelik) throw new BadRequestException('Öncelik seçin.');
        if (kisiId === b.assigneeId) throw new BadRequestException('Bildirim zaten bu kişide.');
        const aday = (await this.adaylariBul(id)).find(k => k.id === kisiId);
        if (!aday) throw new BadRequestException('Seçilen kişi etik bildirim inceleyemez.');
        if (aday.engel) throw new BadRequestException('Bildirimde adı geçen ya da çıkar çatışması olan kişi inceleyemez.');
        await this.yaz(b, islem, user, {
            status: ETIK.BEYANDA, assigneeId: kisiId, assignedAt: new Date(), assigneeConflictDeclared: false, sunanId: null, sunulmaTarihi: null, ...(!degisim && { priority: oncelik, slaDeadline: this.yeniSonGun(b, oncelik!), ...SONUCSUZ }),
        }, degisim ? gerekce : null);
        await this.kisiyeBildir(id, kisiId, 'Etik bildirim size atandı', `${b.recordNo}: incelemeye başlamadan önce çıkar çatışması beyanınızı verin.`);
        if (degisim) await this.kisiyeBildir(id, b.assigneeId, 'Etik bildirim başka birine verildi', `${b.recordNo}: inceleme artık sizde değil.`, 'info');
        return { id };
    }

    /** Devir ekranından gelen iş; gerekçesi devrin gerekçesidir. */
    devret = (id: string, kisiId: string, user: any) => this.ata(id, { kisiId, gerekce: 'İşlerin devri nedeniyle.' }, user);

    /** Öncelik değişince sürenin başlangıcı aynı kalır, yalnızca gün sayısı değişir. */
    private yeniSonGun(b: EthicsReport, oncelik: string) {
        if (oncelik === b.priority && b.slaDeadline) return b.slaDeadline;
        const sifir = new Date(0), gun = (o: string) => etikSonGunu(o, sifir, b.created_at).getTime();
        return new Date((b.slaDeadline?.getTime() ?? (b.gelisTarihi ?? b.created_at).getTime() + gun(b.priority)) - gun(b.priority) + gun(oncelik));
    }

    async beyan(id: string, { catisma, aciklama }: EtikBeyanDto, user: any) {
        const { b } = await this.denetle(id, ['BEYAN_VER'], user);
        if (!catisma) {
            await this.yaz(b, 'BEYAN_VER', user, { status: ETIK.INCELENIYOR, assigneeConflictDeclared: true });
            return { id };
        }
        if ((aciklama?.length ?? 0) < 10) throw new BadRequestException('Çıkar çatışmanızı en az 10 karakterle açıklayın.');
        await this.yaz(b, 'BEYAN_VER', user, { status: ETIK.YENI, assigneeId: null, assignedAt: null, assigneeConflictDeclared: false }, `Çıkar çatışması olduğunu bildirdi: ${aciklama}`);
        await this.gizle(id, [user.id], GIZLI.ELLE);
        await this.yetkililereBildir(id, 'ETHICS:ASSIGN', 'Etik bildirim yeniden atama bekliyor', `${b.recordNo}: atanan kişi çıkar çatışması olduğunu bildirdi.`);
        // Bildirimi artık göremez; ekran listeye döner.
        return { id: null };
    }

    async sonucSun(id: string, dto: EtikSonucuDto, user: any) {
        const { b } = await this.denetle(id, ['SONUC_SUN'], user), dogru = dto.sonuc.includes('Doğrulandı');
        if (!dogru && dto.disiplin) throw new BadRequestException('Doğrulanmayan bildirimde disiplin önerisi yazılmaz.');
        if (dogru && !dto.disiplin && (dto.disiplinAciklamasi?.length ?? 0) < 20) throw new BadRequestException('Disiplin önerisi yoksa nedenini en az 20 karakterle yazın.');
        const denetimler = [...new Set(dto.denetimler ?? [])];
        if (denetimler.length && await this.prisma.audit.count({ where: { AND: [gorulebilirDenetim(user), { id: { in: denetimler }, isDeleted: false }] } }) !== denetimler.length) throw new BadRequestException('Seçilen denetimlerden biri bulunamadı.');
        if (dto.bulguId && !await this.prisma.finding.count({ where: { AND: [gorulebilirBulgu(user), { id: dto.bulguId, isDeleted: false }] } })) throw new BadRequestException('Seçilen bulgu bulunamadı.');
        const disiplin = dogru ? [dto.disiplin, dto.disiplinAciklamasi].filter(Boolean).join('\n') : null;
        await this.yaz(b, 'SONUC_SUN', user, {
            status: ETIK.ONAYDA, investigationOutcome: dto.sonuc, closingSummary: sifrele(dto.ozet), disciplinaryAction: !!dto.disiplin, disciplinaryActionDetails: disiplin ? sifrele(disiplin) : null, linkedFindingId: dto.bulguId || null, sunanId: user.id, sunulmaTarihi: new Date(),
        });
        await this.prisma.ethicsReport.update({ where: { id }, data: { linkedAudits: { set: denetimler.map(x => ({ id: x })) } } });
        await this.yetkililereBildir(id, 'ETHICS:CLOSE', 'Etik bildirimin sonucu onay bekliyor', `${b.recordNo}: incelemenin sonucu onaya sunuldu.`, [user.id]);
        return { id };
    }

    async incelemedenKapat(id: string, { neden, aciklama }: IncelemedenKapatDto, user: any) {
        const { b } = await this.denetle(id, ['INCELEMEDEN_KAPAT'], user);
        await this.yaz(b, 'INCELEMEDEN_KAPAT', user, { status: ETIK.ONAYDA, ...SONUCSUZ, investigationOutcome: neden, closingSummary: sifrele(aciklama), sunanId: user.id, sunulmaTarihi: new Date() });
        const haric = [user.id, ...await this.gizlenenler(id)];
        // Kapatmayı onaylayacak başka yetkili yoksa bildirimi gören herkes bilir ki kayıt sessizce kapanmasın.
        const baska = await this.prisma.user.count({ where: { AND: [etkinYetkili('ETHICS:CLOSE'), { id: { notIn: haric } }] } });
        await this.yetkililereBildir(id, baska ? 'ETHICS:CLOSE' : 'ETHICS:VIEW_ALL', 'Etik bildirim incelenmeden kapatılacak', `${b.recordNo}: gerekçesini okuyup onaylayın ya da iade edin.`, [user.id]);
        return { id };
    }

    async kapat(id: string, { yanit }: EtikKapatmaDto, user: any) {
        const { b } = await this.denetle(id, ['KAPAT'], user), istenmeyen = b.investigationOutcome === INCELENMEME_NEDENLERI[2];
        if (!istenmeyen && (yanit?.length ?? 0) < 20) throw new BadRequestException('Bildirim sahibine yazılacak yanıt için en az 20 karakter yazın.');
        await this.yaz(b, 'KAPAT', user, { status: ETIK.KAPANDI, closedAt: new Date(), closedById: user.id });
        if (yanit) await this.sahibineYaz(b, yanit, user);
        if (b.sunanId !== user.id) await this.kisiyeBildir(id, b.sunanId, 'Etik bildirim kapatıldı', `${b.recordNo}: sunduğunuz sonuç onaylandı.`, 'info');
        return { id };
    }

    async bilgiDuzenle(id: string, dto: EtikBilgisiDto, user: any) {
        const { b } = await this.denetle(id, ['BILGI_DUZENLE'], user), oncelik = dto.oncelik !== b.priority;
        if (oncelik && (dto.gerekce?.length ?? 0) < 10) throw new BadRequestException('Öncelik, inceleme süresini değiştirir. Gerekçesini en az 10 karakterle yazın.');
        const satirlar = [oncelik && `Öncelik: ${b.priority} → ${dto.oncelik}`, dto.konu !== b.type && `Konu: ${b.type} → ${dto.konu}`, dto.gerekce].filter(Boolean);
        await this.yaz(b, 'BILGI_DUZENLE', user, { type: dto.konu, priority: dto.oncelik, slaDeadline: this.yeniSonGun(b, dto.oncelik), adiGecenler: dto.adiGecenler ? sifrele(dto.adiGecenler) : null }, satirlar.join('\n') || null);
        await this.adiGecenleriGizle(id);
        return { id };
    }

    async islem(id: string, { islem, not }: EtikIslemDto, user: any) {
        const ad = islem as EtikIslemi;
        if (ETIK_ISLEMLERI[ad].pencere) throw new BadRequestException('Bu işlem kendi penceresinden yapılır.');
        const { b, not: gerekce } = await this.denetle(id, [ad], user, not);
        if (ad === 'SONUCU_GERI_CEK') await this.yaz(b, ad, user, { status: b.assigneeId ? ETIK.INCELENIYOR : ETIK.YENI, sunanId: null, sunulmaTarihi: null });
        else {
            const sahibi = await this.inceleyebilir(b), eskiSonuc = ad === 'YENIDEN_AC' && [`Önceki sonuç: ${b.investigationOutcome ?? '-'}`, sifreCoz(b.closingSummary), this.disiplin(b).oneri && `Disiplin önerisi: ${this.disiplin(b).oneri}`].filter(Boolean).join('\n');
            await this.yaz(b, ad, user, {
                status: sahibi ? ETIK.INCELENIYOR : ETIK.YENI, sunanId: null, sunulmaTarihi: null, ...(!sahibi && { assigneeId: null, assignedAt: null, assigneeConflictDeclared: false }),
                // Yeniden açılan bildirimin süresi bugünden sayılır.
                ...(ad === 'YENIDEN_AC' && { ...SONUCSUZ, closedAt: null, closedById: null, slaDeadline: etikSonGunu(b.priority, new Date(), b.created_at) }),
            }, [gerekce, eskiSonuc].filter(Boolean).join('\n'));
            const [baslik, metin] = ad === 'IADE_ET' ? ['Etik bildirimin sonucu iade edildi', 'gerekçesi inceleme notlarında.'] : ['Etik bildirim yeniden açıldı', 'yeniden incelenecek.'];
            if (sahibi) await this.kisiyeBildir(id, b.assigneeId, baslik, `${b.recordNo}: ${metin}`);
            else await this.yetkililereBildir(id, 'ETHICS:ASSIGN', baslik, `${b.recordNo}: atama bekliyor.`, [user.id]);
        }
        return { id };
    }

    /** Bildirimin atandığı kişi hâlâ inceleyebilir mi? Ayrılmış, yetkisi alınmış ya da gizlenmiş olabilir. */
    private inceleyebilir = async (b: EthicsReport) => !!b.assigneeId && (await this.prisma.user.count({ where: { AND: [etkinYetkili('ETHICS:INVESTIGATE'), { id: b.assigneeId }] } })) > 0 && !(await this.gizlenenler(b.id)).includes(b.assigneeId);

    // ---- Gizleme ----

    /**
     * Bildirimde adı geçen ya da bildirimi kendisi yapan yetkililer bildirimi göremez.
     * Bildirim açılınca, sahibinden mesaj gelince ve adı geçenler düzenlenince çalışır. Yetkilinin elle açtığı kişiye dokunmaz.
     */
    async adiGecenleriGizle(id: string) {
        const b = await this.prisma.ethicsReport.findUniqueOrThrow({ where: { id }, include: { messages: { where: { isFromReporter: true }, select: { content: true } }, gizlenenler: true } });
        const kisiler = await etikYetkilileri(this.prisma), coz = (x: string | null) => { const m = sifreCoz(x); return m && m !== SIFRE_COZULEMEDI ? m : ''; };
        const metin = [b.description, b.adiGecenler, ...b.messages.map(m => m.content)].map(coz).join('\n'), adres = coz(b.email).toLowerCase();
        const sahibi = b.anonymous || !adres ? [] : kisiler.filter(k => k.email?.toLowerCase() === adres).map(k => k.id);
        await this.gizle(id, [...adiGecenler(metin, kisiler), ...sahibi].filter(k => !b.gizlenenler.some(g => g.userId === k)), GIZLI.OTOMATIK);
    }

    private async gizle(id: string, kisiler: string[], kaynak: string) {
        for (const userId of new Set(kisiler)) await this.prisma.etikGizlenen.upsert({ where: { reportId_userId: { reportId: id, userId } }, create: { reportId: id, userId, kaynak }, update: { kaynak } });
        if (!kisiler.length) return;
        await this.kayitlar.createLog({ action: 'Bildirim bazı yetkililere kapatıldı', details: `${new Set(kisiler).size} kişi bildirimi göremez.`, targetType: 'ETHICS', targetId: id });
        const { count } = await this.prisma.ethicsReport.updateMany({ where: { id, assigneeId: { in: kisiler }, status: { not: ETIK.KAPANDI } }, data: { status: ETIK.YENI, assigneeId: null, assignedAt: null, assigneeConflictDeclared: false, sunanId: null, sunulmaTarihi: null } });
        if (!count) return;
        await akisIlerledi('ETIK_BILDIRIM', id);
        await this.yetkililereBildir(id, 'ETHICS:ASSIGN', 'Etik bildirim yeniden atama bekliyor', 'İnceleyen kişi bildirimi artık göremiyor. Başka birini seçin.');
    }

    async gizlemeyiDuzenle(id: string, { kisiler = [], gerekce }: EtikGizlemeDto, user: any) {
        const { b } = await this.denetle(id, ['GIZLE'], user), yetkililer = await etikYetkilileri(this.prisma), gizli = await this.gizlenenler(id);
        if (kisiler.includes(user.id)) throw new BadRequestException('Kendinizi seçemezsiniz. Çıkar çatışmanız varsa bildirimi başka bir yetkiliye bırakın.');
        const eklenen = yetkililer.filter(k => kisiler.includes(k.id) && !gizli.includes(k.id)), acilan = yetkililer.filter(k => gizli.includes(k.id) && !kisiler.includes(k.id));
        if (!eklenen.length && !acilan.length) throw new BadRequestException('Seçim değişmedi.');
        // Bildirimi tek başına elinde tutmak için ötekilere kapatmak mümkün değildir.
        const kalan = await this.prisma.user.count({ where: { AND: [etkinYetkili('ETHICS:VIEW_ALL'), { id: { notIn: [user.id, ...kisiler] } }] } });
        if (eklenen.length && !kalan) throw new BadRequestException('Bildirimi sizden başka görebilecek bir yetkili kalmalı.');
        const adlar = (k: typeof yetkililer) => k.map(x => x.displayName).join(', ');
        await this.yaz(b, 'GIZLE', user, { updated_at: new Date() }, [eklenen.length && `Göremeyecekler: ${adlar(eklenen)}`, acilan.length && `Yeniden görebilecekler: ${adlar(acilan)}`, gerekce].filter(Boolean).join('\n'));
        for (const k of acilan) await this.prisma.etikGizlenen.update({ where: { reportId_userId: { reportId: id, userId: k.id } }, data: { kaynak: GIZLI.ACILDI } });
        await this.gizle(id, eklenen.map(k => k.id), GIZLI.ELLE);
        await this.yetkililereBildir(id, 'ETHICS:VIEW_ALL', 'Etik bildirimi göremeyecek kişiler değişti', `${b.recordNo}: gerekçesi inceleme notlarında.`, [user.id]);
        return { id };
    }

    // ---- Mesaj, not ve belge ----

    async mesaj(id: string, metin: string, user: any) {
        await this.sahibineYaz(await this.calisabilir(id, user), metin, user);
        return { id };
    }

    private async sahibineYaz(b: EthicsReport, metin: string, user: any) {
        await this.prisma.ethicsMessage.create({ data: { reportId: b.id, content: sifrele(metin)!, senderId: user.id, isFromReporter: false } });
        // Mesajın metni işlem kaydına yazılmaz; kaydı görebilen herkes etik yetkilisi değildir.
        await this.kayitlar.createLog({ action: 'MESSAGE_SENT', details: 'Bildirim sahibine mesaj gönderildi.', targetType: 'ETHICS', targetId: b.id });
        const eposta = sifreCoz(b.email);
        if (!eposta || eposta === SIFRE_COZULEMEDI) return;
        await epostaEkle(this.prisma, 'ETIK_YANIT', { kime: [eposta], alanlar: { Yanıt: metin }, yol: '/ethics', yanitlanan: b.emailMessageId?.startsWith('<') ? b.emailMessageId : undefined, gonderenId: user.id, hedef: { tur: 'ETHICS', id: b.id } })
            .catch(hata => this.logger.error('Bildirim sahibine e-posta gönderilemedi.', hata?.code || hata?.name));
    }

    async not(id: string, metin: string, user: any) {
        await this.calisabilir(id, user);
        await this.notYaz(id, metin, user.id);
        await this.kayitlar.createLog({ action: 'ETHICS_NOTE_ADDED', details: '', targetType: 'ETHICS', targetId: id });
        return { id };
    }

    async belge(id: string, dosya: EtikEki | undefined, user: any) {
        await this.calisabilir(id, user);
        if (!dosya) throw new BadRequestException('Dosya seçin.');
        await ekiSakla(this.prisma, id, dosya, { yukleyenId: user.id, icDosya: true });
        await this.kayitlar.createLog({ action: 'EVIDENCE_UPLOADED', details: 'İncelemede bulunan belge eklendi.', targetType: 'ETHICS', targetId: id });
        return { id };
    }
}

const SONUCSUZ = { investigationOutcome: null, closingSummary: null, disciplinaryAction: null, disciplinaryActionDetails: null } as const;

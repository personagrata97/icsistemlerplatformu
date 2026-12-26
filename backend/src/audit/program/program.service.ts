import { ekDurumlari, ekDurumu, ekOnayIster } from '../../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../../common/akis-ayari/ilerleme';
import type { EkDurum } from '../../common/akis-ayari/tanim';
import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { KanitBilgisiDto } from '../../common/kanit/kanit.dto';
import { AuditProgram, AuditTest, Prisma } from '@prisma/client';
import { etkinYetkili } from '../../auth/permission.util';
import { getActiveGovernanceConfig } from '../../common/governance-config.types';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { PrismaService } from '../../common/prisma.service';
import { gorulebilirBulgu, gorulebilirDenetim } from '../audit-access.util';
import { AuditWorkflowService } from '../audit-workflow.service';
import { icerikDegisebilir } from '../denetim-akisi';
import { EKIP_ROLU } from '../denetim-ekibi';
import { AdimDto, AdimGuncelleDto, AdimSonucuDto, ProgramDto, ProgramGuncelleDto } from '../dto/program.dto';
import { KanitService } from '../../common/kanit/kanit.service';
import {
    ADIM, ADIM_AKISI, ADIM_ISLEMLERI, AdimBaglami, AdimIslemi, calisabilir, PROGRAM, PROGRAM_AKISI, PROGRAM_ISLEMLERI, ProgramBaglami, ProgramIslemi,
    programDuzenlenebilir, SAHA_DONEMI, SONUCA_ACIK, sonucCeliskisi,
} from './program-akisi';

const KISI = { select: { id: true, displayName: true, title: true } } as const;
const DENETIM = {
    id: true, auditCode: true, title: true, status: true, creatorId: true, supervisorId: true, auditableUnitId: true, department: true,
    teamMembers: { where: { aktif: true }, select: { userId: true, rol: true } },
} satisfies Prisma.AuditSelect;
type Denetim = Prisma.AuditGetPayload<{ select: typeof DENETIM }>;

const PROGRAM_ILISKILERI = { sorumlu: KISI, kontrolEden: KISI, onaylayan: KISI } satisfies Prisma.AuditProgramInclude;
const ADIM_ILISKILERI = {
    assignee: KISI, testedBy: KISI, reviewer: KISI,
    control: { select: { id: true, code: true, name: true, description: true, type: true, frequency: true, risk: { select: { name: true, level: true, process: { select: { name: true } } } } } },
    sample: { select: { id: true, title: true, sampleSize: true, populationSize: true, deviationsFound: true, status: true } },
    findings: { where: { isDeleted: false }, select: { id: true, code: true, title: true, status: true, risk: true } },
} satisfies Prisma.AuditTestInclude;
/** Test adımına bağlı bulgulardan yalnızca kişinin görebildikleri listelenir. */
const gorulenBulgularla = (user: any) => ({ ...ADIM_ILISKILERI, findings: { ...ADIM_ILISKILERI.findings, where: { AND: [{ isDeleted: false }, gorulebilirBulgu(user)] } } }) satisfies Prisma.AuditTestInclude;
type Adim = Prisma.AuditTestGetPayload<{ include: typeof ADIM_ILISKILERI }>;

/** Onay yetkisi bulunan etkin kullanıcılar */
interface Yetkililer { program: string[]; adim: string[] }

const dolu = (idler: Array<string | null | undefined>): string[] => [...new Set(idler)].filter((x): x is string => Boolean(x));

/** Denetimin çalışma programı: başlıklar, test adımları, sahada girilen sonuçlar ve bunların onayı. Kurallar program-akisi.ts içindedir. */
@Injectable()
export class ProgramService implements OnModuleInit {
    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
        private denetimAkisi: AuditWorkflowService,
        private kanitServisi: KanitService,
    ) { }

    onModuleInit() {
        const link = (d: Denetim, adim?: string) => `/audit/audits/${d.id}?tab=audit_program${adim ? `&adim=${adim}` : ''}`;
        akisBagla('CALISMA_PROGRAMI', {
            targetType: 'Audit',
            oku: async (id, user) => {
                const { denetim, program, adimlar } = await this.program(id, user);
                return { baglam: this.programBaglami(denetim, program, adimlar, await this.yetkililer(), await this.programEki(program)), ad: `${denetim.auditCode || denetim.title}, ${program.baslik}`, link: link(denetim), hedefId: denetim.id };
            },
            bekleyenler: durumlar => this.prisma.auditProgram.findMany({ where: { onayDurumu: { in: durumlar }, audit: { isDeleted: false } }, select: { id: true, onayDurumu: true, createdAt: true } })
                .then(l => l.map(p => ({ id: p.id, durum: p.onayDurumu, created_at: p.createdAt }))),
        });
        akisBagla('TEST_ADIMI', {
            targetType: 'Audit',
            oku: async (id, user) => {
                const { adim, denetim } = await this.adim(id, user);
                return { baglam: this.adimBaglami(denetim, adim, await this.yetkililer(), await ekDurumu(this.prisma, 'TEST_ADIMI', adim)), ad: `${denetim.auditCode || denetim.title}, ${adim.title}`, link: link(denetim, id), hedefId: denetim.id };
            },
            bekleyenler: durumlar => this.prisma.auditTest.findMany({ where: { status: { in: durumlar }, program: { audit: { isDeleted: false } } }, select: { id: true, status: true, created_at: true } })
                .then(l => l.map(({ status: durum, ...a }) => ({ ...a, durum }))),
        });
    }
    private programEki = (p: Pick<AuditProgram, 'id' | 'createdAt'>) => ekDurumu(this.prisma, 'CALISMA_PROGRAMI', { id: p.id, created_at: p.createdAt });

    async listele(auditId: string, user: any) {
        const denetim = await this.denetim(auditId, user);
        const [yetkililer, programlar] = await Promise.all([
            this.yetkililer(),
            this.prisma.auditProgram.findMany({
                where: { auditId }, orderBy: { sira: 'asc' },
                include: { ...PROGRAM_ILISKILERI, steps: { include: gorulenBulgularla(user), orderBy: [{ sira: 'asc' }, { created_at: 'asc' }] } },
            }),
        ]);
        const kanitlar = await this.prisma.evidence.groupBy({
            by: ['kaynakId'], _count: { _all: true },
            where: { kaynakTuru: 'PROGRAM_ADIMI', gecersizMi: false, kaynakId: { in: programlar.flatMap(p => p.steps.map(a => a.id)) } },
        });
        const [programEki, adimEki] = await Promise.all([
            ekDurumlari(this.prisma, 'CALISMA_PROGRAMI', programlar.map(p => ({ id: p.id, created_at: p.createdAt }))), ekDurumlari(this.prisma, 'TEST_ADIMI', programlar.flatMap(p => p.steps)),
        ]);
        const kanitSayisi = new Map(kanitlar.map(k => [k.kaynakId, k._count._all]));
        const calisir = calisabilir({ gorevliler: this.gorevliler(denetim) }, user) && icerikDegisebilir(denetim.status);
        return {
            eklenebilir: calisir,
            programlar: programlar.map(({ steps, ...p }) => {
                const baglam = this.programBaglami(denetim, p, steps, yetkililer, programEki(p.id));
                return {
                    ...p,
                    duzenlenebilir: calisir && programDuzenlenebilir(p.onayDurumu),
                    islemler: PROGRAM_AKISI.sunulan(baglam, user, null),
                    adimlar: steps.map(a => ({
                        ...a,
                        kanitSayisi: kanitSayisi.get(a.id) ?? 0,
                        sonucGirilebilir: calisir && !this.sonucEngeli(denetim, p, a),
                        sonucEngeli: this.sonucEngeli(denetim, p, a),
                        islemler: ADIM_AKISI.sunulan(this.adimBaglami(denetim, a, yetkililer, adimEki(a.id)), user, null),
                    })),
                };
            }),
        };
    }

    async kanitlar(adimId: string, user: any) {
        await this.adim(adimId, user);
        return this.kanitServisi.kaynaginKanitlari('PROGRAM_ADIMI', [adimId], user);
    }

    // ---- Program ----

    async olustur(auditId: string, dto: ProgramDto, user: any) {
        const denetim = await this.calisilabilirDenetim(auditId, user);
        await this.gorevliOlmali(denetim, [dto.sorumluId]);
        const { _max } = await this.prisma.auditProgram.aggregate({ where: { auditId }, _max: { sira: true } });
        const program = await this.prisma.auditProgram.create({
            data: {
                auditId, sira: (_max.sira ?? 0) + 1, baslik: dto.baslik, aciklama: dto.aciklama || null, sorumluId: dto.sorumluId || null,
                planlananGun: dto.planlananGun ?? 0, createdById: user.id,
            },
        });
        await this.kaydet(denetim, 'Çalışma programı oluşturuldu', `"${program.baslik}" programı eklendi.`);
        return { id: program.id };
    }

    async guncelle(id: string, dto: ProgramGuncelleDto, user: any) {
        const { denetim } = await this.duzenlenecekProgram(id, user);
        await this.gorevliOlmali(denetim, [dto.sorumluId]);
        await this.prisma.auditProgram.update({
            where: { id }, data: { baslik: dto.baslik, aciklama: dto.aciklama, sorumluId: dto.sorumluId, planlananGun: dto.planlananGun ?? undefined },
        });
        return { success: true };
    }

    async islem(id: string, islem: ProgramIslemi, not: string | undefined, user: any) {
        const { denetim, program, adimlar } = await this.program(id, user);
        const baglam = this.programBaglami(denetim, program, adimlar, await this.yetkililer(), await this.programEki(program));
        const metin = PROGRAM_AKISI.denetle(islem, baglam, user, null, not, 'Çalışma programının');
        const { kayit } = PROGRAM_ISLEMLERI[islem];
        if (islem === 'SIL') {
            await this.prisma.$transaction(async tx => {
                const { count } = await tx.auditProgram.deleteMany({ where: { id, onayDurumu: program.onayDurumu, steps: { every: { status: ADIM.PLANLANDI } } } });
                if (count === 0) throw new ConflictException('Çalışma programı bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
            });
            await this.kaydet(denetim, kayit, `"${program.baslik}" programı ve ${adimlar.length} test adımı silindi.`);
            await akisIlerledi('CALISMA_PROGRAMI', id);
            return { success: true };
        }

        const onayiTemizle = { kontrolEdenId: null, kontrolTarihi: null, onaylayanId: null, onayTarihi: null };
        const sonuc: Record<Exclude<ProgramIslemi, 'SIL'>, Prisma.AuditProgramUncheckedUpdateManyInput & { onayDurumu: string }> = {
            GOZETIME_GONDER: { onayDurumu: PROGRAM.KONTROLDE, submittedById: user.id, revisionNote: null, ...onayiTemizle },
            MUDURE_GONDER: { onayDurumu: PROGRAM.MUDURDE, submittedById: user.id, revisionNote: null, ...onayiTemizle },
            GERI_CEK: { onayDurumu: PROGRAM.TASLAK, submittedById: null, ...onayiTemizle },
            REVIZYON_ISTE: { onayDurumu: PROGRAM.REVIZYON, revisionNote: metin, ...onayiTemizle },
            GOZETIM_ONAY: { onayDurumu: PROGRAM.MUDURDE, kontrolEdenId: user.id, kontrolTarihi: new Date() },
            MUDUR_ONAY: { onayDurumu: PROGRAM.ONAYLANDI, onaylayanId: user.id, onayTarihi: new Date() },
            REVIZYONA_AL: { onayDurumu: PROGRAM.REVIZYON, revisionNote: metin, ...onayiTemizle },
        };
        const veri = sonuc[islem];
        const { count } = await this.prisma.auditProgram.updateMany({ where: { id, onayDurumu: program.onayDurumu }, data: veri });
        if (count === 0) throw new ConflictException('Çalışma programı bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        await this.kaydet(denetim, kayit, `"${program.baslik}": ${metin ?? `${veri.onayDurumu}.`}`);
        await this.programBildirimi(denetim, program, baglam, islem, metin, user);
        await akisIlerledi('CALISMA_PROGRAMI', id);
        return { success: true, durum: veri.onayDurumu };
    }

    // ---- Test adımları ----

    async adimEkle(programId: string, dtolar: AdimDto[], user: any) {
        const { denetim, program, adimlar } = await this.duzenlenecekProgram(programId, user);
        await this.gorevliOlmali(denetim, dtolar.map(d => d.assigneeId));
        const kontroller = await this.kontroller(denetim, dtolar.map(d => d.controlId));
        const ilkSira = Math.max(0, ...adimlar.map(a => a.sira)) + 1;
        const mevcut = new Set(adimlar.map(a => a.controlId).filter(Boolean));
        const satirlar = dtolar.filter(d => !d.controlId || !mevcut.has(d.controlId)).map((d, i) => {
            const title = d.title?.trim() || kontroller.get(d.controlId ?? '')?.name;
            if (!title) throw new BadRequestException('Test adımı zorunludur.');
            return {
                programId, sira: ilkSira + i, title, procedure: d.procedure || null, expectedEvidence: d.expectedEvidence || null,
                assigneeId: d.assigneeId || program.sorumluId, controlId: d.controlId || null,
            };
        });
        if (!satirlar.length) throw new ConflictException('Seçilen kontroller bu programda zaten var.');
        await this.prisma.$transaction(satirlar.map(data => this.prisma.auditTest.create({ data })));
        await this.denetimAkisi.ilerlemeyiGuncelle(denetim.id);
        await this.kaydet(denetim, 'Test adımı eklendi', `"${program.baslik}" programına ${satirlar.length} adım eklendi: ${satirlar.map(s => s.title).join(', ').slice(0, 500)}`);
        return { eklenen: satirlar.length };
    }

    async adimGuncelle(id: string, dto: AdimGuncelleDto, user: any) {
        const { adim, denetim, program } = await this.adim(id, user);
        this.programAcikOlmali(denetim, program, user);
        await this.gorevliOlmali(denetim, [dto.assigneeId]);
        await this.kontroller(denetim, [dto.controlId]);
        if (dto.title !== undefined && !dto.title?.trim()) throw new BadRequestException('Test adımı zorunludur.');
        if (adim.status !== ADIM.PLANLANDI && dto.controlId !== undefined && (dto.controlId || null) !== adim.controlId) {
            throw new BadRequestException('Sonucu girilmeye başlanan adımın kontrolü değiştirilemez.');
        }
        await this.prisma.auditTest.update({
            where: { id }, data: { title: dto.title, procedure: dto.procedure, expectedEvidence: dto.expectedEvidence, assigneeId: dto.assigneeId, controlId: dto.controlId },
        });
        return { success: true };
    }

    async adimSil(id: string, user: any) {
        const { adim, denetim, program } = await this.adim(id, user);
        this.programAcikOlmali(denetim, program, user);
        const { count } = await this.prisma.auditTest.deleteMany({ where: { id, status: ADIM.PLANLANDI } });
        if (count === 0) throw new BadRequestException('Sonucu girilmeye başlanan test adımı silinemez. Yapılmayacaksa sonucunu "Uygulanamadı" olarak girin.');
        await this.denetimAkisi.ilerlemeyiGuncelle(denetim.id);
        await this.kaydet(denetim, 'Test adımı silindi', `"${program.baslik}" programından "${adim.title}" adımı silindi.`);
        return { success: true };
    }

    async sonucKaydet(id: string, dto: AdimSonucuDto, user: any) {
        const { adim } = await this.calisilacakAdim(id, user);
        const ornek = dto.sampleId
            ? await this.prisma.auditSample.findFirst({ where: { id: dto.sampleId, auditId: adim.program.auditId }, select: { sampleSize: true } }) : null;
        if (dto.sampleId && !ornek) throw new BadRequestException('Seçilen örneklem bu denetime ait değil.');
        const kontrol = Boolean(adim.controlId);
        const veri = {
            designEffectiveness: kontrol ? dto.designEffectiveness || null : null,
            operatingEffectiveness: kontrol ? dto.operatingEffectiveness || null : null,
            testResult: dto.testResult || null, conclusion: dto.conclusion?.trim() || null,
            sampleId: dto.sampleId || null, sampleSize: ornek?.sampleSize ?? dto.sampleSize ?? null,
        };
        const celiski = sonucCeliskisi({ kontrolTesti: kontrol, sonuc: veri.testResult, tasarimEtkinligi: veri.designEffectiveness, isleyisEtkinligi: veri.operatingEffectiveness });
        if (celiski) throw new BadRequestException(celiski);
        await this.adimYaz(adim, { ...veri, status: adim.status === ADIM.REVIZYON ? ADIM.REVIZYON : ADIM.SURUYOR, testedById: user.id });
        return { success: true };
    }

    async adimIslemi(id: string, islem: AdimIslemi, not: string | undefined, user: any) {
        const { adim, denetim, program } = await this.adim(id, user);
        const baglam = this.adimBaglami(denetim, adim, await this.yetkililer(), await ekDurumu(this.prisma, 'TEST_ADIMI', adim));
        const metin = ADIM_AKISI.denetle(islem, baglam, user, null, not, 'Test adımının');
        const engel = islem === 'ONAYA_GONDER' ? this.sonucEngeli(denetim, program, adim) : null;
        if (engel) throw new BadRequestException(engel);
        const veri: Record<AdimIslemi, Prisma.AuditTestUncheckedUpdateManyInput & { status: string }> = {
            GERI_CEK: { status: ADIM.SURUYOR, submittedById: null, testDate: null },
            ONAYA_GONDER: { status: ADIM.ONAYDA, submittedById: user.id, testDate: new Date(), returnReason: null, reviewerId: null, reviewedAt: null },
            REVIZYON_ISTE: { status: ADIM.REVIZYON, returnReason: metin },
            ONAYLA: { status: ADIM.ONAYLANDI, reviewerId: user.id, reviewedAt: new Date() },
            YENIDEN_AC: { status: ADIM.REVIZYON, returnReason: metin, reviewerId: null, reviewedAt: null },
        };
        await this.adimYaz(adim, veri[islem]);
        // Onaylayan kişi adımın kanıtlarını da incelemiş olur; kendi yüklediği belge başka bir yetkilinin doğrulamasını bekler.
        if (islem === 'ONAYLA') {
            await this.prisma.evidence.updateMany({
                where: { kaynakTuru: 'PROGRAM_ADIMI', kaynakId: id, dogrulandiMi: false, gecersizMi: false, yukleyenId: { not: user.id } },
                data: { dogrulandiMi: true, dogrulayanId: user.id, dogrulamaTarihi: new Date() },
            });
        }
        await this.denetimAkisi.ilerlemeyiGuncelle(denetim.id);
        await this.kaydet(denetim, ADIM_ISLEMLERI[islem].kayit, `"${program.baslik}", "${adim.title}"${metin ? `. Gerekçe: ${metin}` : ''}`);
        const calisanlar = dolu([adim.testedById, adim.submittedById]);
        const [alicilar, baslik, tur] = islem === 'ONAYA_GONDER' ? [ekOnayIster('TEST_ADIMI', 'ONAYLA', adim.created_at) ? [] : baglam.gozetimSorumlulari.length ? baglam.gozetimSorumlulari : baglam.onaylayanlar, 'Onay bekleyen test adımı', 'info'] as const
            : islem === 'REVIZYON_ISTE' ? [calisanlar, 'Test adımı için revizyon istendi', 'warning'] as const
            : islem === 'YENIDEN_AC' ? [calisanlar, 'Test adımı yeniden açıldı', 'warning'] as const
            : islem === 'ONAYLA' ? [calisanlar, 'Test adımı onaylandı', 'success'] as const : [[], '', 'info'] as const;
        await this.bildir([...alicilar], denetim, baslik, `${adim.title}${metin ? `. ${metin}` : ''}`, tur, user, id);
        await akisIlerledi('TEST_ADIMI', id);
        return { success: true, durum: veri[islem].status };
    }

    async kanitEkle(id: string, dosya: Express.Multer.File | undefined, bilgi: KanitBilgisiDto, user: any) {
        const { adim, denetim } = await this.calisilacakAdim(id, user);
        const kanit = await this.kanitServisi.ekle('PROGRAM_ADIMI', id, dosya, bilgi, user);
        if (adim.status === ADIM.PLANLANDI) await this.adimYaz(adim, { status: ADIM.SURUYOR, testedById: user.id });
        await this.kaydet(denetim, 'Kanıt eklendi', `"${adim.title}" adımına "${kanit.ad}" eklendi.`);
        return { id: kanit.id };
    }

    // ---- Yardımcılar ----

    private async denetim(id: string, user: any): Promise<Denetim> {
        const denetim = await this.prisma.audit.findFirst({ where: { AND: [{ id, isDeleted: false }, gorulebilirDenetim(user)] }, select: DENETIM });
        if (!denetim) throw new NotFoundException('Denetim bulunamadı.');
        return denetim;
    }

    private calismaDenetle(denetim: Denetim, user: any) {
        if (!icerikDegisebilir(denetim.status)) throw new BadRequestException('Bu aşamadaki denetimin çalışma programı değiştirilemez.');
        if (!calisabilir({ gorevliler: this.gorevliler(denetim) }, user)) throw new BadRequestException('Çalışma programını yalnızca denetimde görevli olanlar değiştirebilir.');
    }

    private async calisilabilirDenetim(id: string, user: any) {
        const denetim = await this.denetim(id, user);
        this.calismaDenetle(denetim, user);
        return denetim;
    }

    private async program(id: string, user: any) {
        const kayit = await this.prisma.auditProgram.findUnique({ where: { id }, include: { steps: true } });
        if (!kayit) throw new NotFoundException('Çalışma programı bulunamadı.');
        const { steps, ...program } = kayit;
        return { program, adimlar: steps, denetim: await this.denetim(program.auditId, user) };
    }

    private programAcikOlmali(denetim: Denetim, program: AuditProgram, user: any) {
        this.calismaDenetle(denetim, user);
        if (programDuzenlenebilir(program.onayDurumu)) return;
        throw new BadRequestException(program.onayDurumu === PROGRAM.ONAYLANDI
            ? 'Onaylı çalışma programı değiştirilemez. Değişiklik için programı revizyona alın.' : 'Onay bekleyen çalışma programı değiştirilemez; önce geri çekin.');
    }

    private async duzenlenecekProgram(id: string, user: any) {
        const kayit = await this.program(id, user);
        this.programAcikOlmali(kayit.denetim, kayit.program, user);
        return kayit;
    }

    private async adim(id: string, user: any) {
        const adim = await this.prisma.auditTest.findUnique({ where: { id }, include: { program: true } });
        if (!adim) throw new NotFoundException('Test adımı bulunamadı.');
        return { adim, program: adim.program, denetim: await this.denetim(adim.program.auditId, user) };
    }

    private async calisilacakAdim(id: string, user: any) {
        const kayit = await this.adim(id, user);
        this.calismaDenetle(kayit.denetim, user);
        const engel = this.sonucEngeli(kayit.denetim, kayit.program, kayit.adim);
        if (engel) throw new BadRequestException(engel);
        return kayit;
    }

    /** Adıma şu anda neden sonuç girilemediği; girilebiliyorsa null */
    private sonucEngeli(denetim: Denetim, program: Pick<AuditProgram, 'onayDurumu'>, adim: Pick<AuditTest, 'status'>): string | null {
        if (!SAHA_DONEMI.includes(denetim.status)) {
            return icerikDegisebilir(denetim.status) ? 'Sonuçlar saha çalışması başlayınca girilir.' : 'Bu aşamadaki denetimde test sonucu değiştirilemez.';
        }
        if (getActiveGovernanceConfig().workflow.requireApprovedProgramForFieldwork && program.onayDurumu !== PROGRAM.ONAYLANDI) {
            return 'Sonuçlar çalışma programı onaylanınca girilir.';
        }
        if (SONUCA_ACIK.includes(adim.status)) return null;
        return adim.status === ADIM.ONAYDA ? 'Onay bekleyen adımın sonucu değiştirilemez.' : 'Onaylı adımın sonucu değiştirilemez.';
    }

    private async adimYaz(adim: Pick<AuditTest, 'id' | 'status'>, data: Prisma.AuditTestUncheckedUpdateManyInput) {
        const { count } = await this.prisma.auditTest.updateMany({ where: { id: adim.id, status: adim.status }, data });
        if (count === 0) throw new ConflictException('Test adımı bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
    }

    private gorevliler = (d: Denetim) => dolu([d.creatorId, d.supervisorId, ...d.teamMembers.map(u => u.userId)]);
    private gozetim = (d: Denetim) => dolu([d.supervisorId, ...d.teamMembers.filter(u => u.rol === EKIP_ROLU.GOZETIM).map(u => u.userId)]);

    private async yetkililer(): Promise<Yetkililer> {
        const [program, adim] = await Promise.all((['AUDIT:PROGRAM_APPROVE', 'AUDIT:FINDING_SUPERVISE'] as const).map(async kod =>
            (await this.prisma.user.findMany({ where: etkinYetkili(kod), select: { id: true } })).map(k => k.id)));
        return { program, adim };
    }

    private programBaglami(d: Denetim, p: AuditProgram, adimlar: Array<Pick<AuditTest, 'status'>>, y: Yetkililer, ek?: EkDurum): ProgramBaglami {
        return {
            durum: p.onayDurumu, ek, denetimAcik: icerikDegisebilir(d.status), adimSayisi: adimlar.length, baslananAdim: adimlar.filter(a => a.status !== ADIM.PLANLANDI).length,
            hazirlayanlar: dolu([p.createdById, p.submittedById, p.sorumluId]), gonderenId: p.submittedById, kontrolEdenId: p.kontrolEdenId,
            gorevliler: this.gorevliler(d), gozetimSorumlulari: this.gozetim(d), onaylayanlar: y.program,
        };
    }

    private adimBaglami(d: Denetim, a: AuditTest | Adim, y: Yetkililer, ek?: EkDurum): AdimBaglami {
        return {
            durum: a.status, ek, denetimDurumu: d.status, kontrolTesti: Boolean(a.controlId), sonuc: a.testResult, degerlendirme: a.conclusion,
            tasarimEtkinligi: a.designEffectiveness, isleyisEtkinligi: a.operatingEffectiveness, calisanlar: dolu([a.testedById, a.submittedById]), gonderenId: a.submittedById,
            gorevliler: this.gorevliler(d), gozetimSorumlulari: this.gozetim(d), onaylayanlar: [...y.adim, ...this.gozetim(d)],
        };
    }

    /** Sorumlu yalnızca denetim ekibinden seçilir; ekip dışındaki kişinin beyanı alınmamıştır. */
    private async gorevliOlmali(denetim: Denetim, idler: Array<string | null | undefined>) {
        const ekip = this.gorevliler(denetim);
        if (dolu(idler).some(id => !ekip.includes(id))) throw new BadRequestException('Sorumlu kişiyi denetim ekibinden seçin.');
    }

    private async kontroller(denetim: Denetim, idler: Array<string | null | undefined>) {
        const secilen = dolu(idler);
        if (!secilen.length) return new Map<string, { id: string; name: string }>();
        const kayitlar = await this.prisma.control.findMany({
            where: { id: { in: secilen }, risk: { process: { unitId: denetim.auditableUnitId ?? '' } } }, select: { id: true, name: true },
        });
        if (kayitlar.length !== secilen.length) throw new BadRequestException('Seçilen kontroller denetlenen birimin risk ve kontrol matrisinde bulunamadı.');
        return new Map(kayitlar.map(k => [k.id, k]));
    }

    private async programBildirimi(d: Denetim, p: AuditProgram, b: ProgramBaglami, islem: ProgramIslemi, metin: string | null, user: any) {
        const hazirlayanlar = [...b.hazirlayanlar, user.id];
        const karar = (idler: string[]) => idler.filter(id => !hazirlayanlar.includes(id));
        const gonder = (alicilar: string[], baslik: string, tur: string) => this.bildir(alicilar, d, baslik, `${p.baslik}${metin ? `. ${metin}` : ''}`, tur, user);
        switch (islem) {
            case 'GOZETIME_GONDER': return !ekOnayIster('CALISMA_PROGRAMI', 'GOZETIM_ONAY', p.createdAt) && gonder(karar(b.gozetimSorumlulari), 'Gözetim onayı bekleyen çalışma programı', 'info');
            case 'MUDURE_GONDER': case 'GOZETIM_ONAY': return !ekOnayIster('CALISMA_PROGRAMI', 'MUDUR_ONAY', p.createdAt) && gonder(karar(b.onaylayanlar), 'Müdür onayı bekleyen çalışma programı', 'info');
            case 'REVIZYON_ISTE': return gonder(b.hazirlayanlar, 'Çalışma programı için revizyon istendi', 'warning');
            case 'MUDUR_ONAY': return gonder(b.gorevliler, 'Çalışma programı onaylandı', 'success');
            case 'REVIZYONA_AL': return gonder(b.gorevliler, 'Çalışma programı revizyona alındı', 'warning');
        }
    }

    private async bildir(alicilar: string[], d: Denetim, title: string, metin: string, type: string, user: any, adimId?: string) {
        const kimlikler = dolu(alicilar).filter(id => id !== user.id);
        if (!title || !kimlikler.length) return;
        await this.prisma.notification.createMany({
            data: kimlikler.map(userId => ({
                userId, title, description: `${d.auditCode || d.title}: ${metin}`, type, category: 'Çalışma Programı', module: 'audit', link: `/audit/audits/${d.id}?tab=audit_program${adimId ? `&adim=${adimId}` : ''}`,
            })),
        });
    }

    private kaydet(d: Denetim, action: string, details: string) {
        return this.auditLogService.createLog({ action, details, targetType: 'Audit', targetId: d.id });
    }
}

import { ekDurumu } from '../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../common/akis-ayari/ilerleme';
import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomInt } from 'crypto';
import { aramaKosulu } from '../common/arama';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { AuditLogService } from '../common/logs/audit-log.service';
import { buildPaginatedResponse, parsePaginationParams } from '../common/pagination.util';
import { varsayilani } from '../common/listeler/listeler';
import { PrismaService } from '../common/prisma.service';
import { sayiCoz, TabloSatiri, tabloSatirlariniOku, tarihCoz } from '../common/spreadsheet.util';
import { gorulebilirDenetim } from './audit-access.util';
import { DENETIM } from './denetim-durumu';
import { FindingService } from './finding.service';
import { KagitService } from './kagit/kagit.service';
import { ADIM, calisabilir } from './program/program-akisi';
import { IHLAL_KOLONU, KuralEvreniService, SONUC_KOLONU, TUTAR_KOLONU } from './sampling/kural-evreni.service';
import { ORNEKLEM, orneklemAkisi, OrneklemBaglami } from './sampling/orneklem-akisi';
import { INCELEME_SONUCU, IncelemeSonucu, KANAAT_ADI, orneklemSonucu, parametreleriOku, SecimParametreleri } from './sampling/orneklem-sonucu';
import { BuyuklukDto, EvrenDto, IncelemeDto, OrneklemDto, OrneklemIslemDto, OrneklemListesiDto, OrneklemSonucuDto } from './sampling/orneklem.dto';
import { ornekleDenetlenebilir } from './sampling/rules/kural-motoru';
import { nitelikOrneklemBuyuklugu, parasalBirimOrneklemBuyuklugu, rngOlustur } from './sampling/sampling-math';
import { kurallariUygula, ornekleSec } from './sampling/sampling-selection';
import { YONTEMLER } from './sampling/yontemler';
import { SAVINGS_FINANCE_RULES } from './savings-finance-rules';

/** Örneklem seçme ve incelemenin serbest olduğu denetim durumları */
const ACIK_DENETIMLER: string[] = [DENETIM.TASLAK, DENETIM.PLANLANDI, DENETIM.SAHADA];
const KAYNAK_ADI = { SOZLESME: 'Sözleşme', TESLIMAT: 'Teslimat', ODEME: 'Ödeme' };
const DONEM_ADI = { AUTO: 'sözleşme tarihine göre', PRE_2025: '30.05.2025 öncesi', POST_2025: '30.05.2025 ve sonrası' };
const EN_COK_SECENEK = 100;

const adet = (n: number) => n.toLocaleString('tr-TR');

/** Listede seçilen kayıtların kendisi taşınmaz; binlerce satırlık JSON olabilir. */
const LISTE_ALANLARI = {
    id: true, auditId: true, title: true, method: true, populationSize: true, sampleSize: true, incelenen: true, deviationsFound: true,
    confidenceLevel: true, status: true, conclusions: true, created_at: true, audit: { select: { id: true, title: true, auditCode: true } },
} satisfies Prisma.AuditSampleSelect;

const AYRINTI = {
    audit: {
        select: {
            id: true, title: true, auditCode: true, status: true, department: true, supervisorId: true,
            teamMembers: { where: { aktif: true }, select: { userId: true, rol: true } },
        },
    },
    incelemeler: { orderBy: { sira: 'asc' as const }, include: { inceleyen: { select: { displayName: true } } } },
    tests: { select: { id: true, status: true, procedure: true, program: { select: { auditId: true } } } },
} satisfies Prisma.AuditSampleInclude;
type Ayrintili = Prisma.AuditSampleGetPayload<{ include: typeof AYRINTI }>;

interface Evren { satirlar: TabloSatiri[]; ozet: string; not: string; tarama?: SecimParametreleri['tarama'] }

/** Kaydı tanıtan sütun: numara ya da kod taşıyan ilk sütun, yoksa ilk sütun */
function kayitAdi(veri: TabloSatiri): string {
    const adlar = Object.keys(veri);
    const kolon = adlar.find(k => /(^|\s)(no|numarası|kodu?|id)$/i.test(k.trim())) ?? adlar[0];
    return kolon ? `${kolon} ${veri[kolon]}` : '';
}

@Injectable()
export class SamplingService implements OnModuleInit {
    constructor(
        private readonly prisma: PrismaService,
        private readonly kagitlar: KagitService,
        private readonly kayitlar: AuditLogService,
        private readonly kuralEvreni: KuralEvreniService,
        private readonly bulgular: FindingService,
    ) { }

    onModuleInit() {
        akisBagla('ORNEKLEM', {
            targetType: 'AuditSample',
            oku: async (id, user) => { const o = await this.bul(id, user); return { baglam: await this.baglam(o), ad: o.title, link: `/audit/sampling/${id}`, auditId: o.auditId }; },
            bekleyenler: durumlar => this.prisma.auditSample.findMany({ where: { status: { in: durumlar }, audit: { isDeleted: false } }, select: { id: true, status: true, created_at: true } }).then(l => l.map(({ status: durum, ...o }) => ({ ...o, durum }))),
        });
    }

    async listele(f: OrneklemListesiDto, user: any) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(f);
        const siralanabilir = ['created_at', 'title', 'method', 'status', 'sampleSize', 'populationSize', 'deviationsFound'];
        const bol = (m?: string | null) => (m ?? '').split(',').filter(Boolean);
        const gorulen = { audit: gorulebilirDenetim(user) };
        const where: Prisma.AuditSampleWhereInput = {
            ...gorulen,
            ...(f.auditId && { auditId: f.auditId }),
            ...(f.method && { method: { in: bol(f.method) } }),
            ...(f.status && { status: { in: bol(f.status) } }),
            ...(f.conclusions && { conclusions: { in: bol(f.conclusions) } }),
            ...aramaKosulu(f.search ?? undefined, ['title', 'audit.title', 'audit.auditCode']),
        };
        const [items, total, durumlar, guvenilemez] = await Promise.all([
            this.prisma.auditSample.findMany({ where, skip, take, select: LISTE_ALANLARI, orderBy: sortBy && siralanabilir.includes(sortBy) ? { [sortBy]: sortDir } : { created_at: 'desc' } }),
            this.prisma.auditSample.count({ where }),
            this.prisma.auditSample.groupBy({ by: ['status'], where: gorulen, _count: { _all: true } }),
            this.prisma.auditSample.count({ where: { ...gorulen, conclusions: 'Red' } }),
        ]);
        const say = (d: string) => durumlar.find(x => x.status === d)?._count._all ?? 0;
        return {
            ...buildPaginatedResponse(items, total, page, pageSize),
            sayilar: { toplam: durumlar.reduce((t, d) => t + d._count._all, 0), incelenen: say(ORNEKLEM.INCELENIYOR), sonuclanan: say(ORNEKLEM.TAMAMLANDI) + say(ORNEKLEM.BULGUDA), guvenilemez },
        };
    }

    async getById(id: string, user: any) {
        const o = await this.bul(id, user);
        const p = parametreleriOku(o.secimParametreleri);
        const [baglam, bulgu, gecmis] = await Promise.all([
            this.baglam(o), this.bulgusu(o.findingId), this.kayitlar.getHistory({ targetType: 'AuditSample', targetId: id }),
        ]);
        const { selectedItems, secimParametreleri: _p, incelemeler, tests, audit: { supervisorId: _s, teamMembers: _t, ...audit }, ...alanlar } = o;
        const isaretler = new Map(incelemeler.map(i => [i.sira, i]));
        const kural = SAVINGS_FINANCE_RULES.find(k => k.id === o.ruleId);
        return {
            ...alanlar, audit, bulgu, gecmis, parametreler: p,
            kural: kural ? { code: kural.code, title: kural.title } : null,
            sonuc: orneklemSonucu(o, p, this.incelenenler(o, p)),
            kayitlar: this.secilenler(selectedItems).map((veri, i) => {
                const k = isaretler.get(i + 1);
                return { sira: i + 1, veri, sonuc: k?.sonuc ?? null, aciklama: k?.aciklama ?? null, hataliTutar: k?.hataliTutar == null ? null : Number(k.hataliTutar), inceleyen: k?.inceleyen?.displayName ?? null, incelemeAni: k?.incelemeAni ?? null };
            }),
            testAdimlari: tests.map(t => ({ id: t.id, procedure: t.procedure, status: t.status })),
            incelenebilir: baglam.durum === ORNEKLEM.INCELENIYOR && baglam.denetimAcik && calisabilir(baglam, user),
            islemler: orneklemAkisi.sunulan(baglam, user, null),
        };
    }

    /** Yeni örneklem penceresinin seçenekleri: kişinin çalışabildiği denetimler, sıklık kuralları ve mevzuat kuralları */
    async hazirlik(user: any) {
        const denetimler = await this.prisma.audit.findMany({
            where: { AND: [{ isDeleted: false, status: { in: ACIK_DENETIMLER } }, gorulebilirDenetim(user)] }, orderBy: { created_at: 'desc' },
            select: { id: true, auditCode: true, title: true, status: true, supervisorId: true, teamMembers: AYRINTI.audit.select.teamMembers },
        });
        return {
            denetimler: denetimler.filter(d => calisabilir({ gorevliler: this.gorevliler(d) }, user)).map(({ id, auditCode, title }) => ({ id, auditCode, title })),
            sikliklar: Object.entries(getActiveGovernanceConfig().samplingAndRisk.minSampleSizes).map(([ad, enAz]) => ({ ad, enAz })),
            kurallar: SAVINGS_FINANCE_RULES.filter(k => ornekleDenetlenebilir(k.id)),
        };
    }

    mevzuatKurallari() { return SAVINGS_FINANCE_RULES; }

    buyukluk(dto: BuyuklukDto) {
        const guvenDuzeyi = dto.guvenDuzeyi / 100;
        const enAzKayit = this.sikliktaEnAz(dto.siklik);
        const sinirla = (n: number) => Math.min(Math.max(n, enAzKayit ?? 0), dto.evren ?? Infinity);
        if (dto.parasal) {
            if (!dto.evrenTutari || !dto.tolereTutar) throw new BadRequestException('Toplam tutarı ve kabul sınırını girin.');
            const n = parasalBirimOrneklemBuyuklugu({ guvenDuzeyi, defterDegeri: dto.evrenTutari, tolereEdilebilirTutar: dto.tolereTutar, beklenenTutar: dto.beklenenTutar ?? 0 });
            return { kayit: sinirla(n), izin: null, enAzKayit };
        }
        if (!dto.kabulSiniri) throw new BadRequestException('Kabul sınırını girin.');
        const { orneklem, izinVerilenSapma } = nitelikOrneklemBuyuklugu({ guvenDuzeyi, tolereEdilebilirOran: dto.kabulSiniri / 100, beklenenOran: (dto.beklenen ?? 0) / 100, evren: dto.evren });
        return { kayit: sinirla(orneklem), izin: izinVerilenSapma, enAzKayit };
    }

    /** Filtre uygulandıktan sonra kaç kayıt kaldığı ve sütunların özeti; yöntem ve büyüklük bu sayılara göre seçilir. */
    async onizle(dto: EvrenDto, dosya: Express.Multer.File | undefined) {
        const evren = await this.evreniKur(dto, dosya);
        const kalan = kurallariUygula(evren.satirlar, (dto.rules ?? []).filter(k => k.type === 'filter'));
        return { toplam: evren.satirlar.length, kalan: kalan.length, kolonlar: this.kolonlar(kalan.length ? kalan : evren.satirlar), tarama: evren.tarama ?? null };
    }

    /** Örneklemi seçer. Dosyadan seçilirse dosya, seçimin yeniden yapılabilmesi için denetimin çalışma kâğıtlarında saklanır. */
    async olustur(dto: OrneklemDto, dosya: Express.Multer.File | undefined, user: any) {
        await this.calisilabilirDenetim(dto.auditId, user);
        const evren = await this.evreniKur(dto, dosya);
        const kapsam = dto.kaynak === 'SISTEM' ? dto.kapsam ?? 'TUMU' : 'TUMU';
        const kurallar = [...(dto.rules ?? [])];
        const tutarKolonu = dto.tutarKolonu || (dto.sourceTable && TUTAR_KOLONU[dto.sourceTable]) || undefined;
        const yontem = kapsam === 'TUMU' ? dto.method : 'Yargısal';
        // Sistemdeki kayıtlarda sıralama seçilmediyse yüksek tutardan başlanır.
        if (yontem === 'Yargısal' && dto.kaynak === 'SISTEM' && tutarKolonu && !kurallar.some(k => k.type === 'sort')) kurallar.push({ type: 'sort', column: tutarKolonu, direction: 'desc' });
        const parasal = yontem === 'Parasal Birim';
        if (parasal && !dto.tolereTutar) throw new BadRequestException('Kabul sınırını TL olarak girin.');
        const p: SecimParametreleri = {
            kaynak: dto.kaynak, yontem, istenen: dto.sampleSize, kurallar, grupKolonu: dto.grupKolonu || undefined, tutarKolonu, siralamaVar: kurallar.some(k => k.type === 'sort'),
            kapsam, siklik: dto.siklik || undefined, enAzKayit: this.sikliktaEnAz(dto.siklik) ?? undefined, tarama: evren.tarama,
            ...(parasal && { tolereTutar: dto.tolereTutar, beklenenTutar: dto.beklenenTutar ?? 0 }),
        };
        const tohum = randomInt(1, 2 ** 31 - 1);
        const secim = this.sec(evren.satirlar, p, tohum);
        if (parasal) Object.assign(p, { kesin: secim.kesin, aralik: secim.aralik, evrenTutari: secim.evren.reduce((t, s) => t + Math.max(0, sayiCoz(s[tutarKolonu as string]) ?? 0), 0) });

        const filtreli = secim.evren.length < evren.satirlar.length;
        const kagit = dto.kaynak === 'DOSYA' ? await this.kagitlar.evreniSakla(dto.auditId, dosya as Express.Multer.File, dto.title, user) : null;
        const { id } = await this.prisma.auditSample.create({
            data: {
                auditId: dto.auditId, title: dto.title, method: yontem, populationSize: secim.evren.length, sampleSize: secim.secilen.length,
                confidenceLevel: dto.confidenceLevel ?? 95, errorRate: parasal ? null : dto.errorRate ?? 5, expectedErrorRate: parasal ? null : dto.expectedErrorRate ?? 0,
                selectedItems: JSON.stringify(secim.secilen), secimParametreleri: JSON.stringify(p), tohum, evrenOzeti: evren.ozet, populationWorkpaperId: kagit?.id, ruleId: dto.kaynak === 'SISTEM' ? dto.ruleId : null,
                notes: [evren.not, filtreli ? `Filtreye uyan ${adet(secim.evren.length)} kayıt evreni oluşturdu.` : '', secim.aciklama].filter(Boolean).join(' '),
                creatorId: user.id, creatorName: user.displayName || user.username,
            },
            select: { id: true },
        });
        await this.yaz('Örneklem oluşturuldu', `${adet(secim.evren.length)} kayıttan ${YONTEMLER[yontem].ad} yöntemiyle ${adet(secim.secilen.length)} kayıt seçildi.`, id, dto.auditId);
        return { id, sampleSize: secim.secilen.length };
    }

    /** Kayıtların inceleme sonucunu yazar. Sonucu boş gelen kaydın işareti kalkar. */
    async incele(id: string, { kayitlar }: IncelemeDto, user: any) {
        const o = await this.bul(id, user);
        const baglam = await this.baglam(o);
        if (baglam.durum !== ORNEKLEM.INCELENIYOR) throw new ConflictException('Örneklemin sonucu kaydedilmiş. Kayıtları değiştirmek için örneklemi yeniden açın.');
        this.denetimAcik(o.audit.status);
        this.calisiyorMu(baglam.gorevliler, user);
        const secilen = this.secilenler(o.selectedItems);
        const p = parametreleriOku(o.secimParametreleri), parasal = o.method === 'Parasal Birim';
        const onceki = new Map(o.incelemeler.map(i => [i.sira, i.sonuc]));
        for (const k of kayitlar) {
            const veri = secilen[k.sira - 1];
            if (!veri) throw new BadRequestException(`Örneklemde ${k.sira}. kayıt yok.`);
            if (k.sonuc === 'UYGUN' && veri[SONUC_KOLONU] === 'AYKIRI' && (k.aciklama?.length ?? 0) < 5) throw new BadRequestException(`${kayitAdi(veri)} taramada aykırı çıktı. Uygun işaretlemek için nedenini yazın.`);
            if (!k.sonuc || k.sonuc === 'UYGUN') continue;
            if ((k.aciklama?.length ?? 0) < 5) throw new BadRequestException(k.sonuc === 'AYKIRI' ? 'Kaydın neden aykırı olduğunu yazın.' : 'Kaydın neden incelenemediğini yazın.');
            if (parasal && k.sonuc === 'AYKIRI') {
                const tutar = sayiCoz(veri[p.tutarKolonu as string]) ?? 0;
                if (!k.hataliTutar || k.hataliTutar > tutar) throw new BadRequestException(`Hatalı tutar sıfırdan büyük, ${tutar.toLocaleString('tr-TR')} TL'den küçük ya da ona eşit olabilir.`);
            }
        }
        const an = new Date();
        await this.prisma.$transaction(async tx => {
            await tx.orneklemIncelemesi.deleteMany({ where: { orneklemId: id, sira: { in: kayitlar.map(k => k.sira) } } });
            await tx.orneklemIncelemesi.createMany({
                data: [...new Map(kayitlar.map(k => [k.sira, k])).values()].flatMap(k => (k.sonuc ? [{
                    orneklemId: id, sira: k.sira, sonuc: k.sonuc, aciklama: k.aciklama || null, hataliTutar: parasal && k.sonuc === 'AYKIRI' ? k.hataliTutar : null, inceleyenId: user.id, incelemeAni: an,
                }] : [])),
            });
            const [incelenen, deviationsFound] = await Promise.all([
                tx.orneklemIncelemesi.count({ where: { orneklemId: id } }), tx.orneklemIncelemesi.count({ where: { orneklemId: id, sonuc: { not: 'UYGUN' } } }),
            ]);
            const { count } = await tx.auditSample.updateMany({ where: { id, status: ORNEKLEM.INCELENIYOR }, data: { incelenen, deviationsFound } });
            if (!count) throw new ConflictException('Örneklemin sonucu bu arada kaydedildi. Sayfayı yenileyin.');
        });
        const ad = (s?: string | null) => (s ? INCELEME_SONUCU[s as IncelemeSonucu] : 'İncelenmedi');
        const satir = (k: IncelemeDto['kayitlar'][number]) => `${kayitAdi(secilen[k.sira - 1])}: ${onceki.has(k.sira) ? `${ad(onceki.get(k.sira))} → ` : ''}${ad(k.sonuc)}${k.aciklama ? ` (${k.aciklama.slice(0, 200)})` : ''}`;
        await this.yaz('Örneklem kayıtları incelendi', kayitlar.length > 20 ? `${kayitlar.length} kayıt işaretlendi.` : kayitlar.map(satir).join('; '), id, o.auditId);
        return this.getById(id, user);
    }

    async sonucKaydet(id: string, dto: OrneklemSonucuDto, user: any) {
        const o = await this.bul(id, user);
        orneklemAkisi.denetle('SONUCU_KAYDET', await this.baglam(o), user, null, undefined, 'Örneklemin');
        const p = parametreleriOku(o.secimParametreleri);
        const { oneri, cumle } = orneklemSonucu(o, p, this.incelenenler(o, p));
        if (dto.kanaat !== oneri && (dto.degerlendirme?.length ?? 0) < 20) {
            throw new BadRequestException(oneri ? `Hesaplanan sonuç "${KANAAT_ADI[oneri]}". Farklı bir kanaat için gerekçenizi en az 20 karakterle yazın.` : 'Kanaatinizin gerekçesini en az 20 karakterle yazın.');
        }
        const { count } = await this.prisma.auditSample.updateMany({
            where: { id, status: ORNEKLEM.INCELENIYOR, incelenen: o.incelenen, deviationsFound: o.deviationsFound },
            data: { status: ORNEKLEM.TAMAMLANDI, conclusions: dto.kanaat, testResult: dto.degerlendirme || null },
        });
        if (!count) throw new ConflictException('Örneklem bu arada değişti. Sayfayı yenileyin.');
        await this.yaz('Örneklem sonucu kaydedildi', `${cumle} Kanaat: ${KANAAT_ADI[dto.kanaat]}.`, id, o.auditId);
        return this.getById(id, user);
    }

    async islem(id: string, dto: OrneklemIslemDto, user: any) {
        const o = await this.bul(id, user);
        const not = orneklemAkisi.denetle(dto.islem, await this.baglam(o), user, null, dto.not ?? undefined, 'Örneklemin');
        if (dto.islem === 'BULGU_OLUSTUR') return this.bulguOlustur(o, user);
        if (dto.islem === 'SIL') {
            await this.prisma.auditSample.delete({ where: { id } });
            await this.yaz('Örneklem silindi', `Gerekçe: ${not}`, id, o.auditId);
            return { id };
        }
        const { count } = await this.prisma.auditSample.updateMany({
            where: { id, status: o.status },
            // Sayılar kayıtlardan yeniden alınır; kayıt bazında incelenmemiş eski örneklem baştan incelenir.
            data: { status: ORNEKLEM.INCELENIYOR, conclusions: null, findingId: null, incelenen: o.incelemeler.length, deviationsFound: o.incelemeler.filter(i => i.sonuc !== 'UYGUN').length },
        });
        if (!count) throw new ConflictException('Örneklem bu arada değişti. Sayfayı yenileyin.');
        await this.yaz('Örneklem yeniden açıldı', `Önceki kanaat: ${KANAAT_ADI[o.conclusions as keyof typeof KANAAT_ADI] ?? '-'}. Gerekçe: ${not}`, id, o.auditId);
        return this.getById(id, user);
    }

    /** Evren dosyası yeniden yüklendiğinde aynı kura numarasıyla seçimi tekrarlar ve sonucu karşılaştırır. */
    async dogrula(id: string, dosya: Express.Multer.File, user: any) {
        const o = await this.bul(id, user);
        const p = parametreleriOku(o.secimParametreleri);
        if (p.kaynak !== 'DOSYA' || o.tohum === null || !o.selectedItems) throw new BadRequestException('Yalnızca dosyadan seçilen örneklem doğrulanabilir.');
        const satirlar = tabloSatirlariniOku(dosya.buffer, dosya.originalname);
        if (this.ozet(satirlar) !== o.evrenOzeti) return { verified: false, message: 'Yüklediğiniz dosya, örneklemin seçildiği dosyayla aynı değil.' };
        const ayni = JSON.stringify(this.sec(satirlar, p, o.tohum).secilen) === o.selectedItems;
        return { verified: ayni, message: ayni ? `Seçim doğrulandı: dosyadan yine aynı ${adet(o.sampleSize)} kayıt seçildi.` : 'Seçim doğrulanamadı: dosyadan farklı kayıtlar seçildi.' };
    }

    private async bulguOlustur(o: Ayrintili, user: any) {
        const { count } = await this.prisma.auditSample.updateMany({ where: { id: o.id, status: ORNEKLEM.TAMAMLANDI }, data: { status: ORNEKLEM.BULGUDA } });
        if (!count) throw new ConflictException('Bu örneklemden bulgu oluşturulmuş. Sayfayı yenileyin.');
        try {
            const p = parametreleriOku(o.secimParametreleri), secilen = this.secilenler(o.selectedItems);
            const kural = SAVINGS_FINANCE_RULES.find(k => k.id === o.ruleId);
            const { cumle } = orneklemSonucu(o, p, this.incelenenler(o, p));
            const aykirilar = o.incelemeler.filter(i => i.sonuc !== 'UYGUN')
                .map((i, n) => `${n + 1}. ${kayitAdi(secilen[i.sira - 1])}: ${i.aciklama ?? '-'}${i.hataliTutar ? ` (hatalı tutar ${Number(i.hataliTutar).toLocaleString('tr-TR')} TL)` : ''}`);
            const liste = aykirilar.length > 50 ? [...aykirilar.slice(0, 50), `Kalan ${aykirilar.length - 50} kayıt örneklem raporundadır.`] : aykirilar;
            const bulgu = await this.bulgular.createFinding({
                auditId: o.auditId, title: kural?.bulgu.baslik ?? o.title, risk: kural?.riskLevel ?? 'Orta', category: kural && varsayilani('BULGU_KATEGORISI', 'MEVZUAT'),
                description: [cumle, liste.length ? `Aykırı kayıtlar:\n${liste.join('\n')}` : '', o.testResult].filter(Boolean).join('\n\n'),
                // Kök neden ve etki incelemeye dayanır; müfettiş yazar.
                criteria: kural?.kural, effect: kural?.bulgu.etki, recommendation: kural?.bulgu.oneri,
                workpaperId: o.populationWorkpaperId, auditTestId: o.tests.length === 1 ? o.tests[0].id : null, assignedUserId: user.id,
            }, user);
            await this.prisma.auditSample.update({ where: { id: o.id }, data: { findingId: bulgu.id } });
            await this.yaz('Örneklemden bulgu oluşturuldu', `Bulgu No ${bulgu.code}`, o.id, o.auditId);
            return { id: bulgu.id, code: bulgu.code };
        } catch (e) {
            await this.prisma.auditSample.update({ where: { id: o.id }, data: { status: ORNEKLEM.TAMAMLANDI } });
            throw e;
        }
    }

    private async evreniKur(dto: EvrenDto, dosya: Express.Multer.File | undefined): Promise<Evren> {
        if (dto.kaynak === 'DOSYA') {
            if (!dosya) throw new BadRequestException('Kayıtların bulunduğu dosyayı yükleyin.');
            const satirlar = tabloSatirlariniOku(dosya.buffer, dosya.originalname);
            return { satirlar, ozet: this.ozet(satirlar), not: `Dosyada ${adet(satirlar.length)} kayıt var.` };
        }
        if (!dto.sourceTable) throw new BadRequestException('Kayıt türünü seçin.');
        const donemModu = dto.periodMode ?? 'AUTO';
        const { satirlar, kapsamDisi } = await this.kuralEvreni.olustur({ kaynak: dto.sourceTable, durumFiltresi: dto.statusFilter ?? undefined, kuralId: dto.ruleId ?? undefined, donemModu });
        if (!satirlar.length) throw new BadRequestException(kapsamDisi ? `${adet(kapsamDisi)} kaydın hiçbiri seçtiğiniz kuralın kapsamında değil.` : 'Seçtiğiniz türde kayıt yok.');
        const say = (s: string) => satirlar.filter(x => x[SONUC_KOLONU] === s).length;
        const tarama = { kaynakAdi: KAYNAK_ADI[dto.sourceTable], taranan: satirlar.length, aykiri: say('AYKIRI'), eksik: say('VERİ EKSİK'), kapsamDisi };
        const istenen = { TUMU: null, AYKIRI: ['AYKIRI'], AYKIRI_EKSIK: ['AYKIRI', 'VERİ EKSİK'] }[dto.kapsam ?? 'TUMU'];
        const kalan = istenen ? satirlar.filter(s => istenen.includes(s[SONUC_KOLONU])) : satirlar;
        if (!kalan.length) throw new BadRequestException(`Taramada aykırı kayıt çıkmadı (${adet(satirlar.length)} kayıt denetlendi${tarama.eksik ? `, ${adet(tarama.eksik)} kayıtta bilgi eksik` : ''}).`);
        const kural = SAVINGS_FINANCE_RULES.find(k => k.id === dto.ruleId);
        return {
            satirlar: kalan, ozet: this.ozet(kalan), tarama,
            not: `${KAYNAK_ADI[dto.sourceTable]} kayıtları ${kural ? `${kural.code} kuralına` : 'bütün mevzuat kurallarına'} göre denetlendi (kural dönemi ${DONEM_ADI[donemModu]}).${istenen ? ` ${dto.kapsam === 'AYKIRI' ? 'Aykırı' : 'Aykırı ya da bilgisi eksik'} ${adet(kalan.length)} kayıt evreni oluşturdu.` : ''}`,
        };
    }

    private kolonlar(satirlar: TabloSatiri[]) {
        return Object.keys(satirlar[0]).map(ad => {
            const farkli = new Set<string>();
            let dolu = 0, sayi = 0, tarih = 0, toplam = 0;
            for (const s of satirlar) {
                const metin = String(s[ad] ?? '');
                if (metin === '') continue;
                dolu++;
                farkli.add(metin);
                const n = sayiCoz(s[ad]);
                if (n !== null) { sayi++; toplam += Math.max(0, n); } else if (tarihCoz(s[ad])) tarih++;
            }
            const tur = dolu > 0 && tarih >= dolu * 0.8 ? 'tarih' : dolu > 0 && sayi >= dolu * 0.8 ? 'sayi' : 'metin';
            return {
                ad, tur, toplam: tur === 'sayi' ? toplam : null, grup: farkli.size,
                degerler: farkli.size <= EN_COK_SECENEK ? [...farkli].sort((a, b) => a.localeCompare(b, 'tr-TR', { numeric: true })) : null,
            };
        });
    }

    private sec(satirlar: TabloSatiri[], p: SecimParametreleri, tohum: number) {
        const evren = kurallariUygula(satirlar, p.kurallar ?? []);
        if (!evren.length) throw new BadRequestException('Filtreye uyan kayıt yok.');
        return { evren, ...ornekleSec(p.yontem, evren, Math.min(p.istenen, evren.length), p, rngOlustur(tohum)) };
    }

    private secilenler(metin: string | null): TabloSatiri[] {
        try { return (JSON.parse(metin || '[]') as unknown[]).filter((k): k is TabloSatiri => !!k && typeof k === 'object'); } catch { return []; }
    }

    private incelenenler(o: Ayrintili, p: SecimParametreleri) {
        const secilen = p.tutarKolonu ? this.secilenler(o.selectedItems) : [];
        return o.incelemeler.map(i => ({ sira: i.sira, sonuc: i.sonuc, hataliTutar: i.hataliTutar === null ? null : Number(i.hataliTutar), tutar: sayiCoz(secilen[i.sira - 1]?.[p.tutarKolonu as string]) }));
    }

    private sikliktaEnAz(siklik?: string | null): number | null {
        if (!siklik) return null;
        const enAz = getActiveGovernanceConfig().samplingAndRisk.minSampleSizes[siklik];
        if (!enAz) throw new BadRequestException('Kontrol sıklığı geçersiz.');
        return enAz;
    }

    private async bul(id: string, user: any): Promise<Ayrintili> {
        const o = await this.prisma.auditSample.findFirst({ where: { id, audit: gorulebilirDenetim(user) }, include: AYRINTI });
        if (!o) throw new NotFoundException('Örneklem bulunamadı.');
        return o;
    }

    private bulgusu(id: string | null) {
        return id ? this.prisma.finding.findFirst({ where: { id, isDeleted: false }, select: { id: true, code: true, title: true } }) : null;
    }

    private async baglam(o: Ayrintili): Promise<OrneklemBaglami> {
        const bulgu = await this.bulgusu(o.findingId);
        return {
            durum: o.status, ek: await ekDurumu(this.prisma, 'ORNEKLEM', o), denetimAcik: ACIK_DENETIMLER.includes(o.audit.status), gorevliler: this.gorevliler(o.audit),
            kalan: o.sampleSize - o.incelenen, incelenen: o.incelenen, aykiri: o.deviationsFound,
            bulgu: bulgu && (bulgu.code ?? bulgu.title), onayliAdim: o.tests.some(t => t.status === ADIM.ONAYLANDI),
        };
    }

    private gorevliler(d: { supervisorId: string | null; teamMembers: { userId: string }[] }): string[] {
        return [...new Set([d.supervisorId, ...d.teamMembers.map(u => u.userId)].filter((k): k is string => !!k))];
    }

    private async calisilabilirDenetim(id: string, user: any) {
        const d = await this.prisma.audit.findFirst({ where: { AND: [{ id, isDeleted: false }, gorulebilirDenetim(user)] }, select: { status: true, supervisorId: true, teamMembers: AYRINTI.audit.select.teamMembers } });
        if (!d) throw new NotFoundException('Denetim bulunamadı.');
        this.denetimAcik(d.status);
        this.calisiyorMu(this.gorevliler(d), user);
    }

    private calisiyorMu(gorevliler: string[], user: any) {
        if (!calisabilir({ gorevliler }, user)) throw new BadRequestException('Bu denetimde görevli değilsiniz.');
    }

    private denetimAcik(durum: string) {
        if (!ACIK_DENETIMLER.includes(durum)) throw new ConflictException(`Denetimin durumu "${durum}" olduğu için örneklem değiştirilemez.`);
    }

    private ozet(satirlar: TabloSatiri[]): string {
        const h = createHash('sha256');
        for (const s of satirlar) h.update(JSON.stringify(s)).update('\n');
        return h.digest('hex');
    }

    private async yaz(action: string, details: string, id: string, auditId: string) {
        await this.kayitlar.createLog({ action, details, targetType: 'AuditSample', targetId: id, auditId });
        await akisIlerledi('ORNEKLEM', id);
    }
}

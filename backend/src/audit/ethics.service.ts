import { yili } from '../common/tarih';
import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { simpleParser } from 'mailparser';
import { yetkiliMi } from '../auth/permission.util';
import { epostaDosyasiniOku, EpostaDosyasi, emlOku } from '../common/eposta-dosyasi';
import { sifrele, sifreCoz, sifreliMi } from '../common/field-crypto';
import { gunAnahtari, kalanGun } from '../common/is-gunu';
import { varsayilani } from '../common/listeler/listeler';
import { AuditLogService } from '../common/logs/audit-log.service';
import { bildir } from '../common/notification/bildir';
import { NumaraService } from '../common/numara/numara.service';
import { PrismaService } from '../common/prisma.service';
import { ZamanlanmisGorev } from '../common/request-context';
import { ETIK_EPOSTA, GelenEposta } from '../eposta/gelen.service';
import { epostaEkle } from '../eposta/kuyruk';
import { ElleEtikBildirimDto, EtikBildirimDto } from './dto/ethics.dto';
import { TAKIP_KODU_BICIMI, takipKoduOzeti, takipKoduUret } from './ethics-code.util';
import { ETIK } from './etik-akisi';
import { dosyaAdi, ekiSakla, EN_BUYUK_EK, EN_COK_EK, EtikEki } from './etik-ekleri';
import { etikYetkilileri, gorebilir } from './etik-gizlilik';
import { etikAdresi, EtikIncelemeService, etikSonGunu } from './etik-inceleme.service';

/** Veritabanında şifreli duran bildirim alanları. */
const SIFRELI_ALANLAR = ['name', 'email', 'phone', 'description', 'closingSummary', 'disciplinaryActionDetails', 'internalNotes', 'adiGecenler'] as const;
/** Bildirim sahibinin takip koduyla ekleyebileceği toplam dosya */
const SAHIBININ_EK_SINIRI = 20;
const ILETILMIS = /^\s*(?:fwd?|[iİ]lt|yönl)\s*:/i;
type YeniBildirim = Omit<Prisma.EthicsReportUncheckedCreateInput, 'trackingCode' | 'recordNo' | 'status' | 'slaDeadline' | 'priority'>;
interface AcilanBildirim { id: string; recordNo: string | null; trackingCode: string }

/** Bildirimlerin kayda alınması: Etik Hat sayfası, Etik Hat e-postası, elle kayıt ve bildirim sahibinin takip koduyla yaptıkları. */
@Injectable()
export class EthicsService implements OnModuleInit {
    private readonly logger = new Logger(EthicsService.name);

    constructor(private prisma: PrismaService, private kayitlar: AuditLogService, private numaralar: NumaraService, private inceleme: EtikIncelemeService) { }

    private maskText(text: string | null | undefined): string | null {
        if (!text) return null;
        if (text.length <= 2) return text;
        const visibleLen = Math.max(1, Math.floor(text.length * 0.2)); // Show 20%
        return text.substring(0, visibleLen) + '*'.repeat(text.length - visibleLen);
    }

    private maskEmail(email: string | null | undefined): string | null {
        if (!email) return null;
        const parts = email.split('@');
        if (parts.length !== 2) return this.maskText(email);
        const name = parts[0];
        const domain = parts[1];
        return this.maskText(name) + '@' + domain;
    }

    /**
     * Eski kayıtların kapalı hâle getirilmesi: açık duran takip kodunun yerine özeti yazılır, kayıt numarası verilir,
     * şifresiz metinler şifrelenir. Dönüştürülmüş kayıtlara dokunmaz.
     */
    async onModuleInit() {
        const eskiler = await this.prisma.ethicsReport.findMany({ where: { recordNo: null }, orderBy: { created_at: 'asc' } });
        for (const r of eskiler) {
            await this.prisma.ethicsReport.update({
                where: { id: r.id },
                data: {
                    recordNo: await this.numaralar.sonraki('ETIK_BILDIRIM', { yil: yili(r.created_at) }),
                    trackingCode: TAKIP_KODU_BICIMI.test(r.trackingCode) ? takipKoduOzeti(r.trackingCode) : r.trackingCode,
                    ...Object.fromEntries(SIFRELI_ALANLAR.map(alan => [alan, sifrele(sifreCoz(r[alan]))])),
                },
            });
            for (const m of await this.prisma.ethicsMessage.findMany({ where: { reportId: r.id } })) {
                if (!sifreliMi(m.content)) await this.prisma.ethicsMessage.update({ where: { id: m.id }, data: { content: sifrele(m.content)! } });
            }
            for (const n of await this.prisma.ethicsInvestigationNote.findMany({ where: { reportId: r.id } })) {
                if (!sifreliMi(n.content)) await this.prisma.ethicsInvestigationNote.update({ where: { id: n.id }, data: { content: sifrele(n.content)! } });
            }
        }
        if (eskiler.length) this.logger.log(`${eskiler.length} eski etik bildirim yeni kayıt düzenine geçirildi.`);
    }

    /** Bildirimi yazar. Aynı anda gelen bildirimlerde kayıt numarası çakışırsa yeni numarayla yeniden dener. */
    private async bildirimYaz(alanlar: YeniBildirim): Promise<AcilanBildirim> {
        // Önceliği, inceleyecek kişiyi seçen yetkili belirler. O ana kadar süre orta önceliğe göre işler.
        const priority = 'Orta', slaDeadline = etikSonGunu(priority, alanlar.gelisTarihi ? new Date(alanlar.gelisTarihi) : new Date());
        for (let deneme = 1; ; deneme++) {
            const trackingCode = takipKoduUret();
            try {
                const kayit = await this.prisma.ethicsReport.create({
                    data: {
                        ...alanlar, ...Object.fromEntries(SIFRELI_ALANLAR.filter(a => alanlar[a]).map(a => [a, sifrele(alanlar[a] as string)])),
                        status: ETIK.YENI, priority, slaDeadline, trackingCode: takipKoduOzeti(trackingCode), recordNo: await this.numaralar.sonraki('ETIK_BILDIRIM'),
                    } as Prisma.EthicsReportUncheckedCreateInput,
                });
                // Kodun kendisi yalnızca bu dönüşte vardır; bildirim sahibine iletilir, saklanmaz.
                return { id: kayit.id, recordNo: kayit.recordNo, trackingCode };
            } catch (e: any) {
                if (e?.code !== 'P2002' || deneme >= 10) throw e;
            }
        }
    }

    /** Bildirimin içeriği sunucu günlüğüne hiçbir zaman yazılmaz. */
    private async bildirimAc(alanlar: YeniBildirim): Promise<AcilanBildirim> {
        try { return await this.bildirimYaz(alanlar); } catch (hata: any) {
            this.logger.error('Etik bildirim kaydedilemedi', hata?.code || hata?.name);
            throw new InternalServerErrorException('Bildirim kaydedilemedi. Daha sonra yeniden deneyin.');
        }
    }

    private log = (id: string, action: string, details: string, user: string) => this.kayitlar.createLog({ action, details, user, targetType: 'ETHICS', targetId: id });

    /** Önce adı geçen yetkililere kapatılır, haber ondan sonra gider. */
    private async duyur({ id, recordNo }: AcilanBildirim) {
        await this.inceleme.adiGecenleriGizle(id);
        await this.inceleme.yetkililereBildir(id, 'ETHICS:ASSIGN', 'Yeni etik bildirim', `${recordNo ?? 'Kayıt'}: inceleyecek kişiyi seçin.`);
    }

    private alindiYaz = (adres: string, b: AcilanBildirim, yanitlanan?: string) =>
        epostaEkle(this.prisma, 'ETIK_ALINDI', { kime: [adres], alanlar: { 'Takip Kodu': b.trackingCode }, yol: '/ethics', yanitlanan, hedef: { tur: 'ETHICS', id: b.id } });

    /** Kayıt oluştuktan sonraki işler birbirini engellemez. Yapılamayan iş, bildirimin geçmişine yazılır. */
    private async kayittanSonra(id: string, isler: Record<string, () => Promise<unknown>>) {
        const yapilamayan: string[] = [];
        for (const [ad, is] of Object.entries(isler)) {
            try { await is(); } catch (hata: any) {
                yapilamayan.push(ad);
                this.logger.error(`Etik bildirim: ${ad} yapılamadı.`, hata?.code || hata?.name);
                await this.log(id, 'ETHICS_SUBMITTED', `${ad} yapılamadı.`, 'Sistem');
            }
        }
        return yapilamayan;
    }

    // ---- Etik Hat sayfası ----

    /** Form girişsiz olduğu için geliş yolunu gönderen belirleyemez. Anonim bildirimde kimlik gönderilmiş olsa bile saklanmaz. */
    async createReport({ type, description, anonymous = true, name, email, phone }: EtikBildirimDto) {
        const kimlik = anonymous ? {} : { name, email, phone };
        const b = await this.bildirimAc({ type, description, ...kimlik, anonymous: anonymous || !(name || email || phone), source: 'Etik Hat' });
        await this.log(b.id, 'ETHICS_SUBMITTED', 'Geliş yolu: Etik Hat.', 'ANONYMOUS');
        await this.kayittanSonra(b.id, { 'Yetkililere haber verme': () => this.duyur(b), ...(!anonymous && email && { 'Alındı yazısını gönderme': () => this.alindiYaz(email, b) }) });
        return { trackingCode: b.trackingCode };
    }

    /** Takip koduyla gelen isteklerde bildirimi bulur. */
    private async kodla(trackingCode: string) {
        const b = await this.prisma.ethicsReport.findUnique({ where: { trackingCode: takipKoduOzeti(trackingCode) }, select: { id: true, status: true } });
        if (!b) throw new NotFoundException('Bu takip koduyla kayıtlı bir bildirim yok.');
        return b;
    }
    private async kodlaAcik(trackingCode: string) {
        const b = await this.kodla(trackingCode);
        if (b.status === ETIK.KAPANDI) throw new ConflictException('Bildiriminiz sonuçlandı. Ekleyeceğiniz bir şey varsa yeni bir bildirim yapabilirsiniz.');
        return b.id;
    }

    /**
     * Bildirim sahibinin takip koduyla gördüğü kayıt. Yalnızca burada sayılan alanlar döner;
     * inceleme notları, öncelik, inceleyen kişi ve kurumun eklediği belgeler dışarı verilmez.
     */
    async queryReportByCode(trackingCode: string) {
        const { id } = await this.kodla(trackingCode);
        const r = await this.prisma.ethicsReport.findUniqueOrThrow({
            where: { id },
            select: {
                type: true, anonymous: true, description: true, status: true, name: true, email: true, phone: true, created_at: true, closedAt: true, assignedAt: true,
                messages: { where: { isInternal: false }, orderBy: { created_at: 'asc' }, select: { id: true, content: true, isFromReporter: true, created_at: true } },
                evidences: { where: { isInternal: false }, orderBy: { created_at: 'asc' }, select: { id: true, fileName: true, fileUrl: true, fileType: true, fileSize: true, created_at: true } },
            },
        });
        await this.log(id, 'ETHICS_QUERY', '', 'ANONYMOUS');
        const kapandi = r.status === ETIK.KAPANDI;
        return {
            type: r.type, anonymous: r.anonymous, description: sifreCoz(r.description), name: this.maskText(sifreCoz(r.name)), email: this.maskEmail(sifreCoz(r.email)), phone: this.maskText(sifreCoz(r.phone)),
            // Kurum içi aşamalar (beyan, onay) bildirim sahibine üç adımla gösterilir.
            asama: kapandi ? 'SONUCLANDI' : r.status === ETIK.YENI ? 'ALINDI' : 'INCELENIYOR', createdAt: r.created_at, assignedAt: r.assignedAt, closedAt: r.closedAt,
            messages: r.messages.map(m => ({ id: m.id, content: sifreCoz(m.content), createdAt: m.created_at, kurumdan: !m.isFromReporter })),
            evidences: r.evidences.map(({ created_at, fileUrl, ...e }) => ({ ...e, dosya: dosyaAdi(fileUrl), createdAt: created_at })),
        };
    }

    async sahibininMesaji(trackingCode: string, metin: string) {
        const id = await this.kodlaAcik(trackingCode);
        await this.mesajYaz(id, metin);
        await this.mesajiDuyur(id);
        return { success: true };
    }

    async sahibininEki(trackingCode: string, dosya: EtikEki | undefined) {
        const id = await this.kodlaAcik(trackingCode);
        if (!dosya) throw new BadRequestException('Dosya seçin.');
        if (await this.prisma.ethicsEvidence.count({ where: { reportId: id, isInternal: false } }) >= SAHIBININ_EK_SINIRI) throw new BadRequestException(`Bir bildirime en fazla ${SAHIBININ_EK_SINIRI} dosya eklenir.`);
        const { fileName, fileSize } = await ekiSakla(this.prisma, id, dosya);
        await this.log(id, 'EVIDENCE_UPLOADED', 'Bildirim sahibi dosya ekledi.', 'ANONYMOUS');
        await this.mesajiDuyur(id, true);
        return { fileName, fileSize };
    }

    private async mesajYaz(reportId: string, metin: string, epostaKimligi?: string) {
        await this.prisma.ethicsMessage.create({ data: { reportId, content: sifrele(metin)!, isFromReporter: true, epostaKimligi } });
        await this.log(reportId, 'MESSAGE_SENT', 'Bildirim sahibi mesaj gönderdi.', 'SYSTEM_ANONYMOUS');
        // Yeni mesajda bir yetkilinin adı geçiyorsa bildirim o andan sonra ona kapanır.
        await this.inceleme.adiGecenleriGizle(reportId);
    }

    /** Haber inceleyene, inceleyen yoksa atama yapanlara gider. Yeni açılan bildirimin dosyaları ayrıca duyurulmaz. */
    private async mesajiDuyur(id: string, dosya = false) {
        const b = await this.prisma.ethicsReport.findUniqueOrThrow({ where: { id }, select: { recordNo: true, assigneeId: true, created_at: true } });
        const title = dosya ? 'Etik bildirime dosya eklendi' : 'Bildirim sahibinden mesaj var', description = `${b.recordNo}: bildirim sahibi ${dosya ? 'yeni dosya ekledi' : 'yeni mesaj yazdı'}.`;
        if (await this.prisma.notification.count({ where: { title, description, isRead: false } })) return;
        if (b.assigneeId) await bildir(this.prisma, [b.assigneeId], { title, description, type: 'warning', category: 'Etik', link: etikAdresi(id) });
        else if (!dosya || Date.now() - b.created_at.getTime() > 10 * 60000) await this.inceleme.yetkililereBildir(id, 'ETHICS:ASSIGN', title, description);
    }

    // ---- Elle kayıt ----

    private kayitliMi = async (kimlik: string) => {
        const [b, m] = await Promise.all([this.prisma.ethicsReport.count({ where: { emailMessageId: kimlik } }), this.prisma.ethicsMessage.count({ where: { epostaKimligi: kimlik } })]);
        return b + m > 0;
    };

    /** Kurumda başka bir adrese gelen ihbar iletilmişse asıl ihbar içteki e-postadır. */
    private asilIleti = (e: EpostaDosyasi) => (e.icIletiler.length === 1 && e.metin.length < 500 ? e.icIletiler[0] : e);

    /** Pencereye bırakılan e-postadan formu doldurur; hiçbir şey kaydetmez. */
    async epostayiOku(dosya: EtikEki | undefined) {
        if (!dosya) throw new BadRequestException('E-posta dosyasını seçin.');
        const e = this.asilIleti(await epostaDosyasiniOku(dosya));
        return {
            ad: e.gonderen.ad, eposta: e.gonderen.adres, konu: e.konu, metin: [e.konu, e.metin].filter(Boolean).join('\n\n'), tarih: e.tarih && gunAnahtari(e.tarih),
            ekler: e.ekler.map(x => ({ ad: x.ad, boyut: x.icerik.length })), kayitli: await this.kayitliMi(e.kimlik),
        };
    }

    /** Telefonla, dilekçeyle, yüz yüze ya da başka bir adrese gelen bildirim. Adı yazılmayan bildirim anonim sayılır. */
    async elleKaydet(dto: ElleEtikBildirimDto, dosyalar: { eposta?: EtikEki; ekler?: EtikEki[] }, user: any) {
        if (dto.gelisTarihi.slice(0, 10) > gunAnahtari(new Date())) throw new BadRequestException('Geliş tarihi ileri bir gün olamaz.');
        if (dto.koduGonder && !dto.email) throw new BadRequestException('Takip kodunu göndermek için bildirim sahibinin e-posta adresini yazın.');
        const anonim = !dto.name && !dto.email && !dto.phone;
        const ileti = dosyalar.eposta ? this.asilIleti(await epostaDosyasiniOku(dosyalar.eposta)) : null;
        if (ileti && await this.kayitliMi(ileti.kimlik)) throw new ConflictException('Bu e-posta daha önce kaydedilmiş.');
        const b = await this.bildirimAc({
            type: dto.type, description: dto.description, name: dto.name, email: dto.email, phone: dto.phone, anonymous: anonim, source: dto.source, adiGecenler: dto.adiGecenler,
            gelisTarihi: new Date(`${dto.gelisTarihi.slice(0, 10)}T12:00:00+03:00`), emailMessageId: ileti?.kimlik,
        });
        await this.log(b.id, 'ETHICS_SUBMITTED', `Elle kaydedildi. Geliş yolu: ${dto.source}.`, user.displayName);
        const alinmayan: string[] = [];
        const yapilamayan = await this.kayittanSonra(b.id, {
            'Dosyaları saklama': async () => {
                const ekler = [...(ileti?.ekler ?? []).map(e => ({ originalname: e.ad, mimetype: e.tur, buffer: e.icerik })), ...(dosyalar.ekler ?? [])];
                alinmayan.push(...await this.ekleriSakla(b.id, ekler, user.id));
                // Özgün e-posta gönderenin kimliğini taşır; bildirim adsız kaydediliyorsa saklanmaz.
                if (dosyalar.eposta && !anonim) alinmayan.push(...await this.ekleriSakla(b.id, [dosyalar.eposta], user.id, true));
            },
            'Yetkililere haber verme': () => this.duyur(b),
            ...(dto.koduGonder && { 'Alındı yazısını gönderme': () => this.alindiYaz(dto.email!, b) }),
        });
        const gonderildi = !!dto.koduGonder && !yapilamayan.includes('Alındı yazısını gönderme');
        const gorur = yetkiliMi(user, 'ETHICS:VIEW_ALL') && !!await this.prisma.ethicsReport.count({ where: { AND: [{ id: b.id }, gorebilir(user.id)] } });
        // Kod bildirim sahibine e-postayla gittiyse kaydeden kişi görmez; onun yerine yazışamaz.
        return { id: gorur ? b.id : null, recordNo: b.recordNo, trackingCode: gonderildi ? null : b.trackingCode, alinmayan, saklanamadi: yapilamayan.includes('Dosyaları saklama') };
    }

    /** Alınmayan eklerin adını ve nedenini döner; nedeni bildirimin geçmişine de yazılır. */
    private async ekleriSakla(reportId: string, ekler: EtikEki[], yukleyenId?: string, icDosya = false): Promise<string[]> {
        const alinmayan: string[] = [];
        for (const [i, ek] of ekler.entries()) {
            try {
                if (i >= EN_COK_EK) throw new BadRequestException(`Bir kayda en fazla ${EN_COK_EK} dosya eklenir.`);
                if (ek.buffer.length > EN_BUYUK_EK) throw new BadRequestException('Dosya 25 MB sınırını aşıyor.');
                await ekiSakla(this.prisma, reportId, ek, { yukleyenId, icDosya });
            } catch (hata) {
                if (!(hata instanceof BadRequestException)) throw hata;
                alinmayan.push(`${ek.originalname}: ${hata.message}`);
                await this.log(reportId, 'EVIDENCE_UPLOADED', `"${ek.originalname}" alınmadı. ${hata.message}`, 'Sistem');
            }
        }
        return alinmayan;
    }

    // ---- Etik Hat e-postası ----

    /**
     * Etik Hat adresine gelen e-posta: yazışmanın devamıysa bildirime mesaj olarak eklenir, değilse yeni bildirim açılır.
     * Kayıt oluştuysa true döner. Dönmezse e-posta kutuda okunmamış kalır ve yeniden denenir.
     */
    @OnEvent(ETIK_EPOSTA)
    async epostaGeldi(gelen: GelenEposta): Promise<boolean> {
        try {
            if (await this.kayitliMi(gelen.kimlik)) return true;
            const devami = await this.yazismaninBildirimi(gelen);
            const ekler = gelen.ekler.map(e => ({ originalname: e.tur === 'message/rfc822' && !/\.eml$/i.test(e.ad) ? 'ekli e-posta.eml' : e.ad, mimetype: e.tur, buffer: e.icerik }));
            if (devami?.acik) {
                await this.mesajYaz(devami.id, gelen.metin.split(/^\s*(?:>|-{3,}|_{5,}|(?:Kimden|From|Gönderen):)/m)[0].trim() || gelen.metin || gelen.konu, gelen.kimlik);
                await this.kayittanSonra(devami.id, { 'Ekleri saklama': () => this.ekleriSakla(devami.id, ekler), 'Yetkililere haber verme': () => this.mesajiDuyur(devami.id) });
                return true;
            }
            const asil = await this.iletilenBildirim(gelen);
            if (asil && await this.kayitliMi(asil.kimlik)) return true;
            const { ad, adres, metin, kimlik } = asil ?? { ad: gelen.ad ?? null, adres: gelen.kimden as string | null, metin: [gelen.konu, gelen.metin].filter(Boolean).join('\n\n'), kimlik: gelen.kimlik };
            const b = await this.bildirimYaz({
                type: varsayilani('ETIK_KONU', 'E_POSTA'), anonymous: !ad && !adres, name: ad || adres?.split('@')[0], email: adres, description: metin, source: 'E-posta', emailMessageId: kimlik,
                ...(asil?.tarih && asil.tarih < new Date() && { gelisTarihi: asil.tarih }),
            });
            await this.kayittanSonra(b.id, {
                'Geçmişe yazma': () => this.log(b.id, 'ETHICS_EMAIL_RECEIVED', asil ? `${gelen.ad || gelen.kimden} tarafından Etik Hat adresine iletildi.` : devami ? `Kapanan ${devami.recordNo} numaralı bildirime gelen yanıttan açıldı.` : '', 'Etik Hat e-postası'),
                'Ekleri saklama': () => this.ekleriSakla(b.id, asil?.ekler ?? ekler),
                'Yetkililere haber verme': () => this.duyur(b),
                ...(adres && { 'Alındı yazısını gönderme': () => this.alindiYaz(adres, b, kimlik.startsWith('<') ? kimlik : undefined) }),
            });
            return true;
        } catch (hata: any) {
            // İletinin içeriği sunucu günlüğüne yazılmaz.
            this.logger.error('Etik Hat adresine gelen e-posta kaydedilemedi.', hata?.code || hata?.name);
            return false;
        }
    }

    /**
     * Etik yetkilisinin kendisine gelen ihbarı Etik Hat adresine iletmesi: bildirimin sahibi ileten değil, asıl gönderendir.
     * Asıl gönderen okunamıyorsa bildirim adsız açılır ve kimseye alındı yazısı gitmez.
     */
    private async iletilenBildirim(e: GelenEposta): Promise<{ ad: string | null; adres: string | null; metin: string; kimlik: string; tarih: Date | null; ekler?: EtikEki[] } | null> {
        const ek = e.ekler.find(x => x.tur === 'message/rfc822');
        if ((!ek && !ILETILMIS.test(e.konu)) || !(await etikYetkilileri(this.prisma)).some(k => k.email?.toLowerCase() === e.kimden)) return null;
        if (ek) {
            const i = await emlOku(await simpleParser(ek.icerik), ek.icerik);
            return { ad: i.gonderen.ad, adres: i.gonderen.adres, metin: [i.konu, i.metin].filter(Boolean).join('\n\n'), kimlik: i.kimlik, tarih: i.tarih, ekler: i.ekler.map(x => ({ originalname: x.ad, mimetype: x.tur, buffer: x.icerik })) };
        }
        const satir = /^[>*\s]*(?:Kimden|From|Gönderen)\s*:\**\s*(.+)$/im.exec(e.metin)?.[1] ?? '', adres = /[^\s<>\[\]()"':;,]+@[^\s<>\[\]()"':;,]+\.[a-z]{2,}/i.exec(satir)?.[0].toLowerCase() ?? null;
        const ad = satir.split(/[<[(]/)[0].replace(/["*]/g, '').trim();
        return { ad: ad && !ad.includes('@') ? ad : null, adres, metin: [e.konu, e.metin].filter(Boolean).join('\n\n'), kimlik: e.kimlik, tarih: null };
    }

    /** Yalnızca bildirim sahibinin kendi adresinden gelen yanıt bildirimine bağlanır. */
    private async yazismaninBildirimi(e: GelenEposta): Promise<{ id: string; recordNo: string | null; acik: boolean } | null> {
        if (!e.yanitladigi.length) return null;
        const kimlikler = e.yanitladigi.map(k => /^<etik\.([a-z0-9]+)\./.exec(k)?.[1]).filter((x): x is string => !!x);
        const b = await this.prisma.ethicsReport.findFirst({ where: { OR: [{ id: { in: kimlikler } }, { emailMessageId: { in: e.yanitladigi } }] }, select: { id: true, email: true, recordNo: true, status: true }, orderBy: { created_at: 'desc' } });
        return b && sifreCoz(b.email)?.toLowerCase() === e.kimden ? { id: b.id, recordNo: b.recordNo, acik: b.status !== ETIK.KAPANDI } : null;
    }

    // ---- Süre takibi ----

    /** Üç gün ve bir gün kala, son gün ve sonra haftada bir. İş o sırada kimin elindeyse ona, süre geçtiyse atama yapanlara da gider. */
    @ZamanlanmisGorev(CronExpression.EVERY_DAY_AT_9AM, 'Etik bildirim süre takibi')
    async sureleriIzle(bugun = new Date()) {
        const bildirimler = await this.prisma.ethicsReport.findMany({ where: { status: { not: ETIK.KAPANDI }, slaDeadline: { not: null } }, select: { id: true, recordNo: true, slaDeadline: true, assigneeId: true, sunanId: true, status: true } });
        for (const b of bildirimler) {
            const kalan = kalanGun(b.slaDeadline!, bugun);
            if (![3, 1, 0].includes(kalan) && !(kalan < 0 && -kalan % 7 === 0)) continue;
            const sure = kalan > 0 ? `son ${kalan} gün` : kalan === 0 ? 'süresi bugün doluyor' : `süresi ${-kalan} gün önce doldu`;
            const title = kalan < 0 ? 'Etik bildirimin süresi geçti' : 'Etik bildirimin süresi doluyor', description = `${b.recordNo ?? 'Bildirim'}: ${sure}.`;
            const inceleyende = b.assigneeId && b.status !== ETIK.ONAYDA;
            if (inceleyende) await bildir(this.prisma, [b.assigneeId], { title, description, type: 'warning', category: 'Etik', link: etikAdresi(b.id) });
            if (b.status === ETIK.ONAYDA) await this.inceleme.yetkililereBildir(b.id, 'ETHICS:CLOSE', title, description, [b.sunanId]);
            else if (!inceleyende || kalan < 0) await this.inceleme.yetkililereBildir(b.id, 'ETHICS:ASSIGN', title, description, [b.assigneeId]);
        }
    }
}

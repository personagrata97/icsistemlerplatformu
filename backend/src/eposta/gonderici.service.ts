import * as fs from 'fs';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { GidenEposta } from '@prisma/client';
import * as nodemailer from 'nodemailer';
import MailComposer = require('nodemailer/lib/mail-composer');
import { sifreCoz, SIFRE_COZULEMEDI } from '../common/field-crypto';
import { pngMi } from '../common/gorsel';
import { logoYolu } from '../common/kurum/kurum-kimligi';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { ZamanlanmisGorev } from '../common/request-context';
import { epostaEkle } from './kuyruk';
import { kutuIstegi, microsoftKullanilir } from './microsoft365';
import { takvimMetni } from './takvim-daveti';
import { epostaHtml, EpostaIcerigi, epostaMetni } from './tasarim';

export const DURUM = { BEKLIYOR: 'BEKLIYOR', GONDERILIYOR: 'GONDERILIYOR', GONDERILDI: 'GONDERILDI', GONDERILEMEDI: 'GONDERILEMEDI' } as const;
/** Başarısız denemeden sonra beklenecek dakika; hepsi tükenince e-posta gönderilemedi sayılır. */
const BEKLEME = [1, 5, 15, 60, 240];
const DAKIKA = 60000;
/** Açıklaması e-postaya yazılmayan modüller; kişi ayrıntıyı sistemde okur. */
const AYRINTISIZ = ['sanction', 'ethics'];

/** Gönderenin adresi "Ad <adres>" biçiminde de yazılabilir. */
const adres = (gonderen: string) => /<([^>]+)>/.exec(gonderen)?.[1] ?? gonderen.trim();
const kisalt = (hata: unknown) => (hata instanceof Error ? hata.message : String(hata)).replace(/\s+/g, ' ').slice(0, 300);

interface Hesap { gonderen: string; kullanici?: string; sifre?: string }
export interface BaglantiDurumu { yontem: 'SMTP' | 'MICROSOFT365' | null; sunucu: string | null; gonderen: string | null; etikGonderen: string | null; eksik: string[] }

/** Bekleyen e-postaları gönderir. Sunucuya ulaşılamazsa artan aralıklarla yeniden dener. */
@Injectable()
export class GondericiService {
    private readonly logger = new Logger('E-posta gönderimi');
    private suruyor = false;

    constructor(private prisma: PrismaService, private bildirimler: NotificationService) { }

    durum(): BaglantiDurumu {
        const o = process.env, yontem = microsoftKullanilir() ? 'MICROSOFT365' : o.SMTP_HOST ? 'SMTP' : null;
        const eksik = !yontem ? ['SMTP_HOST'] : [
            ...(yontem === 'MICROSOFT365' ? ['M365_TENANT_ID', 'M365_CLIENT_ID', 'M365_CLIENT_SECRET'].filter(a => !o[a]) : []), ...(!o.SMTP_FROM && !o.SMTP_USER ? ['SMTP_FROM'] : []),
        ];
        return {
            yontem, sunucu: yontem === 'SMTP' ? `${o.SMTP_HOST}:${o.SMTP_PORT || 587}` : yontem ? 'Microsoft 365' : null, gonderen: this.hesap(false).gonderen || null,
            etikGonderen: o.ETHICS_EMAIL_USER || null, eksik,
        };
    }

    /** Etik Hat e-postaları kendi posta kutusundan gider; yanıtlar da oraya döner. */
    private hesap(etik: boolean): Hesap {
        const o = process.env;
        if (etik && o.ETHICS_EMAIL_USER) return { gonderen: `Etik Hat <${o.ETHICS_EMAIL_USER}>`, kullanici: o.ETHICS_EMAIL_USER, sifre: o.ETHICS_EMAIL_PASSWORD };
        return { gonderen: o.SMTP_FROM || o.SMTP_USER || '', kullanici: o.SMTP_USER, sifre: o.SMTP_PASS };
    }

    @Cron('* * * * *')
    async isle() {
        if (this.suruyor) return;
        this.suruyor = true;
        try {
            await this.bildirimleriTopla();
            // Gönderim sırasında kapanan sunucunun yarım bıraktıkları
            await this.prisma.gidenEposta.updateMany({ where: { durum: DURUM.GONDERILIYOR, sonrakiDeneme: { lt: new Date(Date.now() - 10 * DAKIKA) } }, data: { durum: DURUM.BEKLIYOR } });
            const sira = await this.prisma.gidenEposta.findMany({ where: { durum: DURUM.BEKLIYOR, sonrakiDeneme: { lte: new Date() } }, orderBy: { created_at: 'asc' }, take: 50 });
            for (const e of sira) await this.gonder(e);
        } catch (hata) {
            this.logger.error('Bekleyen e-postalar okunamadı.', kisalt(hata));
        } finally {
            this.suruyor = false;
        }
    }

    /** Kişiden iş bekleyen bildirimler iki dakika okunmazsa kişi başına tek e-postada toplanır. */
    private async bildirimleriTopla() {
        const bekleyen = await this.prisma.notification.findMany({ where: { epostaBekliyor: true, createdAt: { lt: new Date(Date.now() - 2 * DAKIKA) } }, orderBy: { createdAt: 'asc' }, take: 500, include: { user: true } });
        const kisiler = new Map<string, typeof bekleyen>();
        for (const b of bekleyen) if (!b.isRead && b.user.isActive && !b.user.isDeleted && b.user.epostaBildirimi && b.user.email) kisiler.set(b.userId, [...(kisiler.get(b.userId) ?? []), b]);
        for (const liste of kisiler.values()) {
            const { user } = liste[0], tek = liste.length === 1 ? liste[0] : null;
            await epostaEkle(this.prisma, 'BILDIRIM', {
                kime: [user.email!], yol: tek?.link ?? '/',
                alanlar: {
                    'Ad Soyad': user.displayName, Sayı: liste.length,
                    Kayıtlar: { basliklar: ['Konu', 'Açıklama'], satirlar: liste.map(b => [b.title, AYRINTISIZ.includes(b.module) || b.category === 'Etik' ? 'Ayrıntısını sistemde görebilirsiniz.' : b.description]) },
                },
            });
        }
        if (bekleyen.length) await this.prisma.notification.updateMany({ where: { id: { in: bekleyen.map(b => b.id) } }, data: { epostaBekliyor: false } });
    }

    /** Etik Hat e-postasının içeriği (takip kodu, yazışma) gönderildikten sonra saklanmaz. */
    private async gonder(e: GidenEposta) {
        // Aynı e-postayı iki sunucu birden göndermesin.
        const { count } = await this.prisma.gidenEposta.updateMany({ where: { id: e.id, durum: DURUM.BEKLIYOR }, data: { durum: DURUM.GONDERILIYOR, sonrakiDeneme: new Date() } });
        if (!count) return;
        try {
            const { eksik } = this.durum();
            if (eksik.length) throw Object.assign(new Error('E-posta sunucusu tanımlı değil.'), { kalici: true });
            await this.ilet(e);
            await this.prisma.gidenEposta.update({ where: { id: e.id }, data: { durum: DURUM.GONDERILDI, gonderim: new Date(), deneme: e.deneme + 1, hata: null, ...(e.gizli && { icerik: '' }) } });
        } catch (hata: any) {
            const bitti = hata?.kalici || hata?.responseCode >= 500 || e.deneme >= BEKLEME.length;
            await this.prisma.gidenEposta.update({
                where: { id: e.id }, data: { durum: bitti ? DURUM.GONDERILEMEDI : DURUM.BEKLIYOR, deneme: e.deneme + 1, hata: kisalt(hata), sonrakiDeneme: new Date(Date.now() + (BEKLEME[e.deneme] ?? 0) * DAKIKA) },
            });
            this.logger.warn(`"${e.gizli ? e.metin : e.konu}" gönderilemedi (${e.deneme + 1}. deneme): ${kisalt(hata)}`);
            if (bitti && e.gonderenId && !hata?.kalici) {
                await this.bildirimler.create({ userId: e.gonderenId, title: 'E-posta gönderilemedi', description: e.gizli ? 'Etik bildirim sahibine yazdığınız yanıt e-postayla iletilemedi.' : `${e.konu}. Alıcının adresini denetleyin.`, type: 'error', module: e.modul === 'ethics' ? 'audit' : e.modul, category: 'E-posta', link: e.gizli ? '/audit/ethics' : undefined, epostasiz: true });
            }
        }
    }

    /** Sunucuya ulaşılamayan e-postaları sistem yöneticisi günde bir kez öğrenir. */
    @ZamanlanmisGorev('30 8 * * 1-5', 'E-posta denetimi')
    async gonderilemeyenleriBildir() {
        const sayi = await this.prisma.gidenEposta.count({ where: { durum: DURUM.GONDERILEMEDI, created_at: { gt: new Date(Date.now() - 86400000) } } });
        if (sayi) await this.bildirimler.notifyByPermission('ADMIN:PARAM_EDIT', { title: 'Gönderilemeyen e-postalar', description: `Son 24 saatte ${sayi} e-posta gönderilemedi.`, type: 'error', module: 'settings', link: '/settings/emails?tab=giden', epostasiz: true });
    }

    /** Ayarların doğruluğunu görmek için kuyruğa girmeden gönderilir; sunucunun yanıtı olduğu gibi döner. */
    async dene(kime: string): Promise<{ hata: string | null }> {
        const { eksik } = this.durum();
        if (eksik.length) return { hata: `Sunucunun ayar dosyasında eksik: ${eksik.join(', ')}` };
        const icerik: EpostaIcerigi = { bloklar: [{ tur: 'metin', satirlar: ['E-posta ayarları doğru. Platform bu adresten e-posta gönderebiliyor.'] }], gonderen: 'İç Sistemler Platformu' };
        try {
            await this.yolla(await this.hazirla('Deneme e-postası', [kime], [], icerik, this.hesap(false)), false, [kime]);
            return { hata: null };
        } catch (hata) {
            return { hata: kisalt(hata) };
        }
    }

    private async ilet(e: GidenEposta) {
        const coz = (m: string) => { const x = sifreCoz(m); if (!x || x === SIFRE_COZULEMEDI) throw Object.assign(new Error('İçerik çözülemedi.'), { kalici: true }); return JSON.parse(x); };
        const kime: string[] = e.gizli ? coz(e.kime) : JSON.parse(e.kime), bilgi: string[] = e.bilgi ? JSON.parse(e.bilgi) : [], hesap = this.hesap(e.gizli);
        const ek: Record<string, unknown> = {};
        if (e.takvim) {
            const davet = JSON.parse(e.takvim);
            ek.icalEvent = { method: davet.iptal ? 'CANCEL' : 'REQUEST', content: takvimMetni(davet, adres(hesap.gonderen), kime) };
        }
        // Bildirim sahibinin yanıtı bu kimlikle kendi bildirimine bağlanır (EthicsService).
        if (e.gizli && e.hedefId) ek.messageId = `<etik.${e.hedefId}.${e.id}@${adres(hesap.gonderen).split('@')[1]}>`;
        if (e.yanitlanan) Object.assign(ek, { inReplyTo: e.yanitlanan, references: e.yanitlanan });
        await this.yolla(await this.hazirla(e.konu, kime, bilgi, coz(e.icerik), hesap, ek), e.gizli, [...kime, ...bilgi]);
    }

    private hazirla(konu: string, kime: string[], bilgi: string[], icerik: EpostaIcerigi, hesap: Hesap, ek: Record<string, unknown> = {}): Promise<Buffer> {
        const logo = fs.readFileSync(logoYolu());
        return new MailComposer({
            from: hesap.gonderen, to: kime, cc: bilgi, subject: konu, text: epostaMetni(icerik), html: epostaHtml(konu, icerik, 'cid:logo'),
            attachments: [{ filename: 'logo', content: logo, cid: 'logo', contentType: pngMi(logo) ? 'image/png' : 'image/jpeg', contentDisposition: 'inline' }],
            // Karşı tarafın otomatik yanıtları geri dönüp döngü oluşturmasın.
            headers: { 'Auto-Submitted': 'auto-generated', 'X-Auto-Response-Suppress': 'All' }, ...ek,
        }).compile().build();
    }

    private async yolla(ileti: Buffer, etik: boolean, alicilar: string[]) {
        const hesap = this.hesap(etik), o = process.env;
        if (this.durum().yontem === 'MICROSOFT365') return void await kutuIstegi(adres(hesap.gonderen), 'sendMail', { method: 'POST', tur: 'text/plain', govde: ileti.toString('base64') });
        const tasiyici = nodemailer.createTransport({
            host: o.SMTP_HOST, port: Number(o.SMTP_PORT) || 587, secure: o.SMTP_SECURE === 'true', ...(hesap.sifre ? { auth: { user: hesap.kullanici, pass: hesap.sifre } } : {}),
            connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000,
        });
        try {
            await tasiyici.sendMail({ envelope: { from: adres(hesap.gonderen), to: alicilar }, raw: ileti });
        } finally {
            tasiyici.close();
        }
    }
}

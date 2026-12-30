import { createHash } from 'crypto';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as Imap from 'imap';
import { simpleParser, ParsedMail } from 'mailparser';
import { iletiMetni } from '../common/eposta-dosyasi';
import { NotificationService } from '../common/notification/notification.service';
import { kutuIstegi, microsoftKullanilir } from './microsoft365';

export const ETIK_EPOSTA = 'etik.eposta';
export interface GelenEposta { kimlik: string; kimden: string; ad?: string; konu: string; metin: string; ekler: { ad: string; tur: string; icerik: Buffer }[]; yanitladigi: string[] }
/** Kayda alınana kadar kutuda okunmamış duran ileti */
interface Okunmamis { icerik: Buffer; okundu: () => Promise<void> }
export interface EtikKutuDurumu { yontem: 'IMAP' | 'MICROSOFT365' | null; sonOkuma: Date | null; hata: string | null; bekleyen: number }

const DAKIKA = 60000;
/** Yeni ileti haberi gelmese de kutu bu aralıkla okunur; kaydedilemeyen ileti de böylece yeniden denenir. */
const ARALIK = 2 * DAKIKA;
/** Kutuya bu kadar süre ulaşılamazsa yetkililere haber verilir. */
const KESINTI = 60 * DAKIKA;
const hataMetni = (h: unknown) => (h instanceof Error ? h.message : String(h)).replace(/\s+/g, ' ').slice(0, 300);

/** Etik Hat posta kutusunu izler. İleti ancak bildirim kaydı oluştuktan sonra okundu işaretlenir, böylece hiçbir bildirim kaybolmaz. */
@Injectable()
export class GelenEpostaService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger('Etik Hat posta kutusu');
    private imap: Imap | null = null;
    private zamanlayici: NodeJS.Timeout | null = null;
    private kapaniyor = false;
    private suruyor = false;
    private yeniden = false;
    private sonOkuma: Date | null = null;
    private hata: string | null = null;
    private kesinti: { bas: number; bildirildi: boolean } | null = null;
    /** Kaydedilemeyen iletiler; her biri için bir kez haber verilir. */
    private kaydedilemeyen = new Set<string>();

    constructor(private readonly olaylar: EventEmitter2, private readonly bildirimler: NotificationService) { }

    onModuleInit() {
        if (!this.yontem()) return this.logger.log('Tanımlı değil, e-postayla gelen bildirimler okunmayacak.');
        void this.oku();
        this.zamanlayici = setInterval(() => void this.oku(), ARALIK);
    }

    onModuleDestroy() {
        this.kapaniyor = true;
        if (this.zamanlayici) clearInterval(this.zamanlayici);
        this.imap?.end();
    }

    private yontem(): EtikKutuDurumu['yontem'] {
        const o = process.env;
        if (o.ETHICS_EMAIL_HOST && o.ETHICS_EMAIL_USER && o.ETHICS_EMAIL_PASSWORD) return 'IMAP';
        return microsoftKullanilir() && o.ETHICS_EMAIL_USER ? 'MICROSOFT365' : null;
    }

    durum = (): EtikKutuDurumu => ({ yontem: this.yontem(), sonOkuma: this.sonOkuma, hata: this.hata, bekleyen: this.kaydedilemeyen.size });

    /** Okunmamış iletileri sırayla kayda alır. Okuma sürerken gelen haber, bitince bir kez daha okutur. */
    async oku() {
        if (this.kapaniyor) return;
        if (this.suruyor) { this.yeniden = true; return; }
        this.suruyor = true;
        try {
            const iletiler = this.yontem() === 'IMAP' ? await this.imapOkunmamis() : await this.microsoftOkunmamis();
            for (const ileti of iletiler) await this.isle(ileti);
            [this.sonOkuma, this.hata, this.kesinti] = [new Date(), null, null];
        } catch (h) {
            this.hata = hataMetni(h);
            this.logger.error(`Kutu okunamadı: ${this.hata}`);
            this.imap?.destroy();
            this.imap = null;
            await this.kesintiyiBildir();
        } finally {
            this.suruyor = false;
            if (this.yeniden) { this.yeniden = false; setImmediate(() => void this.oku()); }
        }
    }

    private async isle({ icerik, okundu }: Okunmamis) {
        const gelen = await cozumle(await simpleParser(icerik), process.env.ETHICS_EMAIL_USER ?? '', icerik);
        if (!gelen) return okundu();
        // Dinleyen, kaydı oluşturduysa true döner. İleti aksi halde okunmamış kalır ve yeniden denenir.
        const kaydedildi = (await this.olaylar.emitAsync(ETIK_EPOSTA, gelen)).includes(true);
        if (kaydedildi) { this.kaydedilemeyen.delete(gelen.kimlik); return okundu(); }
        if (this.kaydedilemeyen.has(gelen.kimlik)) return;
        this.kaydedilemeyen.add(gelen.kimlik);
        await this.haberVer('E-postayla gelen etik bildirim kaydedilemedi', 'Etik Hat kutusundaki bir e-posta kayda alınamadı. Yeniden deneniyor. Kutuyu açıp okunmamış e-postaya bakın.');
    }

    private async kesintiyiBildir() {
        this.kesinti ??= { bas: Date.now(), bildirildi: false };
        if (this.kesinti.bildirildi || Date.now() - this.kesinti.bas < KESINTI) return;
        this.kesinti.bildirildi = true;
        const metin = 'Etik Hat kutusu bir saattir okunamıyor. Kutuya gelen bildirimler bağlantı düzelene kadar sisteme düşmez.';
        await this.haberVer('Etik Hat posta kutusuna ulaşılamıyor', metin);
        await this.bildirimler.notifyByPermission('ADMIN:PARAM_EDIT', { title: 'Etik Hat posta kutusuna ulaşılamıyor', description: metin, type: 'error', module: 'settings', link: '/settings/emails?tab=baglanti' });
    }

    private haberVer = (title: string, description: string) =>
        this.bildirimler.notifyByPermission('ETHICS:ASSIGN', { title, description, type: 'error', category: 'Etik', link: '/audit/ethics' }).catch(h => this.logger.error(`Haber verilemedi: ${hataMetni(h)}`));

    // ---- IMAP ----

    private imapBaglan(): Promise<Imap> {
        const o = process.env;
        const imap = new Imap({
            user: o.ETHICS_EMAIL_USER!, password: o.ETHICS_EMAIL_PASSWORD!, host: o.ETHICS_EMAIL_HOST!, port: Number(o.ETHICS_EMAIL_PORT) || 993, tls: true, tlsOptions: { servername: o.ETHICS_EMAIL_HOST! }, authTimeout: 30000, connTimeout: 30000,
        });
        return new Promise((tamam, ret) => {
            const kapandi = () => { if (this.imap === imap) this.imap = null; };
            imap.once('ready', () => imap.openBox('INBOX', false, h => {
                if (h) return ret(h);
                imap.on('mail', () => void this.oku());
                this.logger.log('İzleniyor.');
                tamam(imap);
            }));
            imap.on('error', (h: Error) => { kapandi(); ret(h); });
            imap.once('close', () => { kapandi(); ret(new Error('Bağlantı kapandı.')); });
            imap.connect();
        });
    }

    private async imapOkunmamis(): Promise<Okunmamis[]> {
        const imap = this.imap ??= await this.imapBaglan();
        const sonuc = await sureyle<number[]>((tamam, ret) => imap.search(['UNSEEN'], (h, s) => (h ? ret(h) : tamam(s))));
        if (!sonuc.length) return [];
        return sureyle((tamam, ret) => {
            const iletiler: Okunmamis[] = [], istek = imap.fetch(sonuc, { bodies: '', markSeen: false });
            istek.on('message', ileti => {
                const parcalar: Buffer[] = [];
                let no = 0;
                ileti.on('body', akis => akis.on('data', (p: Buffer) => parcalar.push(p)));
                ileti.once('attributes', a => { no = a.uid; });
                ileti.once('end', () => iletiler.push({ icerik: Buffer.concat(parcalar), okundu: () => sureyle<void>((t, r) => imap.addFlags(no, '\\Seen', h => (h ? r(h) : t()))) }));
            });
            istek.once('error', ret);
            istek.once('end', () => tamam(iletiler));
        });
    }

    // ---- Microsoft 365 ----

    private async microsoftOkunmamis(): Promise<Okunmamis[]> {
        const kutu = process.env.ETHICS_EMAIL_USER!;
        const liste: any = await (await kutuIstegi(kutu, 'mailFolders/inbox/messages?$filter=isRead%20eq%20false&$select=id&$top=25')).json();
        const iletiler: Okunmamis[] = [];
        for (const { id } of liste.value as { id: string }[]) {
            const yol = `messages/${encodeURIComponent(id)}`;
            iletiler.push({
                icerik: Buffer.from(await (await kutuIstegi(kutu, `${yol}/$value`)).arrayBuffer()),
                okundu: async () => { await kutuIstegi(kutu, yol, { method: 'PATCH', tur: 'application/json', govde: '{"isRead":true}' }); },
            });
        }
        return iletiler;
    }
}

/** Sunucu yanıt vermezse iki dakika sonra vazgeçilir; okuma sonsuza kadar bekleyip durmaz. */
function sureyle<T>(is: (tamam: (v: T) => void, ret: (h: Error) => void) => void): Promise<T> {
    return new Promise((tamam, ret) => {
        const z = setTimeout(() => ret(new Error('Posta sunucusu yanıt vermedi.')), 2 * DAKIKA);
        is(v => { clearTimeout(z); tamam(v); }, h => { clearTimeout(z); ret(h); });
    });
}

/** Otomatik yanıtlar ve teslim edilemedi iletileri bildirim sayılmaz; sayılsaydı alındı yazısıyla sonsuz yazışma başlardı. */
export async function cozumle(p: ParsedMail, kutu: string, icerik: Buffer): Promise<GelenEposta | null> {
    const kimden = p.from?.value?.[0]?.address?.toLowerCase() ?? '', otomatik = String(p.headers.get('auto-submitted') ?? 'no').toLowerCase();
    if (!kimden || kimden === kutu.toLowerCase() || otomatik !== 'no' || /^(mailer-daemon|postmaster|no-?reply)@/.test(kimden)) return null;
    return {
        // Kimliği olmayan ileti, yeniden denemede ikinci kez kaydedilmesin diye içeriğinin özetiyle tanınır.
        kimlik: p.messageId ?? `ozet:${createHash('sha256').update(icerik).digest('hex')}`,
        kimden, ad: p.from?.value?.[0]?.name || undefined, konu: p.subject ?? '', metin: await iletiMetni(p),
        ekler: p.attachments.filter(e => !e.related).map(e => ({ ad: e.filename ?? 'ek', tur: e.contentType, icerik: e.content })),
        yanitladigi: [p.inReplyTo, ...[p.references ?? []].flat()].filter((x): x is string => !!x),
    };
}

import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as Imap from 'imap';
import { simpleParser, ParsedMail } from 'mailparser';

export const ETIK_EPOSTA = 'etik.eposta';
export interface GelenEposta { kimlik: string; kimden: string; ad?: string; konu: string; metin: string; ekler: { ad: string; tur: string; icerik: Buffer }[]; yanitladigi: string[] }

/** Etik Hat posta kutusunu izler. Adres ve şifre tanımlı değilse çalışmaz. */
@Injectable()
export class GelenEpostaService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger('Etik Hat posta kutusu');
    private imap: Imap | null = null;
    private zamanlayici: NodeJS.Timeout | null = null;
    private kapaniyor = false;

    constructor(private readonly olaylar: EventEmitter2) { }

    onModuleInit() {
        const { ETHICS_EMAIL_HOST: host, ETHICS_EMAIL_USER: user, ETHICS_EMAIL_PASSWORD: password } = process.env;
        if (!host || !user || !password) return this.logger.log('Tanımlı değil; e-postayla gelen bildirimler okunmayacak.');
        this.baglan();
    }

    onModuleDestroy() {
        this.kapaniyor = true;
        if (this.zamanlayici) clearTimeout(this.zamanlayici);
        this.imap?.end();
    }

    private baglan() {
        const o = process.env;
        const imap = this.imap = new Imap({
            user: o.ETHICS_EMAIL_USER!, password: o.ETHICS_EMAIL_PASSWORD!, host: o.ETHICS_EMAIL_HOST!, port: Number(o.ETHICS_EMAIL_PORT) || 993, tls: true,
            tlsOptions: { rejectUnauthorized: o.ETHICS_IMAP_REJECT_UNAUTHORIZED !== 'false', servername: o.ETHICS_EMAIL_HOST! }, authTimeout: 30000,
        });
        imap.once('ready', () => imap.openBox('INBOX', false, hata => {
            if (hata) return this.logger.error(`Gelen kutusu açılamadı: ${hata.message}`);
            this.logger.log('İzleniyor.');
            this.oku(imap);
            imap.on('mail', () => this.oku(imap));
        }));
        imap.once('error', (hata: Error) => { this.logger.error(`Bağlantı hatası: ${hata.message}`); this.yenidenBaglan(); });
        imap.once('end', () => this.yenidenBaglan());
        imap.connect();
    }

    private yenidenBaglan() {
        if (this.kapaniyor || this.zamanlayici) return;
        this.zamanlayici = setTimeout(() => { this.zamanlayici = null; this.baglan(); }, 30000);
    }

    private oku(imap: Imap) {
        imap.search(['UNSEEN'], (hata, sonuc) => {
            if (hata) return this.logger.error(`Okunmamış e-postalar alınamadı: ${hata.message}`);
            if (!sonuc?.length) return;
            const istek = imap.fetch(sonuc, { bodies: '', markSeen: true });
            istek.on('message', ileti => ileti.on('body', akis => { this.isle(akis).catch(h => this.logger.error(`E-posta okunamadı: ${h?.message}`)); }));
            istek.once('error', (h: Error) => this.logger.error(`E-postalar okunamadı: ${h.message}`));
        });
    }

    private async isle(akis: NodeJS.ReadableStream) {
        const gelen = cozumle(await simpleParser(akis as any), process.env.ETHICS_EMAIL_USER ?? '');
        if (gelen) this.olaylar.emit(ETIK_EPOSTA, gelen);
        else this.logger.log('Otomatik yanıt atlandı.');
    }
}

/** Otomatik yanıtlar ve teslim edilemedi iletileri bildirim sayılmaz; sayılsaydı alındı yazısıyla sonsuz yazışma başlardı. */
export function cozumle(p: ParsedMail, kutu: string): GelenEposta | null {
    const kimden = p.from?.value?.[0]?.address?.toLowerCase() ?? '', otomatik = String(p.headers.get('auto-submitted') ?? 'no').toLowerCase();
    if (!kimden || kimden === kutu.toLowerCase() || otomatik !== 'no' || /^(mailer-daemon|postmaster|no-?reply)@/.test(kimden)) return null;
    return {
        kimlik: p.messageId ?? '', kimden, ad: p.from?.value?.[0]?.name || undefined, konu: p.subject ?? '', metin: (p.text ?? '').trim(),
        ekler: p.attachments.filter(e => !e.related).map(e => ({ ad: e.filename ?? 'ek', tur: e.contentType, icerik: e.content })),
        yanitladigi: [p.inReplyTo, ...[p.references ?? []].flat()].filter((x): x is string => !!x),
    };
}

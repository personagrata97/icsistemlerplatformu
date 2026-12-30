import MsgReader, { FieldsData } from '@kenjiuno/msgreader';
import { BadRequestException } from '@nestjs/common';
import { createHash } from 'crypto';
import { decode } from 'iconv-lite';
import { AddressObject, ParsedMail, simpleParser } from 'mailparser';
import { extname } from 'path';

export const EPOSTA_UZANTILARI = ['.msg', '.eml'];
export interface EpostaKisisi { ad: string | null; adres: string | null }
export interface EpostaEki { ad: string; tur: string; icerik: Buffer }
export interface EpostaDosyasi {
    /** İletinin değişmeyen kimliği; aynı e-postanın iki kez kaydedildiği bununla anlaşılır. */
    kimlik: string; gonderen: EpostaKisisi; alicilar: EpostaKisisi[]; konu: string; metin: string; tarih: Date | null; ekler: EpostaEki[];
    /** İletinin içine eklenmiş başka e-postalar ("ek olarak ilet" ile gelenler) */
    icIletiler: EpostaDosyasi[];
}

const OLE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), kisi = (ad?: string | null, adres?: string | null): EpostaKisisi => {
    const a = adres?.trim().toLowerCase(), gecerli = a && /^[^\s@]+@[^\s@]+$/.test(a) ? a : null, x = ad?.trim().replace(/^'(.*)'$/, '$1');
    return { ad: x && x.toLowerCase() !== gecerli ? x : null, adres: gecerli };
};
const ozet = (x: Buffer | string) => `ozet:${createHash('sha256').update(x).digest('hex')}`;
const tarihi = (x?: string | Date | null) => { const t = x ? new Date(x) : null; return t && !isNaN(t.getTime()) ? t : null; };

/** Outlook'tan sürüklenen .msg ya da başka programlardan alınan .eml dosyasını okur. */
export async function epostaDosyasiniOku(dosya: { originalname: string; buffer: Buffer }): Promise<EpostaDosyasi> {
    const uzanti = extname(dosya.originalname).toLowerCase(), oleMi = dosya.buffer.subarray(0, 4).equals(OLE);
    if (!EPOSTA_UZANTILARI.includes(uzanti) || (uzanti === '.msg') !== oleMi) throw new BadRequestException('Dosya bir e-posta değil. Outlook\'tan sürüklediğiniz ya da farklı kaydettiğiniz e-postayı ekleyin.');
    let e: EpostaDosyasi;
    try {
        e = oleMi ? await msgOku(dosya.buffer) : await emlOku(await simpleParser(dosya.buffer), dosya.buffer);
    } catch (hata) {
        if (hata instanceof BadRequestException) throw hata;
        throw new BadRequestException('E-posta dosyası okunamadı. Dosyayı Outlook\'tan yeniden kaydedip deneyin.');
    }
    if (!e.gonderen.adres && !e.gonderen.ad) throw new BadRequestException('Bu e-posta henüz gönderilmemiş bir taslak. Gelen ya da gönderilmiş bir e-posta ekleyin.');
    return e;
}

const htmlMetni = async (html: string) => (await simpleParser(Buffer.from(`Content-Type: text/html; charset=utf-8\r\n\r\n${html}`))).text ?? '';
/** İletinin düz metni. Yalnız biçimli yazılmış ve eki olan iletide okuyucu metin üretmez, biçimli halinden çıkarılır. */
export const iletiMetni = async (p: ParsedMail) => (p.text?.trim() || (p.html ? await htmlMetni(p.html) : '')).trim();

export async function emlOku(p: ParsedMail, ham: Buffer): Promise<EpostaDosyasi> {
    if (p.attachments.some(a => /pkcs7-mime|x-microsoft-rpmsg/.test(a.contentType) && !/signature/.test(a.contentType) && a.filename !== 'smime.p7s')) sifreli();
    const adresler = (x?: AddressObject | AddressObject[]) => [x ?? []].flat().flatMap(a => a.value).flatMap(a => (a.group?.length ? a.group : [a])).map(a => kisi(a.name, a.address));
    const ileti = p.attachments.filter(a => a.contentType === 'message/rfc822'), ekler = p.attachments.filter(a => a.contentType !== 'message/rfc822' && !a.related);
    return {
        kimlik: p.messageId ?? ozet(ham), gonderen: adresler(p.from)[0] ?? kisi(), alicilar: adresler([p.to ?? [], p.cc ?? []].flat()), konu: p.subject?.trim() ?? '', metin: await iletiMetni(p), tarih: tarihi(p.date),
        ekler: ekler.map((a, i) => ({ ad: a.filename ?? `ek-${i + 1}`, tur: a.contentType, icerik: a.content })),
        icIletiler: await Promise.all(ileti.map(async a => emlOku(await simpleParser(a.content), a.content))),
    };
}

async function msgOku(ham: Buffer): Promise<EpostaDosyasi> {
    const okuyucu = new MsgReader(ham.buffer.slice(ham.byteOffset, ham.byteOffset + ham.byteLength) as ArrayBuffer), d = okuyucu.getFileData();
    if (d.error) throw new Error(d.error);
    if (d.messageClass && !/^(IPM\.Note|REPORT\.)/i.test(d.messageClass)) throw new BadRequestException('Bu Outlook öğesi bir e-posta değil. Takvim ve kişi kayıtları eklenemez.');
    if (/^IPM\.Note\.(SMIME$|rpmsg)/i.test(d.messageClass ?? '') || d.attachments?.some(a => /\.rpmsg$/i.test(a.fileName ?? ''))) sifreli();
    return msgIletisi(okuyucu, d, ham);
}

async function msgIletisi(okuyucu: MsgReader, d: FieldsData, ham: Buffer | string): Promise<EpostaDosyasi> {
    // Kurum içi iletide gönderen, internet adresi yerine posta sunucusundaki iç adıyla yazılı olabilir.
    const adres = [d.senderSmtpAddress, d.sentRepresentingSmtpAddress, d.senderEmail, d.creatorSMTPAddress].find(x => x?.includes('@'));
    const html = d.html ? decode(Buffer.from(d.html), kodSayfasi(d.internetCodepage)) : d.bodyHtml;
    const metin = d.body?.trim() || (html ? await htmlMetni(html) : '');
    const ekler: EpostaEki[] = [], icIletiler: EpostaDosyasi[] = [];
    for (const [i, a] of (d.attachments ?? []).entries()) {
        if (a.innerMsgContentFields) { icIletiler.push(await msgIletisi(okuyucu, a.innerMsgContentFields, `${d.messageId ?? ''}/${i}/${a.innerMsgContentFields.subject ?? ''}`)); continue; }
        // Metnin içindeki imza ve logo görselleri ek sayılmaz.
        if (a.attachmentHidden || (a.pidContentId && html?.includes(`cid:${a.pidContentId}`))) continue;
        const x = okuyucu.getAttachment(a);
        if (x?.content?.length) ekler.push({ ad: a.fileName ?? x.fileName ?? `ek-${i + 1}`, tur: a.attachMimeTag ?? 'application/octet-stream', icerik: Buffer.from(x.content) });
    }
    return {
        kimlik: d.messageId ?? ozet(ham), gonderen: kisi(d.senderName, adres), alicilar: (d.recipients ?? []).filter(r => r.recipType !== 'bcc').map(r => kisi(r.name, [r.smtpAddress, r.email].find(x => x?.includes('@')))),
        konu: d.subject?.trim() ?? '', metin: metin?.trim() ?? '', tarih: tarihi(d.messageDeliveryTime ?? d.clientSubmitTime), ekler, icIletiler,
    };
}

const kodSayfasi = (n?: number) => (!n || n === 65001 ? 'utf8' : n === 28599 ? 'iso-8859-9' : `cp${n}`);
function sifreli(): never { throw new BadRequestException('E-posta şifreli olduğu için içeriği okunamıyor. Bilgileri elle yazın, gerekiyorsa e-postanın PDF çıktısını ekleyin.'); }

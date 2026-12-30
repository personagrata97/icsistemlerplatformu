import { burn, Entry } from '@kenjiuno/msgreader/lib/Burner';
import { TypeEnum } from '@kenjiuno/msgreader/lib/Reader';
import { epostaDosyasiniOku } from './eposta-dosyasi';

type Klasor = { alanlar: Record<string, string | Buffer>; altlar?: Record<string, Klasor>; tarih?: Date };
/** Outlook'un .msg dosyasını, okuyucunun beklediği yapıda kurar. */
function msg(kok: Klasor): Buffer {
    const girdiler: Entry[] = [{ name: 'Root Entry', type: TypeEnum.ROOT, length: 0, children: [] }];
    const doldur = (ust: number, k: Klasor, enUst: boolean) => {
        const belge = (name: string, icerik: Buffer) => { girdiler[ust].children!.push(girdiler.push({ name, type: TypeEnum.DOCUMENT, length: icerik.length, binaryProvider: () => Uint8Array.from(icerik) }) - 1); };
        const satirlar: Buffer[] = [];
        if (k.tarih) {
            const s = Buffer.alloc(16), an = (BigInt(k.tarih.getTime()) + 11644473600000n) * 10000n;
            s.writeUInt32LE(0x0e060040, 0); s.writeUInt32LE(6, 4); s.writeBigUInt64LE(an, 8); satirlar.push(s);
        }
        belge('__properties_version1.0', Buffer.concat([Buffer.alloc(enUst ? 32 : 8), ...satirlar]));
        for (const [ad, d] of Object.entries(k.alanlar)) belge(`__substg1.0_${ad}${typeof d === 'string' ? '001F' : '0102'}`, typeof d === 'string' ? Buffer.from(d, 'utf16le') : d);
        for (const [ad, alt] of Object.entries(k.altlar ?? {})) {
            const no = girdiler.push({ name: ad, type: TypeEnum.DIRECTORY, length: 0, children: [] }) - 1;
            girdiler[ust].children!.push(no);
            doldur(no, alt, false);
        }
    };
    doldur(0, kok, true);
    return Buffer.from(burn(girdiler));
}
const ALAN = { tur: '001A', konu: '0037', gonderen: '0C1A', adres: '5D01', metin: '1000', kimlik: '1035', ekAdi: '3707', ekIcerik: '3701' };
const oku = (originalname: string, buffer: Buffer | string) => epostaDosyasiniOku({ originalname, buffer: Buffer.from(buffer as string) });
const eml = (tur: string, govde: string) => `From: "Ali Can" <ALI@dis.com>\r\nTo: Teftis <teftis@kurum.com>, veli@dis.com\r\nSubject: =?utf-8?B?${Buffer.from('Şikâyet').toString('base64')}?=\r\nMessage-ID: <a@dis>\r\nDate: Mon, 02 Mar 2026 10:00:00 +0300\r\nMIME-Version: 1.0\r\nContent-Type: ${tur}\r\n\r\n${govde}`;

describe('E-posta dosyası', () => {
    it('Outlook dosyasından gönderen, konu, metin, tarih ve ek okunur', async () => {
        const e = await oku('ihbar.msg', msg({
            tarih: new Date('2026-03-02T07:00:00Z'), alanlar: { [ALAN.tur]: 'IPM.Note', [ALAN.konu]: 'Şube ihbarı', [ALAN.gonderen]: 'Ali Can', [ALAN.adres]: 'Ali@Dis.com', [ALAN.metin]: 'Kasada açık var.', [ALAN.kimlik]: '<m1@dis>' },
            altlar: { '__attach_version1.0_#00000000': { alanlar: { [ALAN.ekAdi]: 'tutanak.pdf', [ALAN.ekIcerik]: Buffer.from('%PDF-1') } } },
        }));
        expect(e).toMatchObject({ kimlik: '<m1@dis>', gonderen: { ad: 'Ali Can', adres: 'ali@dis.com' }, konu: 'Şube ihbarı', metin: 'Kasada açık var.', tarih: new Date('2026-03-02T07:00:00Z') });
        expect(e.ekler.map(x => [x.ad, x.icerik.toString()])).toEqual([['tutanak.pdf', '%PDF-1']]);
    });

    it('takvim kaydı, taslak ve şifreli Outlook öğesi nedeniyle birlikte reddedilir', async () => {
        await expect(oku('a.msg', msg({ alanlar: { [ALAN.tur]: 'IPM.Appointment', [ALAN.gonderen]: 'Ali' } }))).rejects.toThrow('Bu Outlook öğesi bir e-posta değil');
        await expect(oku('a.msg', msg({ alanlar: { [ALAN.tur]: 'IPM.Note', [ALAN.metin]: 'yarım' } }))).rejects.toThrow('taslak');
        await expect(oku('a.msg', msg({ alanlar: { [ALAN.tur]: 'IPM.Note.SMIME', [ALAN.gonderen]: 'Ali' } }))).rejects.toThrow('şifreli');
    });

    it('eml: Türkçe konu, alıcılar, ek ve içindeki e-posta okunur, metindeki görsel ek sayılmaz', async () => {
        const e = await oku('ihbar.eml', eml('multipart/mixed; boundary=s', [
            '--s', 'Content-Type: multipart/related; boundary=r', '', '--r', 'Content-Type: text/html; charset=utf-8', '', '<p>Merhaba</p><img src="cid:logo">', '--r', 'Content-Type: image/png', 'Content-ID: <logo>', 'Content-Disposition: inline; filename=logo.png', '', 'x', '--r--',
            '--s', 'Content-Type: application/pdf; name=a.pdf', 'Content-Disposition: attachment; filename=a.pdf', '', 'pdf', '--s', 'Content-Type: message/rfc822', '', 'From: ic@dis.com\r\nSubject: Asil\r\n\r\nAsil metin', '--s--', ''].join('\r\n')));
        expect(e).toMatchObject({ kimlik: '<a@dis>', gonderen: { ad: 'Ali Can', adres: 'ali@dis.com' }, konu: 'Şikâyet', metin: expect.stringContaining('Merhaba') });
        expect(e.alicilar.map(a => a.adres)).toEqual(['teftis@kurum.com', 'veli@dis.com']);
        expect(e.ekler.map(x => x.ad)).toEqual(['a.pdf']);
        expect(e.icIletiler).toMatchObject([{ gonderen: { adres: 'ic@dis.com' }, konu: 'Asil', metin: 'Asil metin' }]);
    });

    it('uzantısı değiştirilmiş, bozuk ve kimliksiz dosyalar', async () => {
        await expect(oku('a.msg', eml('text/plain', 'x'))).rejects.toThrow('Dosya bir e-posta değil');
        await expect(oku('a.pdf', '%PDF')).rejects.toThrow('Dosya bir e-posta değil');
        await expect(oku('a.msg', Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.alloc(600)]))).rejects.toThrow('okunamadı');
        const ham = eml('text/plain', 'x').replace('Message-ID: <a@dis>\r\n', '');
        const [bir, iki] = [await oku('a.eml', ham), await oku('b.eml', ham)];
        expect(bir.kimlik).toMatch(/^ozet:/);
        expect(iki.kimlik).toBe(bir.kimlik);
    });
});

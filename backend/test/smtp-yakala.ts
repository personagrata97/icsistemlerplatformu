import * as net from 'net';
import { ParsedMail, simpleParser } from 'mailparser';

/** Gelen e-postaları saklayan küçük SMTP sunucusu; gönderim testleri gerçek bağlantıyla çalışır. */
export async function smtpYakala() {
    const gelen: { alicilar: string[]; posta: ParsedMail; ham: string }[] = [];
    let ret: string | null = null;
    const sunucu = net.createServer(s => {
        let tampon = '', veri = false, alicilar: string[] = [];
        const de = (m: string) => s.write(`${m}\r\n`);
        de('220 test');
        s.on('error', () => undefined);
        s.on('data', async parca => {
            tampon += parca.toString('utf8');
            for (;;) {
                const son = tampon.indexOf(veri ? '\r\n.\r\n' : '\r\n');
                if (son < 0) return;
                const satir = tampon.slice(0, son);
                tampon = tampon.slice(son + (veri ? 5 : 2));
                if (veri) { veri = false; const ham = satir.replace(/^\.\./gm, '.'); gelen.push({ alicilar, ham, posta: await simpleParser(ham) }); alicilar = []; de('250 ok'); continue; }
                const komut = satir.slice(0, 4).toUpperCase();
                if (komut === 'RCPT') { if (ret) { de(ret); continue; } alicilar.push(/<(.+)>/.exec(satir)![1]); }
                if (komut === 'DATA') { veri = true; de('354 yaz'); } else if (komut === 'QUIT') { de('221 bitti'); s.end(); } else de('250 ok');
            }
        });
    });
    await new Promise<void>(tamam => sunucu.listen(0, '127.0.0.1', tamam));
    return { gelen, port: (sunucu.address() as net.AddressInfo).port, reddet: (m: string | null) => { ret = m; }, kapat: () => new Promise(tamam => sunucu.close(tamam)) };
}

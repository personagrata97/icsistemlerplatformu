// backend/.env içindeki eksik ya da örnek değerde kalmış gizli anahtarları rastgele değerle doldurur.
// Var olan geçerli anahtarlara dokunmaz. Veritabanında kayıt varken şifreleme ve imza anahtarını değiştirmez;
// değişirse eski gizli alanlar okunamaz, eski işlem kayıtları doğrulanamaz.
const { existsSync, readFileSync, writeFileSync } = require('fs');
const { randomBytes } = require('crypto');
const { join } = require('path');

const kok = join(__dirname, '..');
const yol = join(kok, '.env');
const yeniKurulum = !existsSync(yol);
let icerik = readFileSync(yeniKurulum ? join(kok, '.env.example') : yol, 'utf8');
const satir = ad => new RegExp(`^${ad}=(.*)$`, 'm');
const oku = ad => (satir(ad).exec(icerik)?.[1] ?? '').trim().replace(/^"(.*)"$/, '$1');
const yaz = (ad, deger) => { icerik = satir(ad).test(icerik) ? icerik.replace(satir(ad), `${ad}="${deger}"`) : `${icerik.trimEnd()}\n${ad}="${deger}"\n`; };
const ornek = deger => /DEG[Iİ]S|URETIM/i.test(deger);

const veriVar = !yeniKurulum && (!oku('DATABASE_URL').startsWith('file:') || existsSync(join(kok, 'prisma', oku('DATABASE_URL').slice(5))));
const yerel = process.argv.includes('--yerel');
let degisti = false;
const uretilen = [];
for (const ad of ['ENCRYPTION_KEY', 'LOG_SIGNING_KEY']) {
    const deger = oku(ad);
    if (deger && !(ornek(deger) && !veriVar)) {
        if (ornek(deger) && yerel) { yaz('NODE_ENV', 'development'); degisti = true; }
        if (ornek(deger)) console.log(`${ad} örnek değerde bırakıldı; veritabanındaki kayıtlar bu anahtarla yazılmış. Canlı ortamda bu değerle uygulama başlamaz.`);
        continue;
    }
    yaz(ad, randomBytes(32).toString('hex'));
    uretilen.push(ad);
}
// Bilgisayarda deneme kurulumu (baslat_local.bat)
if (yeniKurulum && yerel) yaz('NODE_ENV', 'development');
if (yerel && (yeniKurulum || !oku('COOKIE_SECURE'))) { yaz('COOKIE_SECURE', 'false'); degisti = true; }
if (uretilen.length || degisti) writeFileSync(yol, icerik, { mode: 0o600 });
if (uretilen.length) {
    console.log(`backend/.env içinde üretilen anahtarlar: ${uretilen.join(', ')}. Bu dosyayı kimseyle paylaşmayın, anahtarların yedeğini veritabanı yedeğinden ayrı saklayın.`);
}

import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { BadRequestException } from '@nestjs/common';
import { validateUploadedFileSecurity } from './file-security.validator';

/** Tarayıcının gönderdiği dosya adı; Türkçe karakterleri düzeltilir, klasör yolu ve denetim karakterleri atılır. */
export function yuklenenDosyaAdi(file: { originalname?: string }): string {
    const ham = file.originalname ?? '';
    const cozulen = Buffer.from(ham, 'latin1').toString('utf8');
    const ad = /[^\u0000-\u00ff]/.test(ham) || cozulen.includes('\uFFFD') ? ham : cozulen;
    // eslint-disable-next-line no-control-regex
    return path.basename(ad.replace(/\\/g, '/')).replace(/[\u0000-\u001f/:*?"<>|]/g, '-').trim().slice(-180) || 'dosya';
}

/** Eski kayıtlarda Türkçe harfleri bozulmuş adı düzeltir; sağlam ada dokunmaz. */
export function bozukAdiDuzelt(ad: string): string {
    if (!/[ÃÄÅ]/.test(ad) || /[^\u0000-\u00ff]/.test(ad)) return ad;
    const cozulen = Buffer.from(ad, 'latin1').toString('utf8');
    return cozulen.includes('\uFFFD') ? ad : cozulen;
}

/** Eski yüklemelerde kayıttaki ad diskteki addan farklı kalmış olabilir; ikisi de aynı "zaman-sayı-" önekiyle başlar. */
export function onekiyleBul(klasor: string, dosya: string): string | null {
    const onek = /^\d+-\d+-/.exec(path.basename(dosya))?.[0];
    const dizin = path.resolve(process.cwd(), 'uploads', klasor);
    return onek && fs.existsSync(dizin) ? fs.readdirSync(dizin).find(d => d.startsWith(onek)) ?? null : null;
}

/** Dosyayı denetleyip uploads/<klasor> altına tahmin edilemeyen bir adla yazar. */
export function dosyayiSakla(file: Express.Multer.File | undefined, klasor: string, uzantilar: string[]): { dosya: string; ad: string } {
    if (!file) throw new BadRequestException('Dosya yüklenmedi.');
    validateUploadedFileSecurity(file, uzantilar);
    const ad = yuklenenDosyaAdi(file);
    const dizin = path.resolve(process.cwd(), 'uploads', klasor);
    fs.mkdirSync(dizin, { recursive: true });
    const dosya = `${randomUUID()}${path.extname(ad).toLowerCase()}`;
    fs.writeFileSync(path.join(dizin, dosya), file.buffer);
    return { dosya, ad };
}

/** Sunucunun ürettiği belgeyi uploads/<klasor> altına tahmin edilemeyen bir adla yazar. */
export async function belgeyiSakla(icerik: Buffer, klasor: string, uzanti: '.pdf' | '.docx'): Promise<string> {
    const dizin = path.resolve(process.cwd(), 'uploads', klasor);
    await fs.promises.mkdir(dizin, { recursive: true });
    const dosya = `${randomUUID()}${uzanti}`;
    await fs.promises.writeFile(path.join(dizin, dosya), icerik);
    return dosya;
}

/** Saklanan dosyanın tam yolu; dosya yoksa null */
export function saklananDosya(klasor: string, dosya: string | null | undefined): string | null {
    if (!dosya) return null;
    const yol = path.resolve(process.cwd(), 'uploads', klasor, path.basename(dosya));
    return fs.existsSync(yol) ? yol : null;
}

/** Saklanan dosyayı uploads/<hedef> altına yeni bir adla kopyalar; dosya yoksa null */
export async function saklananDosyayiKopyala(klasor: string, dosya: string, hedef: string): Promise<string | null> {
    const yol = saklananDosya(klasor, dosya);
    if (!yol) return null;
    const dizin = path.resolve(process.cwd(), 'uploads', hedef);
    await fs.promises.mkdir(dizin, { recursive: true });
    const yeni = `${randomUUID()}${path.extname(yol)}`;
    await fs.promises.copyFile(yol, path.join(dizin, yeni));
    return yeni;
}

export function saklananDosyayiSil(klasor: string, dosya: string | null | undefined): void {
    const yol = saklananDosya(klasor, dosya);
    if (yol) fs.unlinkSync(yol);
}

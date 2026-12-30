import { BadRequestException } from '@nestjs/common';
import * as path from 'path';

const BLOCKED_EXECUTABLE_EXTENSIONS = new Set([
    '.exe', '.bat', '.cmd', '.sh', '.ps1', '.js', '.mjs', '.cjs',
    '.msi', '.vbs', '.vbe', '.svg', '.html', '.htm', '.dll', '.com', '.scr',
]);

export function validateUploadedFileSecurity(
    file: { originalname?: string; buffer?: Buffer; mimetype?: string } | undefined | null,
    allowedExtensions: string[]
): void {
    if (!file || !file.originalname) {
        throw new BadRequestException('Yüklenen dosya bilgisi eksik veya okunamadı.');
    }

    const originalName = path.basename(file.originalname.trim());
    const lowerName = originalName.toLocaleLowerCase('en-US');
    const ext = path.extname(lowerName);

    // Çift uzantı (foo.pdf.exe) veya yasaklı çalıştırılabilir uzantı kontrolü
    const segments = lowerName.split('.');
    if (segments.length > 2) {
        for (let i = 1; i < segments.length; i++) {
            const partExt = `.${segments[i]}`;
            if (BLOCKED_EXECUTABLE_EXTENSIONS.has(partExt)) {
                throw new BadRequestException(`${partExt} uzantılı dosyalar yüklenemez.`);
            }
        }
    }

    if (!ext || BLOCKED_EXECUTABLE_EXTENSIONS.has(ext) || !allowedExtensions.includes(ext)) {
        throw new BadRequestException(
            `Desteklenmeyen veya güvenli olmayan dosya uzantısı (${ext || 'yok'}). İzin verilenler: ${allowedExtensions.join(', ')}`
        );
    }

    const buf = file.buffer;
    if (!buf || buf.length === 0) {
        return;
    }

    const header = buf.subarray(0, 8);
    // PE (MZ) veya ELF çalıştırılabilir başlık kontrolü — tüm dosya türlerinde yasak
    if (
        (header.length >= 2 && header[0] === 0x4d && header[1] === 0x5a) ||
        (header.length >= 4 && header[0] === 0x7f && header[1] === 0x45 && header[2] === 0x4c && header[3] === 0x46)
    ) {
        throw new BadRequestException('Program dosyaları yüklenemez.');
    }

    if (ext === '.pdf') {
        if (!buf.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
            throw new BadRequestException('Dosya geçerli bir PDF değil.');
        }
    } else if (ext === '.png') {
        const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
        if (!buf.subarray(0, 4).equals(pngSig)) {
            throw new BadRequestException('Dosya geçerli bir PNG görseli değil.');
        }
    } else if (ext === '.jpg' || ext === '.jpeg') {
        if (!(buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) {
            throw new BadRequestException('Dosya geçerli bir JPEG görseli değil.');
        }
    } else if (ext === '.xlsx' || ext === '.docx' || ext === '.zip') {
        const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05);
        if (!isZip) {
            throw new BadRequestException(`Dosyanın içeriği ${ext} uzantısıyla uyuşmuyor.`);
        }
    } else if (ext === '.xls' || ext === '.doc') {
        const isOle = buf.length >= 4 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
        const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
        if (!isOle && !isZip) {
            throw new BadRequestException(`Dosyanın içeriği ${ext} uzantısıyla uyuşmuyor.`);
        }
    } else if (ext === '.msg') {
        if (!buf.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]))) throw new BadRequestException('Dosya bir Outlook e-postası değil.');
    } else if (ext === '.eml' || ext === '.csv' || ext === '.txt' || ext === '.json' || ext === '.md') {
        const sample = buf.subarray(0, Math.min(512, buf.length));
        if (sample.includes(0x00)) {
            throw new BadRequestException(`Dosyanın içeriği ${ext} uzantısıyla uyuşmuyor.`);
        }
    }
}

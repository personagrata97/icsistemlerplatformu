import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import type { PrismaClient } from '@prisma/client';
import { EPOSTA_UZANTILARI } from '../common/eposta-dosyasi';
import { validateUploadedFileSecurity } from '../common/file-security.validator';
import { yuklenenDosyaAdi } from '../common/yuklenen-dosya';

/** Belge, fotoğraf, ses kaydı ve e-posta; bildirim sahibinin elinde bulunabilecek her tür. */
export const ETIK_UZANTILARI = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.jpg', '.jpeg', '.png', '.heic', '.mp3', '.m4a', '.wav', '.mp4', ...EPOSTA_UZANTILARI];
/** Kurum içinden ve e-postayla gelen ek */
export const EN_BUYUK_EK = 25 * 1024 * 1024;
export const EN_COK_EK = 10;

export interface EtikEki { originalname: string; mimetype: string; buffer: Buffer }

/** Eki denetleyip gizli klasöre tahmin edilemeyen bir adla yazar ve bildirime bağlar. */
export async function ekiSakla(db: Pick<PrismaClient, 'ethicsEvidence'>, reportId: string, ek: EtikEki, { yukleyenId, icDosya = false }: { yukleyenId?: string; icDosya?: boolean } = {}) {
    const fileName = yuklenenDosyaAdi(ek);
    validateUploadedFileSecurity({ originalname: fileName, buffer: ek.buffer, mimetype: ek.mimetype }, ETIK_UZANTILARI);
    const klasor = path.resolve('private_uploads', 'ethics'), yol = path.join(klasor, `${randomUUID()}${path.extname(fileName).toLowerCase()}`);
    await fs.promises.mkdir(klasor, { recursive: true });
    await fs.promises.writeFile(yol, ek.buffer);
    try {
        return await db.ethicsEvidence.create({ data: { reportId, fileName, fileUrl: yol, fileType: ek.mimetype, fileSize: ek.buffer.length, uploadedBy: yukleyenId, isInternal: icDosya } });
    } catch (hata) {
        await fs.promises.unlink(yol).catch(() => undefined);
        throw hata;
    }
}
export const dosyaAdi = (yol: string) => yol.split(/[\\/]/).pop() || '';

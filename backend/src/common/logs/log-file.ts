import { Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

const logger = new Logger('IslemKaydiDosyasi');
let sira: Promise<void> = Promise.resolve();

/**
 * İşlem kayıtlarının veritabanı dışındaki kopyası; kurumun güvenlik izleme sistemi bu klasörü okur.
 * Her gün ayrı dosyaya, her satıra bir kayıt yazılır. Yazılamaması işlemi durdurmaz.
 */
export function dosyayaYaz(kayit: Record<string, unknown>): Promise<void> {
    const klasor = process.env.LOG_FILE_DIR;
    if (!klasor) {
        if (kayit.veritabaninaYazilamadi) logger.error(`Veritabanına yazılamayan işlem kaydı: ${JSON.stringify(kayit)}`);
        return Promise.resolve();
    }
    const satir = `${JSON.stringify(kayit)}\n`, gun = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
    sira = sira.then(async () => {
        await fs.promises.mkdir(klasor, { recursive: true });
        await fs.promises.appendFile(path.join(klasor, `islem-kayitlari-${gun}.jsonl`), satir, { mode: 0o640 });
    }).catch(e => logger.error(`İşlem kaydının kopyası dosyaya yazılamadı: ${(e as Error).message}`));
    return sira;
}

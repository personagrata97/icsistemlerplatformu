import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { PrismaService } from '../src/common/prisma.service';

/** Şemadan kurulmuş boş, geçici bir veritabanı; sorguların gerçekten çalıştığı testler için. */
export async function geciciVeritabani(ad: string): Promise<{ db: PrismaService; kapat: () => Promise<void> }> {
    const dosya = path.join(os.tmpdir(), `pharos-${ad}-${process.pid}.db`), kok = path.join(__dirname, '..');
    fs.rmSync(dosya, { force: true });
    const sql = execFileSync(process.execPath, [path.join(kok, 'node_modules/prisma/build/index.js'), 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], { cwd: kok, encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] });
    const eski = process.env.DATABASE_URL;
    process.env.DATABASE_URL = `file:${dosya}`;
    const db = new PrismaService();
    for (const seviye of ['log', 'error', 'warn']) jest.spyOn((db as any).logger, seviye as 'log').mockImplementation();
    await db.onModuleInit();
    process.env.DATABASE_URL = eski;
    await db.$executeRawUnsafe('PRAGMA synchronous = OFF');
    for (const komut of sql.split(/;\s*$/m).map(k => k.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean)) await db.$executeRawUnsafe(komut);
    return { db, kapat: async () => { await db.$disconnect(); fs.rmSync(dosya, { force: true }); } };
}

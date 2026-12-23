// Yerel veritabanını (dev.db) son sürüme getirir; içindeki kayıtlar korunur.
// Daha önce "prisma db push" ile kurulmuş veritabanında geçiş geçmişi yoktur. Bu durumda yapısı zaten uygulanmış
// geçişler işaretlenir, kalanlar çalıştırılır.
const { execSync } = require('child_process');
const { PrismaClient } = require('@prisma/client');

/** Bu geçişlerin uygulanıp uygulanmadığı, getirdikleri sütundan anlaşılır. Öncekiler db push ile kurulan yapıda zaten vardır. */
const IZLER = {
    '20261223110000_ornekleme_kural_alanlari': null,
    '20261223120000_rol_silme_gerekcesi': ['role', 'deleteReason'],
    '20261223130000_islem_kayitlari': ['audit_log', 'sequence'],
};
const calistir = komut => execSync(komut, { stdio: 'inherit', cwd: `${__dirname}/..` });

(async () => {
    const db = new PrismaClient();
    const sutunlar = async tablo => (await db.$queryRawUnsafe(`PRAGMA table_info("${tablo}")`)).map(s => s.name);
    const kurulu = (await sutunlar('audit_log')).length > 0;
    const gecmisVar = (await sutunlar('_prisma_migrations')).length > 0;
    if (kurulu && !gecmisVar) {
        const { readdirSync, readFileSync } = require('fs');
        const kok = `${__dirname}/../prisma/migrations`;
        for (const ad of readdirSync(kok).filter(a => /^\d{14}_/.test(a)).sort()) {
            if (ad > '20261223100000_sema_esitleme') {
                const iz = IZLER[ad] || (readFileSync(`${kok}/${ad}/migration.sql`, 'utf8').match(/ALTER TABLE "(\w+)" ADD COLUMN\s+"(\w+)"/) || []).slice(1);
                if (!iz.length || !(await sutunlar(iz[0])).includes(iz[1])) break;
            }
            calistir(`npx prisma migrate resolve --applied ${ad}`);
        }
    }
    await db.$disconnect();
    calistir('npx prisma migrate deploy');
})().catch(e => { console.error('Veritabanı güncellenemedi:', e.message); process.exit(1); });

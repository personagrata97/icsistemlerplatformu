// Tek seferlik: auditCode boş olan denetimlere DEN-YYYY-NNN kodu atar.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
(async () => {
  const missing = await prisma.audit.findMany({ where: { OR: [{ auditCode: null }, { auditCode: '' }] }, orderBy: { created_at: 'asc' } });
  for (const a of missing) {
    const year = new Date(a.created_at).getFullYear();
    const prefix = `DEN-${year}-`;
    const existing = await prisma.audit.findMany({ where: { auditCode: { startsWith: prefix } }, select: { auditCode: true } });
    const max = existing.reduce((m, x) => { const n = parseInt(String(x.auditCode).slice(prefix.length), 10); return Number.isFinite(n) && n > m ? n : m; }, 0);
    const code = `${prefix}${String(max + 1).padStart(3, '0')}`;
    await prisma.audit.update({ where: { id: a.id }, data: { auditCode: code } });
    console.log('ATANDI', a.id, '->', code, '|', a.title);
  }
  console.log('TOPLAM', missing.length);
  await prisma.$disconnect();
})().catch(e => { console.error(e); process.exit(1); });

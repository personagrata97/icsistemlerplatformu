import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { ROL } from '../src/auth/permission-catalog';
import { yetkileriEsitle } from '../src/auth/permission-sync';
import { birimAdiniDegistir } from '../src/organization/birim-adlari';

/**
 * İlk sürümün örnek verisi bazı deneme kullanıcılarına adıyla uyuşmayan rol vermişti: "mudur" sistem yöneticisiydi ve
 * modülleri göremiyordu. Yalnızca bu eski atamaları düzeltir; ekrandan verilmiş başka rollere dokunmaz.
 */
const DUZELTILECEK = [
    { username: 'mudur', eski: ROL.SISTEM_YONETICISI, yeni: ROL.TEFTIS_MUDURU },
    { username: 'gozetmen', eski: ROL.TEFTIS_MUDURU, yeni: ROL.GOZETIM },
];

/** Örnek verinin şemada karşılığı olmayan eski birim adları */
const ESKI_BIRIM_ADLARI = { 'Bilgi Teknolojileri': 'Bilgi Teknolojileri Müdürlüğü', 'Risk Yönetimi': 'Risk Yönetimi Müdürlüğü', Uyum: 'Uyum Birimi', Operasyon: 'Operasyon Servisi' };

export async function demoRolleri(prisma: PrismaClient) {
    await yetkileriEsitle(prisma);
    for (const { username, eski, yeni } of DUZELTILECEK) {
        const kisi = await prisma.user.findUnique({ where: { username }, select: { id: true, roles: { select: { role: { select: { code: true } } } } } });
        if (kisi?.roles.length !== 1 || kisi.roles[0].role.code !== eski) continue;
        const rol = await prisma.role.findUniqueOrThrow({ where: { code: yeni }, select: { id: true, name: true } });
        await prisma.$transaction([
            prisma.userRole.deleteMany({ where: { userId: kisi.id } }),
            prisma.userRole.create({ data: { userId: kisi.id, roleId: rol.id } }),
        ]);
        console.log(`Deneme kullanıcısı "${username}" artık ${rol.name}.`);
    }
    // Şüpheli işlemde öneren ile karar veren ayrı kişidir; akış iki kullanıcıyla denenir.
    if (!(await prisma.user.findUnique({ where: { username: 'uyum_uzmani' } }))) {
        const rol = await prisma.role.findUniqueOrThrow({ where: { code: ROL.UYUM_UZMANI }, select: { id: true } });
        await prisma.user.create({
            data: {
                username: 'uyum_uzmani', email: 'uyum.uzmani@emlakkatilimtfs.com.tr', passwordHash: await bcrypt.hash('Test1234!', 10), displayName: 'Derya Polat', department: 'Uyum Birimi',
                title: 'Uyum Uzmanı', isActive: true, isAdUser: false, roles: { create: { roleId: rol.id } },
            },
        });
        console.log('Deneme kullanıcısı "uyum_uzmani" eklendi.');
    }
    for (const [eski, yeni] of Object.entries(ESKI_BIRIM_ADLARI)) {
        const adlar = (await prisma.orgUnit.findMany({ where: { name: { in: [eski, yeni] } }, select: { name: true } })).map(b => b.name);
        if (adlar.length === 1 && adlar[0] === yeni) await prisma.$transaction(tx => birimAdiniDegistir(tx, eski, yeni));
    }
    // Örnek denetimin eski adı raporun başlığında anlaşılmıyordu.
    await prisma.audit.updateMany({ where: { auditCode: 'DEN-2024-001', title: 'Bilgi Teknolojileri Genel Kontrolleri' }, data: { title: 'Bilgi Sistemleri Denetimi' } });
}

if (require.main === module) {
    if (process.env.NODE_ENV === 'production') throw new Error('Deneme kullanıcıları canlı ortamda düzenlenemez.');
    const prisma = new PrismaClient();
    demoRolleri(prisma).catch(e => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
}

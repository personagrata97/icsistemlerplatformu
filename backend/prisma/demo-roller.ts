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

const TEK_ROLE_INECEK = [{ username: 'compliance_user', kalan: ROL.IC_KONTROL_YONETICISI, kalkan: ROL.UYUM_GOREVLISI }];

/** Her hazır rol tek başına denenebilsin diye eksik kalan rollerin kullanıcıları */
const DENEME_KULLANICILARI = [
    { username: 'ic_kontrol_uzmani', displayName: 'Emre Tunç', department: 'İç Kontrol ve Uyum Müdürlüğü', title: 'İç Kontrol Uzmanı', rol: ROL.IC_KONTROL_UZMANI },
    { username: 'risk_uzmani', displayName: 'Ece Güneş', department: 'Risk Yönetimi Müdürlüğü', title: 'Risk Uzmanı', rol: ROL.RISK_UZMANI },
    { username: 'risk_izleyici', displayName: 'Okan Şen', department: 'Hazine ve Mali İşler', title: 'Uzman', rol: ROL.RISK_IZLEYICI },
    { username: 'uyum_gorevlisi', displayName: 'Nihan Koçak', department: 'Uyum Birimi', title: 'Uyum Görevlisi', rol: ROL.UYUM_GOREVLISI },
    { username: 'uyum_uzmani', displayName: 'Derya Polat', department: 'Uyum Birimi', title: 'Uyum Uzmanı', rol: ROL.UYUM_UZMANI },
    { username: 'etik_kurulu', displayName: 'Levent Arı', department: 'İnsan Kaynakları', title: 'Etik Kurulu Üyesi', rol: ROL.ETIK_KURULU },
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
    // Karma roller, tek rolün göremediğini gizler. Eski örnek verideki iki rollü kullanıcı tek role iner.
    for (const { username, kalan, kalkan } of TEK_ROLE_INECEK) {
        const kisi = await prisma.user.findUnique({ where: { username }, select: { id: true, roles: { select: { role: { select: { id: true, code: true } } } } } });
        const kodlar = kisi?.roles.map(r => r.role.code).sort();
        if (!kisi || kodlar?.join() !== [kalan, kalkan].sort().join()) continue;
        await prisma.userRole.deleteMany({ where: { userId: kisi.id, role: { code: kalkan } } });
        console.log(`Deneme kullanıcısı "${username}" artık tek rollü.`);
    }
    const sifre = await bcrypt.hash('Test1234!', 10);
    for (const { username, displayName, department, title, rol } of DENEME_KULLANICILARI) {
        if (await prisma.user.findUnique({ where: { username }, select: { id: true } })) continue;
        const { id: roleId } = await prisma.role.findUniqueOrThrow({ where: { code: rol }, select: { id: true } });
        await prisma.user.create({
            data: { username, displayName, department, title, email: `${username.replace('_', '.')}@emlakkatilimtfs.com.tr`, passwordHash: sifre, isActive: true, isAdUser: false, roles: { create: { roleId } } },
        });
        console.log(`Deneme kullanıcısı "${username}" eklendi.`);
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

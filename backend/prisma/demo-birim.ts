import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

/**
 * Deneme ortamı için birim kullanıcısı, rol düzeltmeleri ve birime iletilmiş örnek kayıtlar.
 * Var olan veriyi silmez; tekrar çalıştırılabilir: npm run demo:birim
 */
const BIRIM = 'Operasyon';
const gun = (n: number) => new Date(Date.now() + n * 86400000);

export async function demoBirimVerisi(prisma: PrismaClient) {
    const rol = async (code: string, name: string, yetkiler: string[], scope: string) => {
        const r = await prisma.role.upsert({ where: { code }, update: {}, create: { code, name, isSystem: true } });
        const izinler = await prisma.permission.findMany({ where: { module: 'AUDIT', action: { in: yetkiler } } });
        for (const p of izinler) {
            const var_ = await prisma.rolePermission.findFirst({ where: { roleId: r.id, permissionId: p.id } });
            if (!var_) await prisma.rolePermission.create({ data: { roleId: r.id, permissionId: p.id, scope } });
        }
        return r;
    };
    const birimRolu = await rol('AUDIT_UNIT', 'Birim Kullanıcısı', ['VIEW'], 'DEPARTMENT');
    const gozetimRolu = await rol('AUDIT_SUPERVISOR', 'Gözetim Sorumlusu', ['VIEW', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT'], 'ALL');
    const mudurRolu = await prisma.role.findUnique({ where: { code: 'AUDIT_ADMIN' } });

    const sifre = await bcrypt.hash('Test1234!', 10);
    const birim = await prisma.user.upsert({
        where: { username: 'birim' },
        update: { department: BIRIM, isActive: true },
        create: { username: 'birim', email: 'birim@emlakkatilimtfs.com.tr', passwordHash: sifre, displayName: 'Operasyon Birim Yetkilisi', department: BIRIM, isAdUser: false, title: 'Birim Yöneticisi' },
    });
    const rolVer = async (username: string, roleId: string | undefined) => {
        const u = await prisma.user.findUnique({ where: { username } });
        if (!u || !roleId) return;
        await prisma.userRole.deleteMany({ where: { userId: u.id } });
        await prisma.userRole.create({ data: { userId: u.id, roleId } });
    };
    await rolVer('birim', birimRolu.id);
    await rolVer('gozetmen', gozetimRolu.id);
    await rolVer('mudur', mudurRolu?.id);

    const denetim = await prisma.audit.findFirst({ where: { department: BIRIM, isDeleted: false } });
    if (denetim) {
        const ornekler = [
            {
                code: 'OPR-DENEME-001', title: 'Sözleşme dosyalarında kimlik belgesi eksikliği', risk: 'Yüksek', status: 'Tebliğ Edildi', notificationDate: gun(-3), dueDate: null,
                description: 'İncelenen 60 sözleşme dosyasının 7 adedinde müşteri kimlik belgesi örneği bulunmamaktadır.', criteria: 'Sözleşme Kuruluş Prosedürü, belge listesi',
                recommendation: 'Eksik belgeler tamamlanmalı, sözleşme onayından önce belge kontrolü zorunlu hale getirilmelidir.',
            },
            {
                code: 'OPR-DENEME-002', title: 'Kasa sayım tutanaklarında ikinci imza bulunmaması', risk: 'Orta', status: 'Takip Ediliyor', notificationDate: gun(-60), dueDate: gun(-2),
                description: 'Haftalık kasa sayım tutanaklarının bir kısmı tek imza ile düzenlenmiştir.', recommendation: 'Sayımlar iki yetkili tarafından yapılmalı ve imzalanmalıdır.',
                departmentResponse: 'Tespite katılıyoruz, sayım formu güncellenecektir.', isAgreed: true, responseDate: gun(-55), actionPlan: '1. Sayım formuna ikinci imza alanı eklenmesi',
            },
        ];
        for (const o of ornekler) {
            const b = await prisma.finding.upsert({ where: { code: o.code }, update: {}, create: { ...o, auditId: denetim.id, department: BIRIM } });
            if (o.actionPlan && !(await prisma.auditFollowUp.findFirst({ where: { findingId: b.id } }))) {
                await prisma.auditFollowUp.create({ data: { findingId: b.id, action: 'Sayım formuna ikinci imza alanı eklenmesi', deadline: (o.dueDate as Date).toISOString(), priority: o.risk, assignee: BIRIM } });
            }
        }
    }

    const kontrol = await prisma.controlItem.upsert({
        where: { code: 'KNT-DENEME-001' }, update: {},
        create: { code: 'KNT-DENEME-001', title: 'Tahsisat öncesi belge kontrolü', department: BIRIM, processName: 'Tahsisat' },
    });
    if (!(await prisma.controlDeficiency.findFirst({ where: { code: 'EKS-DENEME-001' } }))) {
        await prisma.controlDeficiency.create({
            data: {
                code: 'EKS-DENEME-001', controlId: kontrol.id, severity: 'Yüksek', title: 'Tahsisat öncesi kontrol listesi doldurulmuyor', responsibleUnit: BIRIM,
                description: 'Test edilen 25 tahsisatın 4 adedinde kontrol listesi bulunmamaktadır.', status: 'Mutabakata Gönderildi', sentToUnitAt: gun(-1), replyDeadline: gun(6), unitResponse: 'BEKLEMEDE',
            },
        });
    }

    const [kpi, senaryo] = await Promise.all([prisma.riskKpi.findUnique({ where: { kpi_kodu: 'TESLIMAT_BASKI' } }), prisma.senaryo.findFirst()]);
    if (kpi && senaryo && !(await prisma.uyari.findFirst({ where: { birimId: BIRIM } }))) {
        await prisma.uyari.create({
            data: {
                kpi_kodu: kpi.kpi_kodu, senaryo_kodu: senaryo.senaryo_kodu, esik_deger: 1, gerceklesen_deger: 1.2, risk_seviyesi: 'YELLOW', durum: 'ASSIGNED',
                birimId: BIRIM, atananId: birim.id, mesaj: 'Önümüzdeki 30 gündeki teslimat tutarı belirlenen sınırın üzerinde.',
            },
        });
    }
    console.log('Birim deneme verisi hazır: kullanıcı "birim".');
}

if (require.main === module) {
    if (process.env.NODE_ENV === 'production') throw new Error('Deneme verisi canlı ortamda yüklenemez.');
    const prisma = new PrismaClient();
    demoBirimVerisi(prisma).catch(e => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
}

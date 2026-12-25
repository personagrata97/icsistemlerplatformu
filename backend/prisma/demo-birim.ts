import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { ROL } from '../src/auth/permission-catalog';
import { yetkileriEsitle } from '../src/auth/permission-sync';

/**
 * Deneme ortamı için birim kullanıcısı ve birime iletilmiş örnek kayıtlar.
 * Var olan veriyi silmez; tekrar çalıştırılabilir: npm run demo:birim
 */
const BIRIM = 'Operasyon Servisi';
const gun = (n: number) => new Date(Date.now() + n * 86400000);

export async function demoBirimVerisi(prisma: PrismaClient) {
    await yetkileriEsitle(prisma);

    const sifre = await bcrypt.hash('Test1234!', 10);
    const birim = await prisma.user.upsert({
        where: { username: 'birim' },
        update: { department: BIRIM, isActive: true },
        create: { username: 'birim', email: 'birim@emlakkatilimtfs.com.tr', passwordHash: sifre, displayName: 'Burak Şahin', department: BIRIM, isAdUser: false, title: 'Birim Yöneticisi' },
    });
    const rol = await prisma.role.findUniqueOrThrow({ where: { code: ROL.BIRIM } });
    await prisma.userRole.deleteMany({ where: { userId: birim.id } });
    await prisma.userRole.create({ data: { userId: birim.id, roleId: rol.id } });

    const denetim = await prisma.audit.findFirst({ where: { department: BIRIM, isDeleted: false } });
    if (denetim) {
        const ornekler = [
            {
                code: 'OPR-DENEME-001', title: 'Sözleşme dosyalarında kimlik belgesi eksikliği', risk: 'Yüksek', status: 'Tebliğ Edildi', notificationDate: gun(-3), dueDate: null,
                description: 'İncelenen 60 sözleşme dosyasının 7 adedinde müşteri kimlik belgesi örneği yok.', criteria: 'Sözleşme Kuruluş Prosedürü, belge listesi',
                recommendation: 'Eksik belgelerin tamamlanması ve sözleşme onayından önce belge kontrolünün zorunlu tutulması',
            },
            {
                code: 'OPR-DENEME-002', title: 'Kasa sayım tutanaklarında ikinci imza bulunmaması', risk: 'Orta', status: 'Takip Ediliyor', notificationDate: gun(-60), dueDate: gun(-2),
                description: 'Haftalık kasa sayım tutanaklarının bir kısmı tek imzayla düzenlenmiş.', recommendation: 'Sayımların iki yetkiliyle yapılıp imzalanması',
                departmentResponse: 'Tespite katılıyoruz, sayım formunu güncelleyeceğiz.', isAgreed: true, responseDate: gun(-55), actionPlan: '1. Sayım formuna ikinci imza alanı eklenmesi',
            },
        ];
        for (const o of ornekler) {
            const b = await prisma.finding.upsert({ where: { code: o.code }, update: {}, create: { ...o, auditId: denetim.id, department: BIRIM } });
            if (o.actionPlan && !(await prisma.findingAction.findFirst({ where: { findingId: b.id } }))) {
                await prisma.findingAction.create({
                    data: { findingId: b.id, aksiyonTanimi: 'Sayım formuna ikinci imza alanı eklenmesi', terminTarihi: o.dueDate as Date, sorumlu: BIRIM, olusturanId: birim.id },
                });
            }
        }
    }

    const kontrol = await prisma.controlItem.upsert({
        where: { code: 'KNT-DENEME-001' }, update: {},
        create: { code: 'KNT-DENEME-001', title: 'Tahsisat öncesi belge kontrolü', department: BIRIM, processName: 'Tahsisat', riskTitle: 'Eksik belgeyle tahsisat yapılması' },
    });
    const acan = await prisma.user.findFirst({ where: { username: 'compliance_user' } });
    if (acan && !(await prisma.controlDeficiency.findFirst({ where: { code: 'EKS-DENEME-001' } }))) {
        await prisma.controlDeficiency.create({
            data: {
                code: 'EKS-DENEME-001', controlId: kontrol.id, createdById: acan.id, severity: 'Yüksek', title: 'Tahsisat öncesi kontrol listesi doldurulmuyor', responsibleUnit: BIRIM,
                description: 'Test edilen 25 tahsisatın 4 adedinde kontrol listesi yok.', status: 'BIRIMDE', sentToUnitAt: gun(-1), replyDeadline: gun(6),
            },
        });
    }

    const [kpi, senaryo] = await Promise.all([prisma.riskKpi.findUnique({ where: { kpi_kodu: 'TESLIMAT_BASKI' } }), prisma.senaryo.findFirst()]);
    if (kpi && senaryo && !(await prisma.uyari.findFirst({ where: { birimId: BIRIM } }))) {
        await prisma.uyari.create({
            data: {
                kpi_kodu: kpi.kpi_kodu, senaryo_kodu: senaryo.senaryo_kodu, esik_deger: 60, gerceklesen_deger: 68.4, risk_seviyesi: 'YELLOW', durum: 'ASSIGNED',
                birimId: BIRIM, atananId: birim.id, atanmaTarihi: new Date(), mesaj: 'Teslimat Baskısı %68,4 oldu; üst sınır %60.',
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

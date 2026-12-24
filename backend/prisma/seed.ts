import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { ROL } from '../src/auth/permission-catalog';
import { yetkileriEsitle } from '../src/auth/permission-sync';
import { demoBirimVerisi } from './demo-birim';

const prisma = new PrismaClient();

async function main() {
    console.log('🌱 Seed işlemi başlatılıyor...');

    // 0. Temizlik (Bağımlılık sırasına göre)
    console.log('🧹 Eski veriler temizleniyor...');

    try {
        await prisma.userSession.deleteMany();
        await prisma.userRole.deleteMany();
        await prisma.rolePermission.deleteMany();
        await prisma.notification.deleteMany();
        await prisma.extensionRequest.deleteMany();
        await prisma.auditConciliation.deleteMany();
        await prisma.findingAction.deleteMany();
        await prisma.finding.deleteMany();
        await prisma.auditTest.deleteMany();
        await prisma.audit.deleteMany();
        await prisma.user.deleteMany();
        await prisma.role.deleteMany();
        await prisma.permission.deleteMany();
    } catch (e) {
        console.log('Temizlik sırasında uyarı (yeni DB):', e);
    }

    // ============================================
    // KULLANICI VE YETKİ SİSTEMİ SEED
    // ============================================

    console.log('🔐 Yetkiler oluşturuluyor...');
    await yetkileriEsitle(prisma);
    const rolId = async (kod: string) => ({ roleId: (await prisma.role.findUniqueOrThrow({ where: { code: kod } })).id });

    // Kullanıcılar
    console.log('👥 Kullanıcılar oluşturuluyor...');
    const defaultPassword = await bcrypt.hash('Test1234!', 10);

    const adminUser = await prisma.user.create({
        data: {
            username: 'admin',
            email: 'admin@emlakkatilimtfs.com.tr',
            passwordHash: defaultPassword,
            displayName: 'Sistem Yöneticisi',
            department: 'Bilgi Teknolojileri',
            isActive: true,
            isAdUser: false,
            roles: {
                create: await rolId(ROL.SISTEM_YONETICISI),
            },
            registerNumber: '1000',
            title: 'Bilgi Teknolojileri Uzmanı',
            jobStartDate: '2020-01-01',
            phoneNumber: '05321234567',
        },
    });

    await prisma.user.create({
        data: {
            username: 'mudur',
            email: 'mudur@emlakkatilimtfs.com.tr',
            passwordHash: defaultPassword,
            displayName: 'Teftiş Kurulu Müdürü',
            department: 'Teftiş Kurulu Müdürlüğü',
            isActive: true,
            isAdUser: false,
            roles: {
                create: await rolId(ROL.TEFTIS_MUDURU),
            },
            registerNumber: '1001',
            title: 'Teftiş Kurulu Müdürü',
            jobStartDate: '2018-01-01',
            certifications: JSON.stringify(['CIA', 'CFE']),
            phoneNumber: '05321234568',
        },
    });

    const mufettisUser = await prisma.user.create({
        data: {
            username: 'mufettis',
            email: 'mufettis@emlakkatilimtfs.com.tr',
            passwordHash: defaultPassword,
            displayName: 'Kıdemli Müfettiş',
            department: 'İç Denetim',
            isActive: true,
            isAdUser: false,
            registerNumber: '1002',
            title: 'Müfettiş',
            jobStartDate: '2022-01-01',
            certifications: JSON.stringify(['CIA', 'CISA']),
            phoneNumber: '05551234567',
            roles: {
                create: await rolId(ROL.MUFETTIS),
            },
        },
    });

    const gozetmenUser = await prisma.user.create({
        data: {
            username: 'gozetmen',
            email: 'gozetmen@emlakkatilimtfs.com.tr',
            passwordHash: defaultPassword,
            displayName: 'Gözetim Sorumlusu',
            department: 'İç Denetim Gözetim',
            isActive: true,
            isAdUser: false,
            registerNumber: '1003',
            title: 'Gözetim Sorumlusu',
            jobStartDate: '2021-01-01',
            certifications: JSON.stringify(['CRMA', 'CISA']),
            phoneNumber: '05551234568',
            roles: {
                create: await rolId(ROL.GOZETIM),
            },
        },
    });

    await prisma.user.create({
        data: {
            username: 'risk_user',
            email: 'risk@emlakkatilimtfs.com.tr',
            passwordHash: defaultPassword,
            displayName: 'Risk Uzmanı',
            department: 'Risk Yönetimi',
            isActive: true,
            isAdUser: false,
            roles: {
                create: await rolId(ROL.RISK_YONETICISI),
            },
        },
    });

    await prisma.user.create({
        data: {
            username: 'compliance_user',
            email: 'compliance@emlakkatilimtfs.com.tr',
            passwordHash: defaultPassword,
            displayName: 'Uyum Uzmanı',
            department: 'Uyum',
            isActive: true,
            isAdUser: false,
            roles: {
                create: [await rolId(ROL.IC_KONTROL_YONETICISI), await rolId(ROL.UYUM_GOREVLISI)],
            },
        },
    });

    console.log('✅ Kullanıcı ve yetki sistemi seed tamamlandı!');
    console.log('   - Ortak Demo Şifresi: Test1234!');
    console.log('   - Hesaplar: admin, mudur, mufettis, gozetmen, birim, risk_user, compliance_user');

    // 1. KPI Tanımları
    console.log('📊 KPI tanımları oluşturuluyor...');
    try {
        await prisma.uyari.deleteMany();
        await prisma.gunlukRiskOzet.deleteMany();
        await prisma.riskLimit.deleteMany();
        await prisma.riskKpi.deleteMany();
    } catch (e) { }
    await prisma.riskKpi.createMany({
        data: [
            { kpi_kodu: 'NPL', aciklama: 'Takipteki Sözleşme Oranı', birim: 'YUZDE' },
            { kpi_kodu: 'LCR', aciklama: 'Likidite Oranı', birim: 'ORAN' },
            { kpi_kodu: 'TESLIMAT_BASKI', aciklama: 'Teslimat Baskısı', birim: 'ORAN' },
            { kpi_kodu: 'KONSANTRASYON_BOLGE', aciklama: 'Bölge Konsantrasyonu', birim: 'YUZDE' },
            { kpi_kodu: 'KONSANTRASYON_VADE', aciklama: 'Vade Konsantrasyonu', birim: 'YUZDE' },
            { kpi_kodu: 'DPD_DAGILIM', aciklama: 'Gecikme Dağılımı (90+ Gün Oranı)', birim: 'YUZDE' },
            { kpi_kodu: 'TESLIMAT_YUKUMLULUGU', aciklama: 'Teslimat Yükümlülüğü (30 Gün)', birim: 'TUTAR' },
            { kpi_kodu: 'IPTAL_ORANI', aciklama: 'İptal Oranı', birim: 'YUZDE' },
        ],
    });

    // 2. Risk Limitleri
    console.log('⚠️ Risk limitleri oluşturuluyor...');
    await prisma.riskLimit.createMany({
        data: [
            // NPL limitleri
            { kpi_kodu: 'NPL', esik_deger: 0.05, karsilastirma: 'GT', seviye: 'YELLOW' },
            { kpi_kodu: 'NPL', esik_deger: 0.10, karsilastirma: 'GT', seviye: 'RED' },

            // LCR limitleri
            { kpi_kodu: 'LCR', esik_deger: 1.0, karsilastirma: 'LT', seviye: 'YELLOW' },
            { kpi_kodu: 'LCR', esik_deger: 0.8, karsilastirma: 'LT', seviye: 'RED' },

            // Teslimat Baskısı limitleri
            { kpi_kodu: 'TESLIMAT_BASKI', esik_deger: 1.0, karsilastirma: 'GT', seviye: 'YELLOW' },
            { kpi_kodu: 'TESLIMAT_BASKI', esik_deger: 1.5, karsilastirma: 'GT', seviye: 'RED' },

            // DPD limitleri
            { kpi_kodu: 'DPD_DAGILIM', esik_deger: 0.10, karsilastirma: 'GT', seviye: 'YELLOW' },
            { kpi_kodu: 'DPD_DAGILIM', esik_deger: 0.20, karsilastirma: 'GT', seviye: 'RED' },

            // Teslimat Yükümlülüğü limitleri
            { kpi_kodu: 'TESLIMAT_YUKUMLULUGU', esik_deger: 5000000, karsilastirma: 'GT', seviye: 'YELLOW' },
            { kpi_kodu: 'TESLIMAT_YUKUMLULUGU', esik_deger: 7500000, karsilastirma: 'GT', seviye: 'RED' },

            // İptal Oranı limitleri
            { kpi_kodu: 'IPTAL_ORANI', esik_deger: 5, karsilastirma: 'LT', seviye: 'GREEN' },
            { kpi_kodu: 'IPTAL_ORANI', esik_deger: 10, karsilastirma: 'GE', seviye: 'YELLOW' },
            { kpi_kodu: 'IPTAL_ORANI', esik_deger: 15, karsilastirma: 'GT', seviye: 'RED' },
        ],
    });

    // 3. Senaryolar
    console.log('🎯 Senaryolar oluşturuluyor...');
    await prisma.senaryo.createMany({
        data: [
            {
                senaryo_kodu: 'BAZ',
                ad: 'Baz Senaryo',
                parametreler: JSON.stringify({
                    iptal_artis: 0,
                    gecikme_artis: 0,
                    teslimat_artis: 0,
                    likidite_dusus: 0,
                }),
            },
            {
                senaryo_kodu: 'OLUMSUZ',
                ad: 'Olumsuz Senaryo',
                parametreler: JSON.stringify({
                    iptal_artis: 0.20,
                    gecikme_artis: 0.15,
                    teslimat_artis: 0.10,
                    likidite_dusus: 0.12,
                }),
            },
            {
                senaryo_kodu: 'OLUMLU',
                ad: 'Olumlu Senaryo',
                parametreler: JSON.stringify({
                    iptal_artis: -0.10,
                    gecikme_artis: -0.08,
                    teslimat_artis: -0.05,
                    likidite_artis: 0.12,
                }),
            },
        ],
    });

    // 4. Örnek Müşteriler (15 adet)
    console.log('👥 Müşteriler oluşturuluyor...');
    const musteriler = [];
    const bolgeler = ['MARMARA', 'EGE', 'AKDENIZ', 'IC_ANADOLU', 'KARADENIZ'];
    const segmentler = ['BIREYSEL', 'TICARI', 'KURUMSAL'];

    for (let i = 0; i < 15; i++) {
        const musteri = await prisma.musteri.create({
            data: {
                ad_soyad: `Müşteri ${i + 1}`,
                segment: segmentler[i % 3],
                bolge: bolgeler[i % 5],
                sube: `SUBE_${(i % 5) + 1}`,
            },
        });
        musteriler.push(musteri);
    }

    // 5. Örnek Sözleşmeler (40 adet)
    console.log('📝 Sözleşmeler oluşturuluyor...');
    const durumlar = ['AKTIF', 'TAKIPTE', 'TAMAMLANDI', 'IPTAL'];
    const sozlesmeler = [];

    for (let i = 0; i < 40; i++) {
        const musteri = musteriler[i % 15];
        const baslangicTarihi = new Date();
        baslangicTarihi.setMonth(baslangicTarihi.getMonth() - Math.floor(Math.random() * 24));

        const vade = [12, 24, 36, 48, 60][Math.floor(Math.random() * 5)];
        const toplamTutar = 10000 + Math.random() * 90000;
        const taksitTutari = toplamTutar / vade;

        const teslimTarihiPlanlanan = new Date(baslangicTarihi);
        teslimTarihiPlanlanan.setMonth(teslimTarihiPlanlanan.getMonth() + vade);

        // İlk 5 sözleşme TAKIPTE olsun, diğerleri dağınık
        const durum = i < 5 ? 'TAKIPTE' : durumlar[i % 4];

        const sozlesme = await prisma.sozlesme.create({
            data: {
                musteri_id: musteri.musteri_id,
                toplam_tutar: toplamTutar,
                vade,
                taksit_tutari: taksitTutari,
                baslangic_tarihi: baslangicTarihi,
                teslim_tarihi_planlanan: teslimTarihiPlanlanan,
                durum,
            },
        });
        sozlesmeler.push(sozlesme);
    }

    // 6. Örnek Ödeme Hareketleri
    console.log('💰 Ödeme hareketleri oluşturuluyor...');
    for (const sozlesme of sozlesmeler) {
        // Rastgele 1-10 arası hareket
        const hareketSayisi = Math.floor(Math.random() * 5) + 1;

        for (let j = 0; j < hareketSayisi; j++) {
            const tarih = new Date(sozlesme.baslangic_tarihi);
            tarih.setMonth(tarih.getMonth() + j);

            // Takipteki sözleşmelerde yüksek gecikme olsun
            let gecikmeGun = 0;
            if (sozlesme.durum === 'TAKIPTE') {
                gecikmeGun = 90 + Math.floor(Math.random() * 60); // 90-150 gün
            } else {
                gecikmeGun = Math.random() > 0.8 ? Math.floor(Math.random() * 20) : 0;
            }

            await prisma.odemeHareketi.create({
                data: {
                    sozlesme_id: sozlesme.sozlesme_id,
                    tarih,
                    tutar: Number(sozlesme.taksit_tutari),
                    tip: 'ODEME',
                    gecikme_gun: gecikmeGun,
                },
            });
        }

        // Teslimat verileri (5-10 arası rastgele)
        if (Math.random() > 0.7) { // Sözleşmelerin %30'una teslimat ekle
            await prisma.teslimat.create({
                data: {
                    sozlesme_id: sozlesme.sozlesme_id,
                    teslim_tarihi: new Date(),
                    teslim_tutar: Number(sozlesme.toplam_tutar) * 0.5,
                    teslim_tipi: 'NAKIT'
                }
            });
        }
    }

    // 7. Likidite Pozisyonu (Son 3 gün)
    console.log('💵 Likidite pozisyonu oluşturuluyor...');
    const bugun = new Date();
    for (let i = 0; i < 3; i++) {
        const tarih = new Date(bugun);
        tarih.setDate(tarih.getDate() - i);

        await prisma.likiditePozisyonu.create({
            data: {
                tarih: tarih,
                nakit: 5000000 + (Math.random() * 1000000),
                likit_varlik: 3000000 + (Math.random() * 500000),
                kisa_vadeli_yukumluluk: 4000000 + (Math.random() * 200000),
                teslimat_yukumlulugu_30gun: 2500000 + (Math.random() * 100000),
            },
        });
    }


    // 8. Denetim ve Bulgu Verileri
    console.log('🔍 Denetim ve bulgu verileri oluşturuluyor...');

    // Temizlik
    await prisma.finding.deleteMany();
    await prisma.audit.deleteMany();

    const ekip = [{ userId: gozetmenUser.id, rol: 'GOZETIM' }, { userId: mufettisUser.id, rol: 'EKIP_BASKANI' }];
    const audit_1 = await prisma.audit.create({
        data: {
            auditCode: 'DEN-2024-001',
            title: 'Bilgi Teknolojileri Genel Kontrolleri',
            type: 'Bilgi Teknolojileri Denetimi',
            status: 'Devam Ediyor',
            startDate: '2024-01-15',
            endDate: '2024-02-15',
            plannedStartDate: new Date('2024-01-15T00:00:00Z'),
            plannedEndDate: new Date('2024-02-15T00:00:00Z'),
            supervisorId: gozetmenUser.id,
            teamMembers: { create: ekip },
            progress: 45,
            department: 'Bilgi Teknolojileri',
            creatorId: adminUser.id
        }
    });

    const audit_2 = await prisma.audit.create({
        data: {
            auditCode: 'DEN-2024-002',
            title: 'Şube Operasyonları Denetimi - Kadıköy',
            type: 'Şube Denetimi',
            status: 'Planlandı',
            startDate: '2024-03-01',
            endDate: '2024-03-15',
            plannedStartDate: new Date('2024-03-01T00:00:00Z'),
            plannedEndDate: new Date('2024-03-15T00:00:00Z'),
            supervisorId: gozetmenUser.id,
            teamMembers: { create: ekip },
            progress: 0,
            department: 'Operasyon',
            creatorId: adminUser.id
        }
    });

    await prisma.finding.createMany({
        data: [
            {
                auditId: audit_1.id,
                title: 'Parola Politikası Yetersizliği',
                risk: 'Yüksek',
                status: 'Tebliğe Hazır',
                dueDate: new Date('2024-06-01T00:00:00Z'),
                description: 'Sistemlerde karmaşık parola politikası zorunlu tutulmamaktadır.',
                department: 'Bilgi Teknolojileri',
                assignedUserId: mufettisUser.id // mufettis'e atandı
            },
            {
                auditId: audit_1.id,
                title: 'Yedekleme Testlerinin Eksikliği',
                risk: 'Orta',
                status: 'Tamamlandı',
                dueDate: new Date('2024-03-01T00:00:00Z'),
                description: 'Kritik sistemlerin yedekleme testleri düzenli yapılmamaktadır.',
                department: 'Bilgi Teknolojileri',
                assignedUserId: adminUser.id // admin'e atandı
            },
            {
                auditId: audit_2.id,
                title: 'Kasa Mutabakat Farkları',
                risk: 'Kritik',
                status: 'Tebliğe Hazır',
                dueDate: new Date('2024-04-01T00:00:00Z'),
                description: 'Günlük kasa mutabakatlarında açıklanamayan farklar tespit edilmiştir.',
                department: 'Operasyon',
                assignedUserId: mufettisUser.id // mufettis'e atandı
            }
        ]
    });


    await demoBirimVerisi(prisma);

    console.log('✅ Seed işlemi tamamlandı!');
}

main()
    .catch((e) => {
        console.error('❌ Seed hatası:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });

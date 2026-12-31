import { gorevDonemi, gorevTarihleri } from '../audit/audit-access.util';
import { geciciVeritabani } from '../../test/gecici-veritabani';
import { HAZIR_ROLLER, ROL } from '../auth/permission-catalog';
import { EkipService } from './ekip.service';

const rol = (kod: string) => {
    const r = HAZIR_ROLLER.find(x => x.kod === kod)!;
    return { role: { code: kod, name: r.ad, isDeleted: false, permissions: r.yetkiler.map(y => ({ permission: { module: y.split(':')[0], action: y.split(':')[1] } })) } };
};

describe('Modül ekibi', () => {
    let uye: any;
    let prisma: any;
    let servis: EkipService;
    const kayitlar = { createLog: jest.fn() };
    beforeEach(() => {
        uye = { id: 'u1', displayName: 'Ayşe Kaya', isActive: true, roles: [rol(ROL.RISK_UZMANI)] };
        prisma = {
            user: {
                findFirst: jest.fn(async ({ where }: any) => (where.roles ? uye : null)), findUnique: jest.fn(async () => null), findUniqueOrThrow: jest.fn(async () => ({ department: 'Risk Yönetimi' })),
                update: jest.fn(async () => ({ id: 'u1' })), create: jest.fn(async () => ({ id: 'yeni' })), count: jest.fn(async () => 1),
            },
            orgUnit: { findFirst: jest.fn(async () => ({ name: 'Risk Yönetimi' })) },
            role: { findFirst: jest.fn(async () => ({ id: 'r1', name: 'Risk Uzmanı' })) },
        };
        servis = new EkipService(prisma, kayitlar as any, { etkin: true, hesapAcikOlmali: jest.fn() } as any, { oturumlariKapat: jest.fn() } as any, {} as any);
    });

    it('ekipte olmayan kişinin kaydına ulaşılamaz', async () => {
        uye = null;
        await expect(servis.guncelle('RISK', 'yonetici', { displayName: 'Başka Ad' }, 'm1')).rejects.toThrow('ekibinizde bulunamadı');
        await expect(servis.durumDegistir('RISK', 'yonetici', { aktif: false, gerekce: 'Ayrıldı' }, 'm1')).rejects.toThrow('ekibinizde bulunamadı');
        expect(prisma.user.update).not.toHaveBeenCalled();
        expect(prisma.user.findFirst.mock.calls[0][0].where.roles.some.role.permissions.some.permission).toEqual({ module: 'RISK', action: { not: 'UNIT_RESPOND' } });
    });

    it('başka modülde ya da sistem yönetiminde görevi olan kişi değiştirilemez', async () => {
        for (const kod of [ROL.SISTEM_YONETICISI, ROL.TEFTIS_MUDURU, ROL.IC_KONTROL_UZMANI]) {
            uye.roles = [rol(ROL.RISK_UZMANI), rol(kod)];
            await expect(servis.guncelle('RISK', 'u1', { displayName: 'Ayşe Kaya' }, 'm1')).rejects.toThrow('sistem yöneticisi');
        }
    });

    it('birim yanıtı verebilmek başka görev sayılmaz', async () => {
        uye.roles = [rol(ROL.RISK_UZMANI), rol(ROL.BIRIM)];
        await expect(servis.guncelle('RISK', 'u1', { displayName: 'Ayşe Kaya' }, 'm1')).resolves.toEqual({ id: 'u1' });
    });

    it('yeni kişi modülü yürüten birime ve uzman rolüne eklenir, kayıtlı kullanıcı adı değiştirilmez', async () => {
        await servis.ekle('RISK', { displayName: 'Ali Can', username: 'Ali.Can' }, 'm1');
        expect(prisma.user.create.mock.calls[0][0].data).toMatchObject({ username: 'ali.can', department: 'Risk Yönetimi', isAdUser: true, email: null });
        expect(prisma.role.findFirst.mock.calls[0][0].where.code).toBe(ROL.RISK_UZMANI);
        prisma.user.findUnique.mockResolvedValue({ id: 'x' });
        await expect(servis.ekle('RISK', { displayName: 'Ali Can', username: 'admin' }, 'm1')).rejects.toThrow('kayıtlı');
    });

    it('yönetici yalnızca kendi ekibinin rollerini verir, kendi rolünü değiştiremez', async () => {
        await expect(servis.ekle('AUDIT', { displayName: 'Ali Can', username: 'ali.can', rol: ROL.TEFTIS_MUDURU }, 'm1')).rejects.toThrow('siz veremezsiniz');
        await expect(servis.ekle('RISK', { displayName: 'Ali Can', username: 'ali.can', rol: ROL.MUFETTIS }, 'm1')).rejects.toThrow('siz veremezsiniz');
        expect(prisma.user.create).not.toHaveBeenCalled();
        uye.roles = [rol(ROL.MUFETTIS)];
        await expect(servis.guncelle('AUDIT', 'u1', { displayName: 'Ayşe Kaya', rol: ROL.GOZETIM }, 'u1')).rejects.toThrow('Kendi rolünüzü');
    });

    it('pasife alırken gerekçe aranır', async () => {
        await expect(servis.durumDegistir('RISK', 'u1', { aktif: false, gerekce: ' ' }, 'm1')).rejects.toThrow(/gerekçe/i);
        expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('kimse kendini pasife alamaz', async () => {
        await expect(servis.durumDegistir('RISK', 'u1', { aktif: false, gerekce: 'Ayrıldı' }, 'u1')).rejects.toThrow('Kendi hesabınızı');
    });
});

describe('Yetkinlik değerlendirmesi', () => {
    const mudur = { id: 'm1', yetkiler: [] as string[] };
    let kayitlar: any[];
    let prisma: any;
    let servis: EkipService;
    beforeEach(() => {
        kayitlar = [{ userId: 'u1', alan: 'RAPORLAMA', puan: 2 }];
        prisma = { user: { count: jest.fn(async () => 1) }, yetkinlikPuani: { findMany: jest.fn(async () => kayitlar), createMany: jest.fn() } };
        servis = new EkipService(prisma, { createLog: jest.fn() } as any, {} as any, {} as any, {} as any);
    });
    const ver = (puanlar: any[], id = 'u1') => servis.yetkinlikDegerlendir('CONTROL', id, { puanlar, gerekce: 'Dönem testlerinde gözlendi' }, mudur);

    it('yalnızca değişen puan, gerekçesiyle yeni kayıt olur', async () => {
        await ver([{ alan: 'RAPORLAMA', puan: 2 }, { alan: 'VERI_ANALIZI', puan: 3 }]);
        expect(prisma.yetkinlikPuani.createMany.mock.calls[0][0].data).toEqual([{ userId: 'u1', modul: 'CONTROL', alan: 'VERI_ANALIZI', puan: 3, gerekce: 'Dönem testlerinde gözlendi', degerlendirenId: 'm1' }]);
        await expect(ver([{ alan: 'RAPORLAMA', puan: 2 }])).rejects.toThrow('Değişen');
    });

    it('kendisi, ekip dışı kişi ve tanımsız ya da yinelenen alan değerlendirilemez', async () => {
        await expect(ver([{ alan: 'RAPORLAMA', puan: 4 }], 'm1')).rejects.toThrow('Kendi yetkinliğinizi');
        await expect(ver([{ alan: 'BILGI_SISTEMLERI', puan: 4 }])).rejects.toThrow('alanlarını');
        await expect(ver([{ alan: 'RAPORLAMA', puan: 4 }, { alan: 'RAPORLAMA', puan: 1 }])).rejects.toThrow('alanlarını');
        prisma.user.count.mockResolvedValue(0);
        await expect(ver([{ alan: 'RAPORLAMA', puan: 4 }])).rejects.toThrow('ekibinizde');
    });

    it('yönetici olmayan başkasının geçmişini göremez', async () => {
        await expect(servis.yetkinlikGecmisi('CONTROL', 'u2', { id: 'u1' })).rejects.toThrow('Yalnızca kendi');
    });
});

describe('Ekip takvimi', () => {
    const gun = (g: string) => new Date(`${g}T00:00:00Z`);
    const denetim = (id: string, ilk: string, son: string) => ({ userId: 'u1', audit: { id, auditCode: id.toUpperCase(), title: 'Şube', plannedStartDate: gun(ilk), plannedEndDate: gun(son), actualStartDate: null, actualEndDate: null } });
    const prisma: any = {
        user: { findMany: jest.fn(async () => [{ id: 'u1', displayName: 'Ali Can', username: 'ali', title: null }]) },
        userLeave: { findMany: jest.fn(async () => [{ userId: 'u1', startDate: gun('2026-06-08'), endDate: gun('2026-06-10') }]) },
        userTraining: { findMany: jest.fn(async () => [{ userId: 'u1', name: 'Seminer', startDate: gun('2026-06-10'), endDate: gun('2026-06-11') }]) },
        // İki denetim aynı haftaya denk gelir; ikisi de görevli günü bir kez sayar
        auditTeamMember: { findMany: jest.fn(async () => [denetim('d1', '2026-06-08', '2026-06-19'), denetim('d2', '2026-06-15', '2026-06-19')]) },
        audit: { findMany: jest.fn(async () => [{ id: 'd1' }]) },
    };
    const servis = new EkipService(prisma, {} as any, {} as any, {} as any, {} as any);

    it('günler bir kez sayılır: önce izin, sonra eğitim, sonra görev', async () => {
        const { ilk, son, ekip: [k] } = await servis.takvim('AUDIT', { yil: 2026, ay: 6 }, { id: 'm1' });
        expect([ilk, son]).toEqual(['2026-06-01', '2026-08-31']);
        expect(k).toMatchObject({ izinGunu: 3, egitimGunu: 1, gorevGunu: 6 });
        expect(k.calisilabilirGun).toBe(66 - 4);
    });

    it('görmeye yetkili olunmayan denetimin adı ve kimliği verilmez', async () => {
        const { ekip: [k] } = await servis.takvim('AUDIT', { yil: 2026, ay: 6 }, { id: 'm1' });
        expect(k.olaylar.filter(o => o.tur === 'GOREV').map(o => [o.ad, o.kayitId])).toEqual([['D1 · Şube', 'd1'], ['Denetim görevi', null]]);
        expect(k.olaylar.find(o => o.tur === 'IZIN')!.ad).toBe('İzinli');
    });
});

describe('Denetimde geçen günler', () => {
    const gun = (g: string | null) => (g ? new Date(`${g}T09:00:00Z`) : null), BUGUN = '2026-06-15';
    // planlanan başlangıç, planlanan bitiş, gerçek başlangıç, gerçek bitiş, çalışılan günler
    const ornekler: [string, string | null, string | null, string | null, string | null, [string, string]][] = [
        ['başlamadı', '2026-07-01', '2026-07-10', null, null, ['2026-07-01', '2026-07-10']],
        ['erken başladı, sürüyor', '2026-07-01', '2026-07-10', '2026-06-01', null, ['2026-06-01', '2026-07-10']],
        ['süresi geçti, sürüyor', '2026-05-01', '2026-05-20', '2026-05-04', null, ['2026-05-04', BUGUN]],
        ['erken bitti', '2026-07-01', '2026-07-31', '2026-06-01', '2026-06-08', ['2026-06-01', '2026-06-08']],
    ];

    it.each(ornekler)('%s', (_ad, pb, ps, gb, gs, [ilk, son]) => {
        expect(gorevTarihleri({ plannedStartDate: gun(pb), plannedEndDate: gun(ps), actualStartDate: gun(gb), actualEndDate: gun(gs) }, BUGUN)).toEqual({ ilk, son });
    });

    it('veritabanı koşulu aynı kuralı uygular', async () => {
        const { db, kapat } = await geciciVeritabani('gorev-donemi');
        try {
            await db.audit.createMany({ data: ornekler.map(([title, pb, ps, gb, gs]) => ({ title, type: 'Süreç Denetimi', status: 'Devam Ediyor', startDate: '', plannedStartDate: gun(pb), plannedEndDate: gun(ps), actualStartDate: gun(gb), actualEndDate: gun(gs) })) });
            for (const [bas, son] of [['2026-05-01', '2026-05-31'], ['2026-06-09', '2026-06-12'], ['2026-06-16', '2026-06-30'], ['2026-07-05', '2026-07-06'], ['2026-08-01', '2026-08-31']]) {
                const bulunan = (await db.audit.findMany({ where: gorevDonemi(new Date(bas), new Date(son), BUGUN), select: { title: true } })).map(a => a.title).sort();
                expect(bulunan).toEqual(ornekler.filter(o => o[5][0] <= son && o[5][1] >= bas).map(o => o[0]).sort());
            }
        } finally { await kapat(); }
    });
});

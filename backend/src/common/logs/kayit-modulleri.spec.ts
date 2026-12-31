import { geciciVeritabani } from '../../../test/gecici-veritabani';
import { AuditLogService } from './audit-log.service';

describe('Birden çok modülün kullandığı kayıtlar', () => {
    let v: Awaited<ReturnType<typeof geciciVeritabani>>;
    let kayitlar: AuditLogService;
    beforeAll(async () => { v = await geciciVeritabani('kayit-modulu'); kayitlar = new AuditLogService(v.db); });
    afterAll(() => v.kapat());

    const kisi = async (username: string, ...yetkiler: [string, string][]) => {
        const permissions = { create: await Promise.all(yetkiler.map(async ([module, action]) => ({ permissionId: (await v.db.permission.upsert({ where: { module_action: { module, action } }, update: {}, create: { module, action } })).id }))) };
        const rol = await v.db.role.create({ data: { code: username, name: username, permissions } });
        return v.db.user.create({ data: { username, displayName: username, email: `${username}@x.tr`, roles: { create: { roleId: rol.id } } } });
    };
    const gorunen = async (modul: Parameters<AuditLogService['getLogs']>[0], tur: string) => (await kayitlar.getLogs(modul, { targetType: tur })).items.map((k: any) => k.targetId);

    it('personel kaydı yalnız kişinin ekibinin modülünde görünür, birim yetkisi ekip sayılmaz', async () => {
        const u = await kisi('kontrolcu', ['CONTROL', 'VIEW'], ['AUDIT', 'UNIT_RESPOND']);
        const o = await v.db.userEducation.create({ data: { userId: u.id, schoolName: 'Okul', degree: 'Lisans', department: 'İşletme' } as any });
        expect(await gorunen('control', 'UserEducation')).toEqual([o.id]);
        for (const m of ['audit', 'risk', 'sanction', 'settings'] as const) expect(await gorunen(m, 'UserEducation')).toEqual([]);
        await v.db.userEducation.delete({ where: { id: o.id } });
        expect(await gorunen('control', 'UserEducation')).toHaveLength(2);
        expect(await gorunen('audit', 'UserEducation')).toEqual([]);
    });

    it('ekibi olmayan kişinin kaydı kaybolmaz, Ayarlar kayıtlarında görünür', async () => {
        const u = await kisi('birimci', ['AUDIT', 'UNIT_RESPOND']);
        await v.db.userEducation.create({ data: { userId: u.id, schoolName: 'Okul', degree: 'Lisans', department: 'İşletme' } as any });
        expect(await gorunen('settings', 'UserEducation')).toHaveLength(1);
        expect(await gorunen('audit', 'UserEducation')).toEqual([]);
    });

    it('belge kendi bölümünün modülünde, mevzuat bütün modüllerde görünür', async () => {
        const belge = (category: string) => v.db.aiDocument.create({ data: { title: category, category, fileName: 'a.pdf', fileSize: 1, mimeType: 'application/pdf', uploadedBy: 'x' } });
        const [teftis, sablon, mevzuat] = [await belge('TEFTIS_KURULU'), await belge('IC_KONTROL_SABLON'), await belge('MEVZUAT')];
        await kayitlar.createLog({ action: 'Belge Sildi', details: 'x', targetType: 'AiDocument', targetId: teftis.id });
        expect(new Set(await gorunen('audit', 'AiDocument'))).toEqual(new Set([teftis.id, mevzuat.id]));
        expect(new Set(await gorunen('control', 'AiDocument'))).toEqual(new Set([sablon.id, mevzuat.id]));
        expect(await gorunen('risk', 'AiDocument')).toEqual([mevzuat.id]);
    });
});

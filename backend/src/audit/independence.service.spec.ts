import { buYil } from '../common/tarih';
import * as fs from 'fs';
import * as path from 'path';
import { geciciVeritabani } from '../../test/gecici-veritabani';
import { yetkileriEsitle } from '../auth/permission-sync';
import { ROL } from '../auth/permission-catalog';
import { oturumKullanicisi, ROLLERIYLE } from '../auth/session-user';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { NotificationService } from '../common/notification/notification.service';
import type { PrismaService } from '../common/prisma.service';
import { ImzaService } from '../imza/imza.service';
import { gorulebilirBulgu, gorulebilirDenetim } from './audit-access.util';
import { BagimsizlikService } from './bagimsizlik.service';
import { BEYAN, kapaliBirimler } from './beyan';
import { CATISMA_NEDENLERI } from './beyan-formu';
import { IndependenceService } from './independence.service';

const YIL = buYil(), sifre = 'dogru', ACIKLAMA = 'Kardeşim Kadıköy Şubesinde gişede çalışıyor.', GEREKCE = 'Yakını şubede çalıştığı için görev alamaz.';

describe('Bağımsızlık beyanı', () => {
    let db: PrismaService, kapat: () => Promise<void>, servis: IndependenceService, imzalar: ImzaService;
    const kayit = { createLog: jest.fn() } as any;
    const giris = { sifreyiDogrula: jest.fn(async (_: string, s: string) => { if (s !== 'dogru') throw new Error('Şifre hatalı.'); }) } as any;
    const u = async (id: string) => ({ ...oturumKullanicisi(await db.user.findUniqueOrThrow({ where: { id }, include: ROLLERIYLE })), kapaliBirimler: (await kapaliBirimler(db, [id])).get(id) ?? [] }) as any;
    const durum = async (id: string) => (await db.independenceDeclaration.findUniqueOrThrow({ where: { id } })).status;
    const ver = async (dto: object = {}, kim = 'muf') => servis.ver(await u(kim), { sifre, ...dto });
    const catisma = (dto: object = {}, kim = 'muf') => ver({ hasFamilyLink: true, birimler: ['kad'], aciklama: ACIKLAMA, ...dto }, kim);
    const karar = async (id: string, k: 'GOREV_ALABILIR' | 'GOREV_ALAMAZ', kim = 'mudur') => servis.karar(id, await u(kim), { karar: k, gerekce: GEREKCE });
    const gorulen = async (kim = 'muf') => (await db.audit.findMany({ where: gorulebilirDenetim(await u(kim)), orderBy: { id: 'asc' }, select: { id: true } })).map(d => d.id);

    beforeAll(async () => {
        ({ db, kapat } = await geciciVeritabani('beyan'));
        await yetkileriEsitle(db);
        for (const [id, name, parentId] of [['gm', 'Genel Müdürlük', null], ['satg', 'Satış GMY', 'gm'], ['kad', 'Kadıköy Şubesi', 'satg'], ['usk', 'Üsküdar Şubesi', 'satg'], ['bt', 'Bilgi Teknolojileri', 'gm']] as const) await db.orgUnit.create({ data: { id, code: id, name, type: 'Birim', parentId } });
        for (const [id, rol] of [['muf', ROL.MUFETTIS], ['muf2', ROL.MUFETTIS], ['mudur', ROL.TEFTIS_MUDURU], ['it', ROL.SISTEM_YONETICISI]]) await db.user.create({ data: { id, username: id, displayName: id, title: 'Ünvan', roles: { create: { role: { connect: { code: rol } } } } } });
        for (const [id, department] of [['d-bt', 'Bilgi Teknolojileri'], ['d-kad', 'Kadıköy Şubesi'], ['d-sat', 'Satış GMY'], ['d-usk', 'Üsküdar Şubesi']]) {
            await db.audit.create({ data: { id, title: id, type: 'Süreç Denetimi', status: 'Sahada', startDate: '2026-01-05', department, teamMembers: { create: [{ userId: 'muf', rol: 'EKIP_UYESI' }] } } });
            await db.finding.create({ data: { id: `b-${id}`, auditId: id, title: 'x', risk: 'Orta', status: 'Taslak', department } });
        }
        const bildirim = new NotificationService(db); jest.spyOn((bildirim as any).logger, 'warn').mockImplementation();
        servis = new IndependenceService(db, kayit, imzalar = new ImzaService(db, giris, kayit, bildirim), bildirim);
    }, 60000);
    afterAll(() => kapat());
    beforeEach(async () => { await db.independenceDeclaration.deleteMany(); await db.notification.deleteMany(); jest.clearAllMocks(); });

    it('çatışmasız beyan şifreyle imzalanır ve hemen geçerli olur, ikincisi verilemez', async () => {
        await expect(ver({ sifre: 'yanlis' })).rejects.toThrow('Şifre hatalı');
        const { id, status } = await ver();
        expect(status).toBe(BEYAN.GECERLI);
        expect((await imzalar.aktif('BagimsizlikBeyani', id))?.imzalar[0]).toMatchObject({ ad: 'muf', unvan: 'Ünvan' });
        await expect(ver()).rejects.toThrow('Geçerli beyanınız var');
        expect((await db.independenceDeclaration.findMany()).map(b => b.year)).toEqual([YIL]);
    });
    it('verilen beyan, metin sonradan değişse de verildiği haliyle kalır', async () => {
        const wf = getActiveGovernanceConfig().workflow, eski = wf.yillikBeyanMetni;
        const { id } = await ver();
        wf.yillikBeyanMetni = 'Yeni metin';
        expect((await imzalar.aktif('BagimsizlikBeyani', id))!.icerik).toContain(eski.slice(0, 40));
        wf.yillikBeyanMetni = eski;
        expect((await servis.belge(id, await u('muf'))).icerik.subarray(0, 4).toString()).toBe('%PDF');
        await expect(servis.belge(id, await u('muf2'))).rejects.toThrow('Beyan bulunamadı');
    });
    it('çatışma yalnızca bildirilen birimle altındaki ve üstündeki birimlerin denetimlerini kapatır', async () => {
        await ver(); expect(await gorulen()).toEqual(['d-bt', 'd-kad', 'd-sat', 'd-usk']);
        const { id, status } = await catisma();
        expect(status).toBe(BEYAN.INCELEMEDE);
        expect(await gorulen()).toEqual(['d-bt', 'd-usk']);
        expect((await db.finding.findMany({ where: gorulebilirBulgu(await u('muf')), select: { id: true } })).map(b => b.id).sort()).toEqual(['b-d-bt', 'b-d-usk']);
        expect((await db.notification.findMany({ where: { userId: 'mudur' } }))[0].title).toBe('Çıkar çatışması bildirildi');
        expect((await servis.oku(id, await u('mudur'))).gorevler.map(g => g.id).sort()).toEqual(['d-kad', 'd-sat']);
        await karar(id, 'GOREV_ALABILIR');
        expect((await gorulen()).length).toBe(4);
    });
    it('çatışmalı kişi o birimin denetimine atanamaz, başka birimin denetimine atanır', async () => {
        await catisma();
        const engel = (birim: string) => new BagimsizlikService(db).engeller(['muf'], { tur: 'Süreç Denetimi', birim, birimId: null, baslangic: new Date(), bitis: null });
        expect((await engel('Kadıköy Şubesi')).get('muf')).toContain('çıkar çatışması bildirdi');
        expect((await engel('Bilgi Teknolojileri')).size).toBe(0);
    });
    it('yeni beyan eskisini silmez, eskisi yenilendi olarak kalır', async () => {
        const ilk = await ver(), ikinci = await catisma();
        expect(await durum(ilk.id)).toBe(BEYAN.YENILENDI);
        expect((await servis.oku(ikinci.id, await u('muf'))).onceki?.id).toBe(ilk.id);
        await expect(karar(ilk.id, 'GOREV_ALAMAZ')).rejects.toThrow('yerine yenisi verildi');
    });
    it('görev alamaz kararı temiz beyanla aşılamaz, yeni yılda da sürer', async () => {
        const { id } = await catisma(); await karar(id, 'GOREV_ALAMAZ');
        const temiz = await ver();
        expect(temiz.status).toBe(BEYAN.INCELEMEDE);
        expect(await gorulen()).toEqual(['d-bt', 'd-usk']);
        await karar(temiz.id, 'GOREV_ALAMAZ');
        await db.independenceDeclaration.updateMany({ data: { year: YIL - 1 } });
        expect(await gorulen()).toEqual(['d-bt', 'd-usk']);
        const yeni = await ver();
        expect(yeni.status).toBe(BEYAN.INCELEMEDE);
        expect(await gorulen()).toEqual(['d-bt', 'd-usk']);
        await karar(yeni.id, 'GOREV_ALABILIR');
        expect((await gorulen()).length).toBe(4);
    });
    it('birimsiz, açıklamasız ya da ekibinde olmadığı denetim için beyan verilemez', async () => {
        await expect(catisma({ birimler: [] })).rejects.toThrow('birimi seçin');
        await expect(catisma({ aciklama: 'Kısa' })).rejects.toThrow('20 karakterle');
        await expect(catisma({ birimler: ['yok'] })).rejects.toThrow('bulunamadı');
        await expect(ver({ auditId: 'd-kad' }, 'muf2')).rejects.toThrow('Ekibinde olduğunuz');
    });
    it('denetim beyanında çatışma yalnızca o denetimi kapatır', async () => {
        await ver(); const { id } = await ver({ auditId: 'd-usk', hasOtherIssue: true, aciklama: ACIKLAMA });
        expect(await gorulen()).toEqual(['d-bt', 'd-kad', 'd-sat']);
        await karar(id, 'GOREV_ALAMAZ');
        expect((await ver({ auditId: 'd-usk' })).status).toBe(BEYAN.INCELEMEDE);
        expect((await ver({ auditId: 'd-bt' })).status).toBe(BEYAN.GECERLI);
    });
    it('müdürün çatışmasını başkası inceler, başkası yoksa sistem yöneticisi uyarılır', async () => {
        const { id } = await catisma({}, 'mudur');
        expect(await gorulen('mudur')).toEqual(['d-bt', 'd-usk']);
        await expect(karar(id, 'GOREV_ALABILIR')).rejects.toThrow('Kendi beyanınız');
        expect((await servis.oku(id, await u('mudur'))).inceleyenYok).toBe(true);
        expect((await db.notification.findMany({ where: { userId: 'it' } })).length).toBe(2);
    });
    it('kararın gerekçesi yazılır, kendiliğinden geçerli beyana karar verilmez', async () => {
        const temiz = await ver(); await expect(karar(temiz.id, 'GOREV_ALAMAZ')).rejects.toThrow('karar gerekmiyor');
        const { id } = await catisma();
        await expect(servis.karar(id, await u('mudur'), { karar: 'GOREV_ALABILIR' })).rejects.toThrow('gerekçesini');
        await karar(id, 'GOREV_ALABILIR'); await expect(karar(id, 'GOREV_ALABILIR')).rejects.toThrow('zaten verilmiş');
    });
    it('yönetici onayı istenirse temiz beyan onayda bekler, inceleyecek başka kimse yoksa beklemez', async () => {
        const wf = getActiveGovernanceConfig().workflow; wf.requireApprovalForCleanDeclaration = true;
        const b = await ver();
        expect([b.status, (await servis.yillikDurum(await u('muf'))).engel]).toEqual([BEYAN.ONAYDA, BEYAN.ONAYDA]);
        await servis.karar(b.id, await u('mudur'), { karar: 'GOREV_ALABILIR' });
        expect((await ver({}, 'mudur')).status).toBe(BEYAN.GECERLI);
        wf.requireApprovalForCleanDeclaration = false;
    });
    it('beyan vermeyenler arasında müdür de yer alır', async () => {
        await ver();
        expect((await servis.yilin(YIL)).vermeyenler.map(k => k.id).sort()).toEqual(['mudur', 'muf2']);
    });
    it('ekrandaki durum ve neden adları sunucudakiyle aynıdır', () => {
        const ekran = fs.readFileSync(path.join(__dirname, '../../../frontend/lib/beyan-api.ts'), 'utf8');
        for (const [ad, deger] of [...Object.entries(BEYAN), ...Object.entries(CATISMA_NEDENLERI)]) expect(ekran).toContain(`${ad}: '${deger}'`);
    });
});

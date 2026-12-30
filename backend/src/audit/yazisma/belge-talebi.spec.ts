import * as fs from 'fs';
import * as path from 'path';
import { geciciVeritabani } from '../../../test/gecici-veritabani';
import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { ROL } from '../../auth/permission-catalog';
import { yetkileriEsitle } from '../../auth/permission-sync';
import { DEFAULT_GOVERNANCE_CONFIG, setActiveGovernanceConfig } from '../../common/governance-config.types';
import { KanitService } from '../../common/kanit/kanit.service';
import type { PrismaService } from '../../common/prisma.service';
import { CommunicationService } from '../communication.service';
import { DENETIM } from '../denetim-durumu';
import { EvidenceService } from '../evidence.service';
import { denetimKanitlariniSil } from '../finding-cleanup';
import { FindingService } from '../finding.service';
import { acikTalepleriKapat, BELGE_TALEBI, VERILMEME_NEDENI } from './belge-talebi';
import { BelgeTalebiService } from './belge-talebi.service';
import { KanitAktarimiService } from './kanit-aktarimi.service';

const pdf = (ad = 'sirkuler.pdf') => ({ originalname: ad, buffer: Buffer.from('%PDF-1.4 belge'), size: 14 }) as Express.Multer.File;
const gun = (t: string) => new Date(`${t}T06:00:00Z`);

describe('Birimden belge talebi', () => {
    let db: PrismaService, kapat: () => Promise<void>, talepler: BelgeTalebiService, kanitlar: KanitService;
    const kayitlar = { createLog: jest.fn(), getHistoryOf: async () => new Map() } as any, dosyalar = path.resolve('uploads/evidence');
    const kisi = (rol: string, id: string) => rolKullanicisi(rol, { id, displayName: id }) as any;
    const mufettis = kisi(ROL.MUFETTIS, 'mufettis'), baska = kisi(ROL.MUFETTIS, 'baska');
    const burak = { id: 'burak', ad: 'burak', birimler: ['Operasyon'] }, sema = { id: 'sema', ad: 'sema', birimler: ['Operasyon'] }, hazine = { id: 'hazine', ad: 'hazine', birimler: ['Hazine'] };
    const iste = async (ek: object = {}, auditId = 'd') => {
        await talepler.iste(auditId, { birim: 'Operasyon', sonTarih: '2027-01-13', belgeler: [{ ad: 'İmza sirküleri' }], ...ek }, mufettis);
        return db.belgeTalebi.findFirstOrThrow({ where: { auditId }, orderBy: { created_at: 'desc' } });
    };
    const oku = (id: string) => db.belgeTalebi.findUniqueOrThrow({ where: { id } });
    const bildirimler = (userId: string) => db.notification.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });

    beforeAll(async () => {
        jest.useFakeTimers({ now: gun('2027-01-04'), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'performance', 'hrtime'] });
        ({ db, kapat } = await geciciVeritabani('belge-talebi'));
        setActiveGovernanceConfig({ ...DEFAULT_GOVERNANCE_CONFIG, identity: { ...DEFAULT_GOVERNANCE_CONFIG.identity, emailDomains: ['kurum.com.tr'] } });
        await yetkileriEsitle(db);
        for (const b of ['Operasyon', 'Hazine', 'Boş Birim']) await db.orgUnit.create({ data: { code: b, name: b, type: 'MUDURLUK' } });
        for (const [id, department] of [['mufettis', null], ['baska', null], ['mudur', null], ['burak', 'Operasyon'], ['sema', 'Operasyon'], ['hazine', 'Hazine']] as const) {
            const role = department ? await db.role.findFirstOrThrow({ where: { code: ROL.BIRIM } }) : null;
            await db.user.create({ data: { id, username: id, displayName: id, department, email: `${id}@kurum.com.tr`, ...(role && { roles: { create: { roleId: role.id } } }) } });
        }
        for (const [id, ek] of [['d', {}], ['gizli', { isConfidential: true }], ['taslak', { status: DENETIM.TASLAK }], ['silinen', {}]] as const) {
            await db.audit.create({ data: { id, title: `${id} denetimi`, type: 'SUREC', status: DENETIM.SAHADA, startDate: '2027-01-01', teamMembers: { create: { userId: 'mufettis', rol: 'EKIP_UYESI' } }, ...ek } });
        }
        await db.finding.create({ data: { id: 'b', auditId: 'd', title: 'Yetki farkı', risk: 'Orta', status: 'Taslak' } });
        kanitlar = new KanitService(db, kayitlar, { create: jest.fn() } as any);
        await new EvidenceService(db, kanitlar, {} as any).onModuleInit();
        const aktarim = new KanitAktarimiService(db, new FindingService(db, kayitlar, {} as any, kanitlar, {} as any), {} as any);
        talepler = new BelgeTalebiService(db, new CommunicationService(db, kayitlar), kanitlar, aktarim, kayitlar);
    });
    afterEach(async () => { await db.notification.deleteMany(); await db.gidenEposta.deleteMany(); });
    afterAll(async () => {
        for (const k of await db.evidence.findMany()) fs.rmSync(path.join(dosyalar, k.dosyaId!), { force: true });
        jest.useRealTimers();
        setActiveGovernanceConfig(DEFAULT_GOVERNANCE_CONFIG);
        await kapat();
    });

    it('istenen belgeler birime tek bildirimle gider, başka birim görmez', async () => {
        await iste({ belgeler: [{ ad: 'İmza sirküleri' }, { ad: 'Kasa tutanakları', aciklama: 'Aralık ayı' }] });
        expect(await bildirimler('burak')).toEqual([expect.objectContaining({ title: 'Biriminizden belge isteniyor', description: expect.stringContaining('İmza sirküleri, Kasa tutanakları. Son gün: 13.01.2027'), link: '/portal/belge-talepleri' })]);
        expect(await bildirimler('hazine')).toHaveLength(0);
        expect(await talepler.biriminTalepleri(burak)).toHaveLength(2);
        expect(await talepler.biriminTalepleri(hazine)).toHaveLength(0);
        const id = (await db.belgeTalebi.findFirstOrThrow()).id;
        await expect(talepler.gonder(id, [pdf()], null, hazine)).rejects.toThrow('bulunamadı');
        await db.belgeTalebi.deleteMany();
    });

    it('görevli olmayan, taslak denetimde ve uygunsuz son günle istenemez', async () => {
        await expect(talepler.iste('d', { birim: 'Operasyon', sonTarih: '2027-01-13', belgeler: [{ ad: 'A' }] }, baska)).rejects.toThrow();
        await expect(iste({ sonTarih: '2027-01-03' })).rejects.toThrow('geçmiş');
        await expect(iste({ sonTarih: '2027-01-09' })).rejects.toThrow('iş günü');
        await expect(iste({ sonTarih: '2029-01-09' })).rejects.toThrow('bir yıl');
        await expect(iste({ birim: 'Boş Birim' })).rejects.toThrow('yanıt verebilecek kullanıcı yok');
        await expect(iste({ kisiId: 'hazine' })).rejects.toThrow('yanıt veremez');
    });

    it('birim gönderir, müfettiş gerekçeyle iade eder, birim yeniden gönderir, müfettiş kabul eder', async () => {
        const { id } = await iste();
        await expect(talepler.kabul('d', id, null, mufettis)).rejects.toThrow('yanıtladığı');
        await talepler.gonder(id, [pdf(), pdf('ek.pdf')], 'İkisi de günceldir.', burak);
        expect(await oku(id)).toMatchObject({ durum: BELGE_TALEBI.INCELENIYOR, gonderenId: 'burak' });
        expect(await bildirimler('mufettis')).toEqual([expect.objectContaining({ title: 'İstediğiniz belge geldi', link: `/audit/audits/d?tab=communications&talep=${id}` })]);
        await talepler.iade('d', id, { gerekce: 'Sirkülerin son sayfası eksik.', sonTarih: '2027-01-15' }, mufettis);
        expect((await talepler.biriminTalepleri(sema))[0]).toMatchObject({ durum: BELGE_TALEBI.BEKLENIYOR, iadeGerekcesi: 'Sirkülerin son sayfası eksik.', yanitlanir: true, gonderimNotu: null, dosyalar: [{ ad: 'sirkuler.pdf' }, { ad: 'ek.pdf' }] });
        await talepler.gonder(id, [pdf('tam.pdf')], null, sema);
        await expect(talepler.kabul('d', id, null, { ...mufettis, id: 'sema' })).rejects.toThrow();
        await talepler.kabul('d', id, 'Tamam', mufettis);
        const { items: [t] } = await talepler.liste('d', mufettis);
        expect(t).toMatchObject({ durum: BELGE_TALEBI.ALINDI, kararVeren: 'mufettis', dosyalar: [{ ad: 'sirkuler.pdf' }, { ad: 'ek.pdf' }, { ad: 'tam.pdf' }] });
        await expect(talepler.gonder(id, [pdf()], null, burak)).rejects.toThrow('artık yanıt beklemiyor');
        await expect(talepler.verilemiyor(id, 'YOK', 'Böyle bir belge yok.', burak)).rejects.toThrow('artık yanıt beklemiyor');
    });

    it('dosyayı birim yalnızca kendi talebinden indirir, müfettiş kanıt olarak bulguya ekler', async () => {
        const { id } = await db.belgeTalebi.findFirstOrThrow(), dosya = await db.evidence.findFirstOrThrow({ where: { kaynakId: id, ad: 'tam.pdf' } });
        expect((await talepler.birimDosyasi(id, dosya.id, burak)).ad).toBe('tam.pdf');
        await expect(talepler.birimDosyasi(id, dosya.id, hazine)).rejects.toThrow('bulunamadı');
        await expect(talepler.kanitYap('d', id, { dosyaId: dosya.id }, mufettis)).rejects.toThrow('seçin');
        await talepler.kanitYap('d', id, { dosyaId: dosya.id, bulguId: 'b' }, mufettis);
        expect(await db.evidence.findFirstOrThrow({ where: { kaynakTuru: 'BULGU', kaynakId: 'b' } })).toMatchObject({ kaynagi: 'Operasyon, sema', aciklama: 'İstenen belge: İmza sirküleri' });
    });

    it('verilemeyen belge müfettiş kabul edene kadar kapanmaz, kabul edilince alınamadı olur', async () => {
        const { id } = await iste();
        await talepler.verilemiyor(id, 'BULUNAMADI', 'Arşiv taşınırken kaybolmuş.', burak);
        expect(await oku(id)).toMatchObject({ durum: BELGE_TALEBI.INCELENIYOR, verilmemeNedeni: 'BULUNAMADI' });
        await talepler.kabul('d', id, null, mufettis);
        expect((await oku(id)).durum).toBe(BELGE_TALEBI.ALINAMADI);
        // Yanlışlıkla kapatılan talep yeniden birime döner.
        await talepler.iade('d', id, { gerekce: 'Noterden örneği istenebilir.', sonTarih: '2027-01-15' }, mufettis);
        expect(await oku(id)).toMatchObject({ durum: BELGE_TALEBI.BEKLENIYOR, verilmemeNedeni: null, kararVerenId: null });
    });

    it('gizli denetimin talebini yalnızca seçilen kişi görür ve denetimin adını göremez', async () => {
        await expect(iste({}, 'gizli')).rejects.toThrow('kişiyi seçin');
        const { id } = await iste({ kisiId: 'burak' }, 'gizli');
        expect(await bildirimler('sema')).toHaveLength(0);
        expect((await talepler.biriminTalepleri(burak)).find(t => t.id === id)).toMatchObject({ denetim: null });
        expect((await talepler.biriminTalepleri(sema)).some(t => t.id === id)).toBe(false);
        const epostalar = await db.gidenEposta.findMany();
        expect(epostalar).toHaveLength(1);
        expect(JSON.stringify(epostalar)).toContain('burak@kurum.com.tr');
        expect(JSON.stringify(epostalar)).not.toMatch(/gizli denetimi|sema@/);
    });

    it('son gün yaklaşınca ve geçince birime, geçince müfettişe bir kez hatırlatılır', async () => {
        await db.belgeTalebi.deleteMany();
        const { id } = await iste();
        await talepler.hatirlat(gun('2027-01-08'));
        await db.notification.deleteMany();
        await talepler.hatirlat(gun('2027-01-09')); // cumartesi
        expect(await bildirimler('burak')).toHaveLength(0);
        await talepler.hatirlat(gun('2027-01-12'));
        await talepler.hatirlat(gun('2027-01-12'));
        expect((await bildirimler('burak')).map(b => b.title)).toEqual(['İstenen belgenin son günü yaklaşıyor']);
        await talepler.hatirlat(gun('2027-01-14'));
        await talepler.hatirlat(gun('2027-01-15'));
        expect((await bildirimler('burak')).map(b => b.title)).toEqual(['İstenen belgenin son günü yaklaşıyor', 'İstenen belgenin son günü geçti']);
        expect((await bildirimler('mufettis')).map(b => b.title)).toEqual(['İstediğiniz belge gelmedi']);
        await talepler.duzenle('d', id, { ad: 'İmza sirküleri', sonTarih: '2027-01-20' }, mufettis);
        expect((await oku(id)).hatirlatmalar).toBeNull();
    });

    it('iptal edilen denetimin açık talepleri kapanır ve birim yanıt veremez', async () => {
        const acik = await db.belgeTalebi.findFirstOrThrow({ where: { auditId: 'd', durum: BELGE_TALEBI.BEKLENIYOR } });
        expect(await acikTalepleriKapat(db, 'd', 'mudur', 'Denetim iptal edildi.')).toBe(1);
        expect((await oku(acik.id)).durum).toBe(BELGE_TALEBI.GERI_CEKILDI);
        expect(await bildirimler('burak')).toEqual([expect.objectContaining({ title: 'Belge talebi geri çekildi' })]);
        await expect(talepler.gonder(acik.id, [pdf()], null, burak)).rejects.toThrow('artık yanıt beklemiyor');
    });

    it('denetim kalıcı silinirken birimin gönderdiği dosyalar da silinir', async () => {
        const { id } = await iste({}, 'silinen');
        await talepler.gonder(id, [pdf()], null, burak);
        const { dosyaId } = await db.evidence.findFirstOrThrow({ where: { kaynakId: id } });
        expect(await denetimKanitlariniSil(db as any, ['silinen'])).toContain(dosyaId);
        fs.rmSync(path.join(dosyalar, dosyaId!), { force: true });
    });

    it('ekrandaki durum ve nedenler sunucuyla aynıdır', () => {
        const ekran = fs.readFileSync(path.resolve('../frontend/lib/belge-talebi-api.ts'), 'utf8');
        for (const [kod, ad] of [...Object.entries(BELGE_TALEBI), ...Object.entries(VERILMEME_NEDENI)]) expect(ekran).toContain(`${kod}: '${ad}'`);
    });
});

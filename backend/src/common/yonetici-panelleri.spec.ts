import { buYil } from './tarih';
import { geciciVeritabani } from '../../test/gecici-veritabani';
import { RiskPaneliService } from '../alert-system/risk-paneli';
import { yetkileriEsitle } from '../auth/permission-sync';
import { ROL } from '../auth/permission-catalog';
import { EkipService } from '../ekip/ekip.service';
import { UyumPaneliService } from '../sanction/uyum-paneli';
import { VakaService } from '../sanction/vaka/vaka.service';
import { KontrolPaneliService } from '../control/panel';
import type { PrismaService } from './prisma.service';

let db: PrismaService, kapat: () => Promise<void>, ekip: EkipService;
const GUN = 86400000, yetkili = (...kodlar: string[]) => ({ id: 'yonetici', permissions: kodlar.map(k => ({ module: k.split(':')[0], action: k.split(':')[1] })) });
const uye = (id: string, rol: string, ek = {}) => db.user.create({ data: { id, username: id, displayName: id, passwordHash: 'x', roles: { create: { role: { connect: { code: rol } } } }, ...ek } as any });

beforeAll(async () => {
    ({ db, kapat } = await geciciVeritabani('yonetici-panelleri'));
    await yetkileriEsitle(db);
    ekip = new EkipService(db, null as any, null as any, null as any, null as any);
    await uye('riskci', ROL.RISK_UZMANI);
    await uye('ayrilan', ROL.RISK_UZMANI, { isActive: false });
    await uye('uyumcu', ROL.UYUM_UZMANI);
}, 60000);
afterAll(() => kapat());

describe('Risk Yönetimi yönetici paneli', () => {
    beforeAll(async () => {
        await db.senaryo.create({ data: { senaryo_kodu: 'BAZ', ad: 'Baz' } });
        await db.riskKpi.create({ data: { kpi_kodu: 'LYO', aciklama: 'Likidite yeterlilik oranı', birim: '%' } });
        const uyari = (id: string, durum: string, birimId: string | null, seviye = 'RED', ek = {}) => db.uyari.create({ data: { uyari_id: id, kpi_kodu: 'LYO', senaryo_kodu: 'BAZ', esik_deger: 100, gerceklesen_deger: 90, risk_seviyesi: seviye, durum, birimId, ...ek } as any });
        await uyari('u1', 'IN_ACTION', 'Hazine');
        await uyari('u2', 'ASSIGNED', 'Hazine', 'YELLOW');
        await uyari('u3', 'OPEN', null);
        await uyari('u4', 'CLOSED', 'Mali İşler', 'RED', { kapatanId: 'riskci', kapanisTarihi: new Date() });
        const aksiyon = (alertId: string, gun: number, durum = 'ACIK') => db.riskAction.create({ data: { alertId, aksiyonTanimi: `${gun} gün`, terminTarihi: new Date(Date.now() + gun * GUN), durum, olusturanId: 'riskci' } });
        await aksiyon('u1', -10);
        await aksiyon('u1', 10);
        await aksiyon('u1', -20, 'TAMAMLANDI');
        await aksiyon('u4', -30);
        const kabul = (id: string, gun: number, durum = 'KABUL') => db.riskKabulu.create({ data: { id, kaynak: 'TEFTIS', kayitId: id, konu: id, seviye: 'Orta', birim: 'Operasyon', durum, gerekce: 'x', onlem: 'x', bitisTarihi: new Date(Date.now() + gun * GUN), isteyenId: 'riskci', gorusVerenId: 'riskci', gorusTarihi: new Date() } });
        await kabul('yakin', 30);
        await kabul('uzak', 200);
        await kabul('bitti', 10, 'SONA_ERDI');
    });

    it('yalnızca süren kayıtları sayar, kapanmış uyarının aksiyonu gecikmiş görünmez', async () => {
        const p = await new RiskPaneliService(db, ekip).yonetici();
        expect(p.atanmamis).toBe(1);
        expect(p.geciken.map(a => a.aksiyonTanimi)).toEqual(['-10 gün']);
        expect(p.dolacakKabuller.map(k => k.id)).toEqual(['yakin']);
        expect(p.birimler).toEqual([{ ad: 'Hazine', uyari: 2, limitAsimi: 1, geciken: 1, kabul: 0 }, { ad: 'Operasyon', uyari: 0, limitAsimi: 0, geciken: 0, kabul: 2 }]);
        expect(p.ekip).toEqual([expect.objectContaining({ id: 'riskci', aksiyon: 2, kapatilan: 1, gorus: 3, egitimSaati: 0 })]);
    });
});

describe('MASAK Uyum yönetici paneli', () => {
    beforeAll(async () => {
        const vaka = (no: string, gun: number, sorumluId: string | null, durum = 'INCELEMEDE') => db.masakVaka.create({ data: { no, konu: no, durum, sorumluId, supheTarihi: new Date(Date.now() - gun * GUN) } });
        await vaka('V1', 1, null);
        await vaka('V2', 60, 'uyumcu');
        await vaka('V3', 90, 'uyumcu', 'BILDIRILDI');
    });
    const servis = () => new UyumPaneliService(db, ekip, new VakaService(db, null as any, null as any, null as any, null as any));

    it('süresi en çok geçen vaka önce gelir, bildirilen vaka sayılmaz', async () => {
        const p = await servis().yonetici(yetkili('SANCTION:MATCH_APPROVE', 'SANCTION:CASE_DECIDE'));
        expect(p.vakalar!.map(v => [v.no, v.sorumlu, v.sure.durum])).toEqual([['V2', 'uyumcu', 'GECIKTI'], ['V1', null, 'NORMAL']]);
        expect(p.sahipsiz.vaka).toBe(1);
        expect(p.ekip).toEqual([expect.objectContaining({ id: 'uyumcu', vaka: 1, geciken: 1, inceleme: 0, eslesme: 0 })]);
    });

    it('şüpheli işlemleri göremeyen yöneticiye sayısı da dönmez', async () => {
        const p = await servis().yonetici(yetkili('SANCTION:MATCH_APPROVE'));
        expect(p.vakalar).toBeNull();
        expect(p.sahipsiz.vaka).toBe(0);
        expect(p.ekip[0]).toMatchObject({ vaka: null, geciken: null });
    });
});

describe('İç Kontrol yönetici paneli', () => {
    it('kapanmış eksikliğin aksiyonunu ve pasif kontrolün testini gecikmiş saymaz', async () => {
        const gecmis = new Date(Date.now() - 10 * GUN);
        const kontrol = (code: string, status: string, sonrakiTest: Date) => db.controlItem.create({ data: { code, title: code, department: 'Operasyon', status, sonrakiTest } });
        const k = await kontrol('KNT-1', 'Aktif', gecmis);
        await kontrol('KNT-2', 'Pasif', gecmis);
        await kontrol('KNT-3', 'Aktif', new Date(Date.now() + 10 * GUN));
        const eksiklik = (code: string, status: string) => db.controlDeficiency.create({
            data: { code, title: code, description: code, severity: 'Orta', status, responsibleUnit: 'Operasyon', controlId: k.id, createdById: 'riskci', aksiyonlar: { create: { aksiyonTanimi: code, terminTarihi: gecmis, olusturanId: 'riskci' } } },
        });
        await eksiklik('EKS-1', 'AKSIYONDA');
        await eksiklik('EKS-2', 'KAPATILDI');
        const p = await new KontrolPaneliService(db, ekip).yonetici(buYil());
        expect(p.geciken.map(a => a.kod)).toEqual(['EKS-1']);
        expect(p.testiGeciken.map(x => x.code)).toEqual(['KNT-1']);
    });
});

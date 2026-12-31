import { yili } from '../../common/tarih';
import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { ROL } from '../../auth/permission-catalog';
import { KontrolPaneliService } from '../../control/panel';
import { gorulebilirBulgu, gorulebilirDenetim } from '../audit-access.util';
import { BULGU } from '../finding-workflow';
import { PanelService } from './panel.service';

/** Boş veritabanı gibi davranır, sorguları kaydeder. */
function bosVeri(yanitlar: Record<string, unknown> = {}) {
    const cagrilar: { tablo: string; is: string; where: any }[] = [];
    const bos: Record<string, unknown> = { count: 0, findMany: [], groupBy: [], aggregate: { _min: {} } };
    const prisma: any = new Proxy({}, {
        get: (_, tablo: string) => new Proxy({}, {
            get: (__, is: string) => async (a: any) => { cagrilar.push({ tablo, is, where: a?.where }); return yanitlar[`${tablo}.${is}`] ?? bos[is]; },
        }),
    });
    return { prisma, cagrilar };
}
const icerir = (where: any, parca: any): boolean => {
    const aranan = JSON.stringify(parca);
    return JSON.stringify(where).includes(aranan.startsWith('{') ? aranan.slice(1, -1) : aranan);
};
const muf = { ...rolKullanicisi(ROL.MUFETTIS), id: 'muf' }, mudur = { ...rolKullanicisi(ROL.TEFTIS_MUDURU), id: 'mdr' };
const ekip: any = { onayBekleyenler: async () => [], liste: async () => [{ id: 'muf', isActive: true }, { id: 'eski', isActive: false }] };

const imza: any = { bekleyenler: async () => [] };

describe('Denetim ana paneli', () => {
    it('müfettişin panelindeki her bulgu ve denetim sorgusu görebildiği kayıtlarla sınırlı', async () => {
        const { prisma, cagrilar } = bosVeri();
        await new PanelService(prisma, ekip, imza).panel(muf);
        const bulgular = cagrilar.filter(c => c.tablo === 'finding'), denetimler = cagrilar.filter(c => c.tablo === 'audit');
        expect(bulgular.length).toBeGreaterThan(5);
        expect(denetimler.length).toBeGreaterThan(3);
        for (const c of bulgular) expect(icerir(c.where, gorulebilirBulgu(muf))).toBe(true);
        for (const c of denetimler) expect(icerir(c.where, gorulebilirDenetim(muf))).toBe(true);
    });

    it('işlem kayıtları yalnızca bu yetkisi olana okunur', async () => {
        const [a, b] = [bosVeri(), bosVeri()];
        expect((await new PanelService(a.prisma, ekip, imza).panel(muf)).islemler).toBeNull();
        expect(a.cagrilar.some(c => c.tablo === 'auditLog')).toBe(false);
        expect((await new PanelService(b.prisma, ekip, imza).panel(mudur)).islemler).toEqual([]);
    });

    it('kişinin kendi hazırladığı bulgu onayına düşmez; gözetimden geçirdiği bulguyu müdür olarak onaylayamaz', async () => {
        const { prisma, cagrilar } = bosVeri();
        await new PanelService(prisma, ekip, imza).panel(mudur);
        const onay = cagrilar.find(c => c.tablo === 'finding' && c.is === 'findMany' && icerir(c.where, { status: BULGU.MUDURDE }))!;
        for (const alan of ['createdById', 'submittedById', 'assignedUserId', 'supervisorId']) expect(icerir(onay.where, { OR: [{ [alan]: null }, { [alan]: { not: 'mdr' } }] })).toBe(true);
    });

    it('kayıt yokken oranlar ve ortalama süre uydurulmaz', async () => {
        const p = await new PanelService(bosVeri().prisma, ekip, imza).panel(muf);
        expect(p.gostergeler).toMatchObject({ denetim: 0, bulgu: 0, ortalamaSure: null, risk: { Kritik: 0, Yüksek: 0, Orta: 0, Düşük: 0 } });
        expect(p.aylik).toHaveLength(12);
        expect(p.yillar).toEqual([yili(new Date())]);
    });

    it('silme talepleri yalnızca silme onayı yetkisi olana, ekip yalnızca aktif üyelerle gelir', async () => {
        const { prisma, cagrilar } = bosVeri();
        await new PanelService(prisma, ekip, imza).yonetici(muf);
        expect(cagrilar.some(c => icerir(c.where, { status: BULGU.SILME_ONAYINDA }) && c.is === 'findMany')).toBe(false);
        expect(cagrilar.find(c => c.tablo === 'user')!.where).toEqual({ id: { in: ['muf'] } });
    });
});

describe('İç kontrol ana paneli', () => {
    it('sonuçları onaylı testlerden sayar, boş önem düzeyini sıfır verir', async () => {
        const { prisma } = bosVeri({
            'controlTest.groupBy': [{ result: 'ETKIN', _count: 3 }, { result: 'ETKIN_DEGIL', _count: 3 }],
            'controlDeficiency.groupBy': [{ severity: 'Yüksek', _count: 4 }],
        });
        const p = await new KontrolPaneliService(prisma, ekip).panel(2026);
        expect(p.gostergeler).toMatchObject({ test: 6, etkin: 3, risk: { Kritik: 0, Yüksek: 4, Orta: 0, Düşük: 0 } });
    });
});

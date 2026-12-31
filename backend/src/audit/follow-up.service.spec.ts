import { bugunYaz, gunBaslangici } from '../common/tarih';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { gecikmis, yaklasan } from '../common/aksiyon';
import { aksiyonPlaniYaz } from './finding-action';
import { FollowUpService } from './follow-up.service';

const GOZETIM = rolKullanicisi(ROL.GOZETIM, { id: 'gozetim' });

describe('bulgu aksiyonlarının takibi', () => {
    let prisma: any; let servis: FollowUpService;
    const akis = { kendiliginden: jest.fn() };
    const aksiyon = (ek = {}, durum = 'Takip Ediliyor') => ({ id: 'x1', findingId: 'f1', aksiyonTanimi: 'Form güncellenecek', durum: 'KANIT_BEKLENIYOR', olusturanId: 'birim', finding: { status: durum }, ...ek });
    beforeEach(() => {
        jest.clearAllMocks();
        prisma = {
            findingAction: {
                findUnique: jest.fn().mockResolvedValue(aksiyon()), findFirst: jest.fn().mockResolvedValue(aksiyon()), findMany: jest.fn().mockResolvedValue([]),
                update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }), count: jest.fn(({ where }) => Promise.resolve(where.durum === 'TAMAMLANDI' ? 1 : 0)), deleteMany: jest.fn(), createMany: jest.fn(),
            },
            evidence: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]) },
        };
        servis = new FollowUpService(prisma, { createLog: jest.fn() } as any, akis as any);
    });

    it('son aksiyon da tamamlanınca bulgu kapanmaz, doğrulamaya geçer', async () => {
        await servis.kanitKarari('x1', true, 'form.pdf');
        expect(prisma.findingAction.update.mock.calls[0][0].data.durum).toBe('TAMAMLANDI');
        expect(akis.kendiliginden).toHaveBeenCalledWith('f1', ['Takip Ediliyor', 'Tarihi Geçmiş'], 'Doğrulama Bekliyor', expect.any(String));
    });

    it('hiç aksiyonu tamamlanmayan bulgu, son aksiyon yapılmadan kapatılınca doğrulamaya geçmez', async () => {
        prisma.findingAction.count.mockResolvedValue(0);
        await servis.durumDegistir('x1', { durum: 'KAPATILDI', aciklama: 'Aynı aksiyon iki kez girilmiş.' }, GOZETIM);
        expect(prisma.findingAction.updateMany.mock.calls[0][0].data.durum).toBe('KAPATILDI');
        expect(akis.kendiliginden).not.toHaveBeenCalled();
    });

    it('aksiyon gerekçeyle düzeltilir; termin bulgununkini aşamaz, geçmiş bir güne çekilemez', async () => {
        const gun = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
        const eski = { terminTarihi: new Date(gun(-3)), sorumlu: null };
        prisma.findingAction.findFirst.mockResolvedValue(aksiyon({ ...eski, finding: { status: 'Takip Ediliyor', dueDate: new Date(gun(10)) } }));
        const dto = (termin: string, tanim = 'Form yenilenecek') => ({ tanim, termin, gerekce: 'Yanlış tarih girilmişti.' });
        await expect(servis.duzelt('x1', dto(gun(20)), GOZETIM)).rejects.toThrow('süresi uzatılır');
        await expect(servis.duzelt('x1', dto(gun(-1)), GOZETIM)).rejects.toThrow('Geçmiş bir tarih seçilemez.');
        await expect(servis.duzelt('x1', dto(gun(-3), 'Form güncellenecek'), GOZETIM)).rejects.toThrow('değişiklik yapılmadı');
        await servis.duzelt('x1', dto(gun(-3)), GOZETIM);
        expect(prisma.findingAction.updateMany.mock.calls[0][0].data).toEqual({ aksiyonTanimi: 'Form yenilenecek', terminTarihi: new Date(gun(-3)), sorumlu: null });
    });

    it('karar bekleyen başka belge varken aksiyon, açık aksiyon varken bulgu ilerlemez', async () => {
        prisma.evidence.count.mockResolvedValue(1);
        await servis.kanitKarari('x1', true, 'form.pdf');
        expect(prisma.findingAction.update).not.toHaveBeenCalled();
        prisma.evidence.count.mockResolvedValue(0);
        prisma.findingAction.count.mockResolvedValue(1);
        await servis.kanitKarari('x1', true, 'form.pdf');
        expect(akis.kendiliginden).not.toHaveBeenCalled();
    });

    it('belge reddedilince aksiyon açılır, doğrulamadaki bulgu takibe döner; sonuçlanmış bulguya dokunulmaz', async () => {
        await servis.kanitKarari('x1', false, 'form.pdf');
        expect(prisma.findingAction.update.mock.calls[0][0].data).toEqual({ durum: 'ACIK', tamamlanmaTarihi: null });
        expect(akis.kendiliginden).toHaveBeenCalledWith('f1', ['Doğrulama Bekliyor'], 'Takip Ediliyor', expect.any(String));
        jest.clearAllMocks();
        prisma.findingAction.findUnique.mockResolvedValue(aksiyon({}, 'Tamamlandı'));
        await servis.kanitKarari('x1', false, 'form.pdf');
        expect(prisma.findingAction.update).not.toHaveBeenCalled();
    });

    it('belge dışı karar: bekleyen belge, kendi aksiyonu ve sonuçlanmış bulgu engeldir', async () => {
        const tamam = { durum: 'TAMAMLANDI', aciklama: 'Yerinde görüldü.' };
        prisma.evidence.count.mockResolvedValue(1);
        await expect(servis.durumDegistir('x1', tamam, GOZETIM)).rejects.toThrow('incelenmeyi bekleyen');
        prisma.evidence.count.mockResolvedValue(0);
        prisma.findingAction.findFirst.mockResolvedValue(aksiyon({ olusturanId: 'gozetim' }));
        await expect(servis.durumDegistir('x1', tamam, GOZETIM)).rejects.toThrow('Kendi bildirdiğiniz');
        prisma.findingAction.findFirst.mockResolvedValue(aksiyon({}, 'Risk Kabul Edildi'));
        await expect(servis.durumDegistir('x1', tamam, GOZETIM)).rejects.toThrow('Sonuçlanan');
        prisma.findingAction.findFirst.mockResolvedValue(null);
        await expect(servis.durumDegistir('x1', tamam, GOZETIM)).rejects.toMatchObject({ status: 404 });
        expect(prisma.findingAction.updateMany).not.toHaveBeenCalled();
    });

    it('termin günü dolmadan gecikme sayılmaz; geciken ile yaklaşan çakışmaz', () => {
        const bugun = gunBaslangici(bugunYaz());
        expect((gecikmis().terminTarihi as any).lt).toEqual(bugun);
        expect((yaklasan().terminTarihi as any).gte).toEqual(bugun);
    });

    it('yeni plan, işlem görmemiş aksiyonların yerini alır; belgesi olan aksiyon silinmez, kapanır', async () => {
        prisma.findingAction.findMany.mockResolvedValue([{ id: 'eski' }, { id: 'belgeli' }]);
        prisma.evidence.findMany.mockResolvedValue([{ kaynakId: 'belgeli' }]);
        await aksiyonPlaniYaz(prisma, 'f1', [{ tanim: 'Yeni', termin: new Date('2027-01-20'), sorumlu: ' ' }], 'birim');
        expect(prisma.findingAction.deleteMany.mock.calls[0][0].where.id.in).toEqual(['eski']);
        expect(prisma.findingAction.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: { in: ['belgeli'] } }, data: { durum: 'KAPATILDI' } });
        expect(prisma.findingAction.createMany.mock.calls[0][0].data[0]).toMatchObject({ aksiyonTanimi: 'Yeni', sorumlu: null, olusturanId: 'birim' });
    });

    it('aksiyon kararını rolü Müfettiş olsa da denetimin gözetim sorumlusu verir, gözetimde olmayan müfettiş veremez', async () => {
        const mufettis = rolKullanicisi(ROL.MUFETTIS, { id: 'm1' });
        const karar = { durum: 'TAMAMLANDI', aciklama: 'Yerinde görüldü' } as any;
        await expect(servis.durumDegistir('x1', karar, mufettis)).rejects.toThrow('gözetim sorumlusu');
        prisma.findingAction.findMany.mockResolvedValue([{ id: 'x1' }]);
        await expect(servis.durumDegistir('x1', karar, mufettis)).resolves.toEqual({ success: true });
        expect(JSON.stringify(prisma.findingAction.findMany.mock.calls[0][0].where)).toContain('"rol":"GOZETIM"');
    });
});

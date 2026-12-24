import { SanctionCronService } from './sanction-cron.service';

describe('Günlük yaptırım taraması', () => {
    const kur = (kayitSayisi: number) => {
        const yaptirim = {
            getLists: jest.fn().mockResolvedValue([
                { kod: 'UN_SECURITY_COUNCIL', ad: 'BM Listesi', durum: 'AKTIF', kayitSayisi },
                { kod: 'INTERNAL_BLACK_LIST', ad: 'Kurum İçi Liste', durum: 'AKTIF', kayitSayisi: 0 },
            ]),
            screenAllPortfolios: jest.fn().mockResolvedValue({ tarananKayitSayisi: 5, eslesmeSayisi: 0 }),
        };
        const bildirim = { notifyByPermission: jest.fn() };
        const masak = { scanForSuspiciousTransactions: jest.fn().mockRejectedValue(new Error('x')), taramaHatasiniBildir: jest.fn() };
        return { yaptirim, bildirim, masak, gorev: new SanctionCronService(yaptirim as any, bildirim as any, masak as any) };
    };

    it('boş resmî liste varsa adıyla uyarır', async () => {
        const { bildirim, gorev } = kur(0);
        await gorev.handleDailySanctionCron();
        expect(bildirim.notifyByPermission).toHaveBeenCalledWith('SANCTION:LIST_UPDATE', expect.objectContaining({ description: expect.stringContaining('BM Listesi') }));
    });

    it('resmî listeler doluysa uyarmaz ve taramayı yapar', async () => {
        const { yaptirim, bildirim, masak, gorev } = kur(10);
        await gorev.handleDailySanctionCron();
        expect(bildirim.notifyByPermission).not.toHaveBeenCalled();
        expect(yaptirim.screenAllPortfolios).toHaveBeenCalledTimes(1);
        expect(masak.taramaHatasiniBildir).toHaveBeenCalledTimes(1);
    });
});

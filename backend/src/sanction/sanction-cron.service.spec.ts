import { SanctionCronService } from './sanction-cron.service';

describe('Günlük yaptırım taraması', () => {
    const kur = (durum: string) => {
        const listeler = { otomatikAl: jest.fn().mockRejectedValue(new Error('x')), listeler: jest.fn().mockResolvedValue([{ ad: 'BM Listesi', durum, aktif: true, resmi: true }, { ad: 'Kurum İçi Liste', durum: 'GUNCEL', aktif: true, resmi: false }]) };
        const tarama = { tara: jest.fn().mockResolvedValue({}) };
        const bildirim = { notifyByPermission: jest.fn() };
        const masak = { tara: jest.fn().mockRejectedValue(new Error('x')), taramaHatasiniBildir: jest.fn() };
        return { tarama, bildirim, masak, gorev: new SanctionCronService(listeler as any, tarama as any, bildirim as any, masak as any, { puanlariYenile: jest.fn() } as any) };
    };

    it.each([['YUKLENMEDI', 'Yüklenmemiş yaptırım listesi var'], ['ESKI', 'Yaptırım listesi yenilenmedi']])('%s liste adıyla bildirilir', async (durum, title) => {
        const { bildirim, gorev } = kur(durum);
        await gorev.gunlukTarama();
        expect(bildirim.notifyByPermission).toHaveBeenCalledWith('SANCTION:LIST_UPDATE', expect.objectContaining({ title, description: expect.stringContaining('BM Listesi') }));
    });

    it('bir adım yapılamasa da ötekiler çalışır', async () => {
        const { tarama, bildirim, masak, gorev } = kur('GUNCEL');
        await gorev.gunlukTarama();
        expect(bildirim.notifyByPermission).not.toHaveBeenCalled();
        expect(masak.taramaHatasiniBildir).toHaveBeenCalledTimes(1);
        expect(tarama.tara).toHaveBeenCalledTimes(1);
    });

    it('tarama yapılamazsa haber verilir', async () => {
        const { tarama, bildirim, gorev } = kur('GUNCEL');
        tarama.tara.mockRejectedValue(new Error('x'));
        await gorev.gunlukTarama();
        expect(bildirim.notifyByPermission).toHaveBeenCalledWith('SANCTION:SCREEN', expect.objectContaining({ title: 'Günlük yaptırım taraması yapılamadı' }));
    });
});

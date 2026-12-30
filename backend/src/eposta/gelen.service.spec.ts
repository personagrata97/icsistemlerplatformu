import { EventEmitter2 } from '@nestjs/event-emitter';
import { simpleParser } from 'mailparser';
import { cozumle, ETIK_EPOSTA, GelenEpostaService } from './gelen.service';
import { microsoftOturumuKapat } from './microsoft365';

const KUTU = 'etik@kurum.com';
const ileti = (n: number, ek = '') => `From: Ali Can <ali${n}@dis.com>\r\nSubject: Ihbar ${n}\r\nMessage-ID: <m${n}@dis>\r\n${ek}\r\nKasada acik var.`;

describe('Etik Hat posta kutusu (Microsoft 365)', () => {
    const eski = { ...process.env }, gercekFetch = global.fetch;
    let kutu: { id: string; ham: string; okundu: boolean }[], kesik: boolean, servis: GelenEpostaService, olaylar: EventEmitter2, haberler: any[];
    const kayit = jest.fn();
    beforeEach(() => {
        Object.assign(process.env, { ETHICS_EMAIL_HOST: '', ETHICS_EMAIL_USER: KUTU, M365_TENANT_ID: 'k', M365_CLIENT_ID: 'c', M365_CLIENT_SECRET: 's' });
        [kutu, kesik, haberler] = [[], false, []];
        microsoftOturumuKapat();
        global.fetch = jest.fn(async (adres: string, ayar: any = {}) => {
            const u = String(adres), yanit = (govde: any, status = 200) => new Response(typeof govde === 'string' ? govde : JSON.stringify(govde), { status });
            if (kesik) throw new Error('bağlantı yok');
            if (u.includes('/oauth2/')) return yanit({ access_token: 'j', expires_in: 3600 });
            expect(u).toContain(`/users/${encodeURIComponent(KUTU)}/`);
            if (u.includes('mailFolders/inbox')) return yanit({ value: kutu.filter(i => !i.okundu).map(({ id }) => ({ id })) });
            const i = kutu.find(x => u.includes(`/messages/${x.id}`))!;
            if (ayar.method === 'PATCH') { i.okundu = true; return yanit({}); }
            return yanit(i.ham);
        }) as any;
        olaylar = new EventEmitter2();
        kayit.mockReset().mockResolvedValue(true);
        olaylar.on(ETIK_EPOSTA, kayit);
        servis = new GelenEpostaService(olaylar, { notifyByPermission: jest.fn(async (yetki: string, b: any) => { haberler.push([yetki, b.title]); }) } as any);
        for (const s of ['error', 'log']) jest.spyOn((servis as any).logger, s as any).mockImplementation();
    });
    afterAll(() => { process.env = eski; global.fetch = gercekFetch; jest.useRealTimers(); });
    const koy = (n: number, ek = '') => kutu.push({ id: `i${n}`, ham: ileti(n, ek), okundu: false });

    it('ileti kayda alınınca okundu işaretlenir ve ikinci kez okunmaz', async () => {
        koy(1);
        await servis.oku(); await servis.oku();
        expect(kayit).toHaveBeenCalledTimes(1);
        expect(kayit.mock.calls[0][0]).toMatchObject({ kimlik: '<m1@dis>', kimden: 'ali1@dis.com', ad: 'Ali Can', konu: 'Ihbar 1', metin: 'Kasada acik var.' });
        expect(kutu[0].okundu).toBe(true);
        expect(servis.durum()).toMatchObject({ yontem: 'MICROSOFT365', hata: null, bekleyen: 0, sonOkuma: expect.any(Date) });
    });

    it('kaydedilemeyen ileti okunmamış kalır, ötekileri durdurmaz, bir kez haber verilir ve yeniden denenir', async () => {
        koy(1); koy(2);
        kayit.mockImplementation(async (g: any) => g.kimlik !== '<m1@dis>');
        await servis.oku(); await servis.oku();
        expect(kutu.map(i => i.okundu)).toEqual([false, true]);
        expect(haberler).toEqual([['ETHICS:ASSIGN', 'E-postayla gelen etik bildirim kaydedilemedi']]);
        expect(servis.durum().bekleyen).toBe(1);
        kayit.mockResolvedValue(true);
        await servis.oku();
        expect([kutu[0].okundu, servis.durum().bekleyen]).toEqual([true, 0]);
    });

    it('dinleyen kimse yoksa ileti kaybolmaz', async () => {
        koy(1); olaylar.removeAllListeners();
        await servis.oku();
        expect(kutu[0].okundu).toBe(false);
    });

    it('otomatik yanıt kayda alınmadan okundu işaretlenir', async () => {
        koy(1, 'Auto-Submitted: auto-replied\r\n');
        await servis.oku();
        expect(kayit).not.toHaveBeenCalled();
        expect(kutu[0].okundu).toBe(true);
    });

    it('kutuya bir saat ulaşılamazsa etik yetkilileri ve sistem yöneticisi bir kez haber alır', async () => {
        jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'], now: new Date('2026-03-02T09:00:00Z') });
        kesik = true;
        await servis.oku();
        expect([haberler.length, servis.durum().hata]).toEqual([0, 'bağlantı yok']);
        for (const dakika of [59, 2, 60]) { jest.setSystemTime(Date.now() + dakika * 60000); await servis.oku(); }
        expect(haberler.map(h => h[0])).toEqual(['ETHICS:ASSIGN', 'ADMIN:PARAM_EDIT']);
        kesik = false; koy(1);
        await servis.oku();
        expect([kutu[0].okundu, servis.durum().hata]).toEqual([true, null]);
        jest.useRealTimers();
    });
});

describe('Gelen iletinin çözümü', () => {
    const coz = async (ham: string) => cozumle(await simpleParser(ham), KUTU, Buffer.from(ham));
    it('kendi gönderdiği, teslim edilemedi ve yanıtlanmaz adresli iletiler bildirim sayılmaz', async () => {
        for (const kimden of [KUTU, 'MAILER-DAEMON@dis.com', 'no-reply@dis.com']) expect(await coz(`From: ${kimden}\r\nSubject: x\r\n\r\nx`)).toBeNull();
    });
    it('yalnız biçimli yazılmış ve eki olan iletinin metni boş kalmaz', async () => {
        const g = await coz('From: a@dis.com\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=s\r\n\r\n--s\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p>Kasada açık var.</p>\r\n--s\r\nContent-Type: application/pdf; name=a.pdf\r\nContent-Disposition: attachment; filename=a.pdf\r\n\r\npdf\r\n--s--\r\n');
        expect([g!.metin, g!.ekler.map(e => e.ad)]).toEqual(['Kasada açık var.', ['a.pdf']]);
    });
    it('yanıtladığı iletiler okunur, kimliksiz ileti içeriğiyle tanınır', async () => {
        expect((await coz(ileti(1, 'In-Reply-To: <a@k>\r\nReferences: <a@k> <b@k>\r\n')))!.yanitladigi).toEqual(expect.arrayContaining(['<a@k>', '<b@k>']));
        const kimliksiz = ileti(1).replace('Message-ID: <m1@dis>\r\n', '');
        expect((await coz(kimliksiz))!.kimlik).toMatch(/^ozet:/);
        expect((await coz(kimliksiz))!.kimlik).toBe((await coz(kimliksiz))!.kimlik);
    });
});

import { Controller, Get, INestApplication, Post, Req } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../common/prisma.service';
import { Public } from './decorators/public.decorator';
import { SessionGuard } from './guards/session.guard';
import { OTURUM } from './session-policy';
import { SessionService } from './session.service';

@Controller('deneme')
class DenemeController {
    @Public() @Get('acik') acik() { return 'ok'; }
    @Get('ben') ben(@Req() req: any) { return req.user; }
    @Post('yaz') yaz() { return 'ok'; }
}

describe('sunucu oturumu', () => {
    let app: INestApplication; let kok: string; let oturumlar: any[]; let user: any; let servis: SessionService;
    const uyar = (o: any, where: any): boolean => Object.entries(where).every(([k, v]: any) =>
        k === 'OR' ? v.some((x: any) => uyar(o, x)) : v?.in ? v.in.includes(o[k]) : v?.lt ? o[k] < v.lt : o[k] === v);
    const userSession = {
        create: async ({ data }: any) => { oturumlar.push({ id: `o${Math.random()}`, lastSeenAt: new Date(), ...data }); },
        findUnique: async ({ where }: any) => { const o = oturumlar.find(x => uyar(x, where)); return o ? { ...o, user } : null; },
        findMany: async ({ where }: any) => oturumlar.filter(o => uyar(o, where)).sort((a, b) => b.lastSeenAt - a.lastSeenAt),
        updateMany: async ({ where, data }: any) => { oturumlar.filter(o => uyar(o, where)).forEach(o => Object.assign(o, data)); },
        deleteMany: async ({ where }: any) => { oturumlar = oturumlar.filter(o => !uyar(o, where)); },
    };
    beforeEach(async () => {
        oturumlar = [];
        user = { id: 'u1', username: 'ayse', displayName: 'Ayşe', isActive: true, isDeleted: false, passwordHash: 'gizli', roles: [], sorumluBirimler: [], vekilBirimler: [] };
        const m = await Test.createTestingModule({
            controllers: [DenemeController],
            providers: [SessionService, { provide: PrismaService, useValue: { userSession } }, { provide: APP_GUARD, useClass: SessionGuard }],
        }).compile();
        app = m.createNestApplication();
        await app.listen(0, '127.0.0.1');
        kok = `http://127.0.0.1:${app.getHttpServer().address().port}/deneme`;
        servis = m.get(SessionService);
    });
    afterEach(() => app.close());
    const iste = (yol: string, anahtar?: string, method = 'GET', headers = {}) =>
        fetch(`${kok}/${yol}`, { method, headers: { ...(anahtar && { cookie: `baska=1; pharos_oturum=${anahtar}` }), ...headers } });
    const geriAl = (dakika: number) => { oturumlar[0].lastSeenAt = new Date(Date.now() - dakika * 60_000); };

    it('açık uç dışında oturum ister; veritabanında anahtarın kendisi durmaz', async () => {
        expect((await iste('acik')).status).toBe(200);
        expect((await iste('ben')).status).toBe(401);
        const anahtar = await servis.ac('u1');
        expect(JSON.stringify(oturumlar)).not.toContain(anahtar);
        const yanit = await iste('ben', anahtar);
        expect(yanit.status).toBe(200);
        expect(await yanit.text()).not.toContain('gizli');
        expect((await iste('ben', oturumlar[0].tokenHash.slice(0, 43))).status).toBe(401);
        expect((await iste('ben', undefined, 'GET', { authorization: `Bearer ${anahtar}` })).status).toBe(401);
    });

    it('başka siteden gönderilebilecek yazma isteği reddedilir', async () => {
        const anahtar = await servis.ac('u1');
        expect((await iste('yaz', anahtar, 'POST')).status).toBe(403);
        expect((await iste('yaz', anahtar, 'POST', { 'x-requested-with': 'pharos' })).status).toBe(201);
    });

    it('hesap kapatılınca açık oturum hemen düşer', async () => {
        const anahtar = await servis.ac('u1');
        user.isActive = false;
        expect((await iste('ben', anahtar)).status).toBe(401);
        user.isActive = true;
        expect((await iste('ben', anahtar)).status).toBe(401);
    });

    it('boşta kalma süresini kullanıcının işlemi uzatır, arka plan isteği uzatmaz', async () => {
        const anahtar = await servis.ac('u1');
        geriAl(OTURUM.bostaKalmaDakika - 1);
        await iste('ben', anahtar, 'GET', { 'x-arka-plan': '1' });
        expect(Date.now() - oturumlar[0].lastSeenAt).toBeGreaterThan(60_000);
        await iste('ben', anahtar);
        expect(Date.now() - oturumlar[0].lastSeenAt).toBeLessThan(5_000);
        geriAl(OTURUM.bostaKalmaDakika + 1);
        expect((await iste('ben', anahtar)).status).toBe(401);
        expect(oturumlar).toHaveLength(0);
    });

    it('en uzun süre dolunca işlem yapılıyor olsa da kapanır', async () => {
        const anahtar = await servis.ac('u1');
        oturumlar[0].expiresAt = new Date(Date.now() - 1);
        expect((await iste('ben', anahtar)).status).toBe(401);
    });

    it('üçüncü giriş, en uzun süredir kullanılmayan oturumu kapatır', async () => {
        const [a, b] = [await servis.ac('u1'), await servis.ac('u1')];
        geriAl(5);
        const c = await servis.ac('u1');
        expect(await Promise.all([a, b, c].map(async x => (await iste('ben', x)).status))).toEqual([401, 200, 200]);
    });
});

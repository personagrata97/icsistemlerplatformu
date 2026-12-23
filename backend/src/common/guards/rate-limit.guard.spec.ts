import { Controller, Get, INestApplication, Post } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Throttle, ThrottlerModule } from '@nestjs/throttler';
import { Public } from '../../auth/decorators/public.decorator';
import { ISTEK_SINIRLARI, RateLimitGuard } from './rate-limit.guard';

@Controller('auth')
class AuthController {
    @Public()
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    @Post('login') login() { return 'ok'; }
    @Throttle({ default: { limit: 3, ttl: 60000 } })
    @Get('liste') liste() { return 'ok'; }
}

describe('RateLimitGuard', () => {
    let app: INestApplication;
    let kok: string;
    beforeEach(async () => {
        const m = await Test.createTestingModule({
            imports: [ThrottlerModule.forRoot(ISTEK_SINIRLARI)],
            controllers: [AuthController],
            providers: [{ provide: APP_GUARD, useClass: RateLimitGuard }],
        }).compile();
        app = m.createNestApplication();
        (app as any).set('trust proxy', 'loopback');
        await app.listen(0, '127.0.0.1');
        kok = `http://127.0.0.1:${app.getHttpServer().address().port}/auth`;
    });
    afterEach(() => app.close());

    const cerez = (kisi: string) => `pharos_oturum=${kisi.padEnd(43, 'x')}`;
    const giris = (kullanici: string, ip = '10.0.0.1', cookie = '') =>
        fetch(`${kok}/login`, { method: 'POST', headers: { 'X-Forwarded-For': ip, 'Content-Type': 'application/json', cookie }, body: JSON.stringify({ username: kullanici }) }).then(r => r.status);
    const liste = (kisi: string) => fetch(`${kok}/liste`, { headers: { cookie: cerez(kisi) } }).then(r => r.status);

    it('aynı kullanıcıya dakikada tam beş deneme verir, başkasını etkilemez', async () => {
        for (let i = 0; i < 5; i++) expect(await giris('ali')).toBe(201);
        expect(await giris(' ALI ')).toBe(429);
        expect(await giris('veli')).toBe(201);
        expect(await giris('ali', '10.0.0.2')).toBe(201);
    });
    it('bir bilgisayardan çok sayıda farklı kullanıcı adı denenmesini durdurur', async () => {
        for (let i = 0; i < 30; i++) expect(await giris(`k${i}`)).toBe(201);
        expect(await giris('k31')).toBe(429);
        expect(await giris('k31', '10.0.0.9')).toBe(201);
    });
    it('oturum açmış kullanıcıların sayaçları ayrıdır', async () => {
        for (let i = 0; i < 3; i++) expect(await liste('u1')).toBe(200);
        expect(await liste('u1')).toBe(429);
        expect(await liste('u2')).toBe(200);
    });
    it('giriş ekranında uydurma çerezle sınır aşılamaz', async () => {
        for (let i = 0; i < 5; i++) expect(await giris('ali', '10.0.0.1', cerez(`c${i}`))).toBe(201);
        expect(await giris('ali', '10.0.0.1', cerez('c9'))).toBe(429);
    });
});

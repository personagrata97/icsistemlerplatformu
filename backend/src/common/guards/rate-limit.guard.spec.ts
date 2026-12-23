import { Controller, Get, INestApplication, Post } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Throttle, ThrottlerModule } from '@nestjs/throttler';
import { ISTEK_SINIRLARI, RateLimitGuard } from './rate-limit.guard';

@Controller('auth')
class AuthController {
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

    const giris = (kullanici: string, ip = '10.0.0.1') =>
        fetch(`${kok}/login`, { method: 'POST', headers: { 'X-Forwarded-For': ip, 'Content-Type': 'application/json' }, body: JSON.stringify({ username: kullanici }) }).then(r => r.status);
    const jeton = (sub: string) => `Bearer x.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.y`;
    const listele = (yetki: string) => fetch(`${kok}/liste`, { headers: { Authorization: yetki } }).then(r => r.status);
    const liste = (sub: string) => listele(jeton(sub));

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
    it('oturum açmış kullanıcıların sayaçları ayrıdır, bozuk jeton hata üretmez', async () => {
        for (let i = 0; i < 3; i++) expect(await liste('u1')).toBe(200);
        expect(await liste('u1')).toBe(429);
        expect(await liste('u2')).toBe(200);
        expect(await listele('Bearer a.%%%.c')).toBe(200);
    });
});

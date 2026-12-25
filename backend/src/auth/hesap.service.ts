import { BadRequestException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import { SIFRE } from './session-policy';

/** Birbirine benzeyen harf ve rakamlar (l, I, 1, O, 0) kullanılmaz; şifre telefonda okunabilir. */
const HARFLER = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ', RAKAMLAR = '23456789';
const sec = (kume: string, n: number) => Array.from({ length: n }, () => kume[randomInt(kume.length)]).join('');
const yeniGecici = () => `${sec(HARFLER, 5)}-${sec(RAKAMLAR, 4)}-${sec(HARFLER, 5)}`;

/** Yeni şifre kurala uymuyorsa nedeni */
export function sifreKusuru(sifre: string, kullaniciAdi: string): string | null {
    if (sifre.length < SIFRE.enAz) return `Şifre en az ${SIFRE.enAz} karakter olsun.`;
    if (Buffer.byteLength(sifre) > 72) return 'Şifre çok uzun.';
    if (!/\p{L}/u.test(sifre) || !/\d/.test(sifre)) return 'Şifrede en az bir harf ve bir rakam kullanın.';
    if (new Set(sifre.toLowerCase()).size < 6) return 'Şifrede birbirinden farklı en az altı karakter kullanın.';
    if (kullaniciAdi.length > 2 && sifre.toLowerCase().includes(kullaniciAdi.toLowerCase())) return 'Şifre kullanıcı adınızı içermesin.';
    return null;
}

/** Şifresi platformda duran (yerel) hesaplar. Şirket hesabının şifresi dizindedir, buradan değiştirilemez. */
@Injectable()
export class HesapService {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService) { }

    /** Geçici şifre ve hesaba yazılacak alanlar. Yeni hesapta kaydın kendisiyle birlikte yazılır; şifre yalnızca burada, bir kez görülür. */
    async yeniGeciciSifre() {
        const sifre = yeniGecici();
        return { sifre, alanlar: { passwordHash: await bcrypt.hash(sifre, SIFRE.ozetGucu), isAdUser: false, geciciSifreBitis: new Date(Date.now() + SIFRE.geciciSaat * 3600_000) } };
    }

    /** Hesabı yerel yapar, geçici şifre verir, açık oturumlarını kapatır. Şifre yalnızca bir kez, dönen değerde görülür. */
    async geciciSifreVer(userId: string): Promise<string> {
        const { sifre, alanlar } = await this.yeniGeciciSifre();
        await this.prisma.user.update({ where: { id: userId }, data: { ...alanlar, failedLoginAttempts: 0, lockedUntil: null } });
        await this.oturumlariKapat(userId);
        return sifre;
    }

    async oturumlariKapat(userId: string, haric?: string): Promise<number> {
        return (await this.prisma.userSession.deleteMany({ where: { userId, ...(haric && { id: { not: haric } }) } })).count;
    }

    /** Kişinin kendi şifresini değiştirmesi; eski şifre AuthService'te doğrulanmıştır. Öteki oturumları kapanır. */
    async sifreYaz(user: { id: string; username: string; oturumId: string }, eski: string, yeni: string): Promise<void> {
        const kusur = sifreKusuru(yeni, user.username);
        if (kusur) throw new BadRequestException(kusur);
        if (eski === yeni) throw new BadRequestException('Yeni şifre eskisinden farklı olsun.');
        await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(yeni, SIFRE.ozetGucu), geciciSifreBitis: null } });
        await this.oturumlariKapat(user.id, user.oturumId);
        await this.kayitlar.createLog({ action: 'Şifre değiştirildi', details: `${user.username} kendi şifresini değiştirdi.`, targetType: 'User', targetId: user.id });
    }
}

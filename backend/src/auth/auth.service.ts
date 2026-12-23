import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../common/prisma.service';
import { LoginDto } from './dto/login.dto';
import { LdapService } from './ldap.service';
import { GIRIS } from './session-policy';
import { oturumKullanicisi, OturumKullanicisi, RolleriyleKullanici, ROLLERIYLE } from './session-user';

const HATALI = 'Kullanıcı adı veya şifre hatalı.';
const KILITLI = 'Hesabınız çok sayıda hatalı deneme nedeniyle geçici olarak kilitlendi. Lütfen daha sonra tekrar deneyin.';
/** Kullanıcı bulunmadığında da şifre karşılaştırılır; yanıt süresinden kullanıcı adının varlığı anlaşılmasın. */
const BOS_OZET = bcrypt.hashSync('-', 10);

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);

    constructor(private prisma: PrismaService, private ldapService: LdapService) { }

    async girisYap({ username, password }: LoginDto): Promise<OturumKullanicisi> {
        const ad = username.trim();
        const user = await this.prisma.user.findFirst({ where: { username: { in: [ad, ad.toLowerCase()] } }, include: ROLLERIYLE });

        if (!user || !user.isActive || user.isDeleted) {
            await bcrypt.compare(password, BOS_OZET);
            // Kullanıcı adı alanına yanlışlıkla şifre yazılmış olabilir; kayıtlı olmayan ad açık yazılmaz.
            await this.basarisiz(user ? `${user.username} (${user.isDeleted ? 'silinmiş' : 'pasif'} hesap)` : `kayıtlı olmayan ad: ${ad.slice(0, 3)}***`, user?.id);
            throw new UnauthorizedException(HATALI);
        }
        if (user.lockedUntil && user.lockedUntil > new Date()) {
            await this.basarisiz(`${user.username} (kilitli hesap)`, user.id);
            throw new UnauthorizedException(KILITLI);
        }

        const dogru = user.isAdUser
            ? await this.ldapService.authenticate(user.username, password)
            : await bcrypt.compare(password, user.passwordHash ?? BOS_OZET) && Boolean(user.passwordHash);
        if (!dogru) {
            await this.basarisiz(user.username, user.id);
            const kilitlendi = !user.isAdUser && await this.hataliDenemeyiSay(user);
            throw new UnauthorizedException(kilitlendi ? KILITLI : HATALI);
        }

        await this.prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } });
        await this.kaydet(user.displayName, 'Sisteme Giriş', `${user.username} sisteme giriş yaptı.`, user.id);
        return oturumKullanicisi(user);
    }

    async cikisYap(user: { id: string; username: string; displayName: string }): Promise<void> {
        await this.kaydet(user.displayName, 'Sistemden Çıkış', `${user.username} sistemden çıkış yaptı.`, user.id);
    }

    /** @returns Hesap bu denemeyle kilitlendiyse true */
    private async hataliDenemeyiSay(user: RolleriyleKullanici): Promise<boolean> {
        // Süresi dolmuş kilitten sonra sayım yeniden başlar.
        const { failedLoginAttempts } = await this.prisma.user.update({
            where: { id: user.id },
            data: user.lockedUntil ? { failedLoginAttempts: 1, lockedUntil: null } : { failedLoginAttempts: { increment: 1 } },
        });
        if (failedLoginAttempts < GIRIS.hataliDeneme) return false;
        await this.prisma.user.update({ where: { id: user.id }, data: { lockedUntil: new Date(Date.now() + GIRIS.kilitDakika * 60_000) } });
        await this.kaydet('Sistem', 'HESAP_KİLİTLENDİ', `${user.username} hesabı ${failedLoginAttempts} hatalı giriş denemesi nedeniyle ${GIRIS.kilitDakika} dakika kilitlendi.`, user.id);
        return true;
    }

    private basarisiz(kim: string, userId?: string) {
        return this.kaydet('Sistem', 'GIRIS_BASARISIZ', `Başarısız giriş denemesi: ${kim}.`, userId);
    }

    private async kaydet(user: string, action: string, details: string, userId?: string) {
        // Girişte doğrulanmış oturum yoktur; kişinin kimliği burada verilir.
        await this.prisma.auditLog.create({ data: { user, action, details, userId, targetId: userId, targetType: 'Auth' } })
            .catch(e => this.logger.error('Oturum kaydı yazılamadı:', e));
    }
}

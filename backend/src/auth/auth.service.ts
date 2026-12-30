import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { LoginDto } from './dto/login.dto';
import { LdapService } from './ldap.service';
import { GIRIS } from './session-policy';
import { oturumKullanicisi, OturumKullanicisi, RolleriyleKullanici, ROLLERIYLE } from './session-user';

const HATALI = 'Kullanıcı adı ya da şifre hatalı.';
const KILITLI = 'Hesabınız çok sayıda hatalı deneme nedeniyle geçici olarak kilitlendi. Daha sonra tekrar deneyin.';
/** Kullanıcı bulunmadığında da şifre karşılaştırılır; yanıt süresinden kullanıcı adının varlığı anlaşılmasın. */
const BOS_OZET = bcrypt.hashSync('-', 10);

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);

    constructor(private prisma: PrismaService, private ldapService: LdapService, private bildirimler: NotificationService) { }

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

        const dogru = await this.sifreDogru(user, password);
        if (!dogru) {
            await this.basarisiz(user.username, user.id);
            const kilitlendi = !user.isAdUser && await this.hataliDenemeyiSay(user);
            throw new UnauthorizedException(kilitlendi ? KILITLI : HATALI);
        }

        if (!user.isAdUser && user.geciciSifreBitis && user.geciciSifreBitis < new Date()) {
            await this.basarisiz(`${user.username} (geçici şifrenin süresi dolmuş)`, user.id);
            throw new UnauthorizedException('Geçici şifrenizin süresi dolmuş. Sistem yöneticinizden yenisini isteyin.');
        }

        await this.prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } });
        const acilDurumHesabi = this.ldapService.etkin && !user.isAdUser;
        await this.kaydet(user.displayName, 'Sisteme Giriş', `${user.username} ${acilDurumHesabi ? 'yerel (acil durum) hesabıyla ' : ''}sisteme giriş yaptı.`, user.id);
        if (acilDurumHesabi) {
            // Şirket hesapları açıkken yerel hesap yalnızca acil durumda kullanılır; her girişi denetleyenlere bildirilir.
            await this.bildirimler.notifyByPermission('ADMIN:LOG_VIEW', {
                title: 'Yerel hesapla giriş yapıldı', description: `${user.displayName} (${user.username}) şirket hesabı yerine yerel hesabıyla giriş yaptı.`, type: 'warning', category: 'Güvenlik', module: 'settings',
            }).catch(e => this.logger.error('Yerel hesap girişi bildirilemedi:', e));
        }
        return oturumKullanicisi(user);
    }

    /** Oturumu açık kişinin imza gibi önemli bir işlemden önce şifresini yeniden doğrular. Hatalı deneme girişteki gibi sayılır. */
    async sifreyiDogrula(userId: string, password: string, islem = 'imza'): Promise<void> {
        const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: ROLLERIYLE });
        if (user.lockedUntil && user.lockedUntil > new Date()) throw new BadRequestException(KILITLI);
        if (await this.sifreDogru(user, password)) {
            if (user.failedLoginAttempts) await this.prisma.user.update({ where: { id: userId }, data: { failedLoginAttempts: 0, lockedUntil: null } });
            return;
        }
        await this.basarisiz(`${user.username} (${islem})`, userId);
        throw new BadRequestException(!user.isAdUser && await this.hataliDenemeyiSay(user) ? KILITLI : 'Şifre hatalı.');
    }

    private async sifreDogru(user: RolleriyleKullanici, password: string): Promise<boolean> {
        // Boş şifreyle dizin sunucusuna bağlanmak başarılı görünür.
        if (!password) return false;
        if (user.isAdUser) return this.ldapService.authenticate(user.username, password);
        return await bcrypt.compare(password, user.passwordHash ?? BOS_OZET) && Boolean(user.passwordHash);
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

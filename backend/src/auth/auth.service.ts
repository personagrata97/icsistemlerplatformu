import { BadRequestException, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { LoginDto } from './dto/login.dto';
import { LdapService, SirketGirisi } from './ldap.service';
import { GIRIS } from './session-policy';
import { oturumKullanicisi, OturumKullanicisi, RolleriyleKullanici, ROLLERIYLE } from './session-user';

const HATALI = 'Kullanıcı adı ya da şifre hatalı.';
const KILITLI = 'Hesabınız çok sayıda hatalı deneme nedeniyle geçici olarak kilitlendi. Daha sonra tekrar deneyin.';
const DIZIN_ILETISI: Record<Exclude<SirketGirisi, 'DOGRU' | 'HATALI' | 'ERISILEMEDI'>, string> = {
    KAPALI: 'Şirket hesabınız kapalı. Bilgi Teknolojileri birimine başvurun.',
    KILITLI: 'Şirket hesabınız çok sayıda hatalı deneme nedeniyle kilitlendi. Kilidi Bilgi Teknolojileri birimi açar.',
    SIFRE_SURESI: 'Şifrenizin süresi dolmuş. Bilgisayarınızdan yeni şifre belirledikten sonra yeniden deneyin.',
    KISITLI: 'Şirket hesabınızla bu saatte ya da bu bilgisayardan giriş yapamazsınız. Bilgi Teknolojileri birimine başvurun.',
};
const DIZIN_KAYDI: typeof DIZIN_ILETISI = { KAPALI: 'şirket hesabı kapalı', KILITLI: 'şirket hesabı kilitli', SIFRE_SURESI: 'şifre süresi dolmuş', KISITLI: 'saat ya da bilgisayar kısıtı' };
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

        const sonuc = await this.sifreSonucu(user, password);
        if (sonuc !== 'DOGRU') throw new UnauthorizedException(await this.redNedeni(user, sonuc, HATALI));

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
        const sonuc = await this.sifreSonucu(user, password);
        if (sonuc === 'DOGRU') {
            if (user.failedLoginAttempts) await this.prisma.user.update({ where: { id: userId }, data: { failedLoginAttempts: 0, lockedUntil: null } });
            return;
        }
        throw new BadRequestException(await this.redNedeni(user, sonuc, 'Şifre hatalı.', islem));
    }

    /** Dizine ulaşılamaması hatalı deneme sayılmaz. */
    private async sifreSonucu(user: RolleriyleKullanici, password: string): Promise<Exclude<SirketGirisi, 'ERISILEMEDI'>> {
        if (!user.isAdUser) return await bcrypt.compare(password ?? '', user.passwordHash ?? BOS_OZET) && user.passwordHash ? 'DOGRU' : 'HATALI';
        const sonuc = await this.ldapService.authenticate(user.username, password);
        if (sonuc === 'ERISILEMEDI') throw new ServiceUnavailableException('Şirket hesabınız şu anda doğrulanamıyor. Birkaç dakika sonra yeniden deneyin.');
        return sonuc;
    }

    private async redNedeni(user: RolleriyleKullanici, sonuc: Exclude<SirketGirisi, 'DOGRU' | 'ERISILEMEDI'>, hatali: string, islem?: string): Promise<string> {
        const ek = [islem, sonuc !== 'HATALI' && DIZIN_KAYDI[sonuc]].filter(Boolean).join(', ');
        await this.basarisiz(`${user.username}${ek && ` (${ek})`}`, user.id);
        if (sonuc !== 'HATALI') return DIZIN_ILETISI[sonuc];
        return !user.isAdUser && await this.hataliDenemeyiSay(user) ? KILITLI : hatali;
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

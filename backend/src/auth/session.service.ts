import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { OTURUM } from './session-policy';
import { kapaliBirimler } from '../audit/beyan';
import { yetkiliMi } from './permission.util';
import { oturumKullanicisi, ROLLERIYLE } from './session-user';

export const OTURUM_CEREZI = 'pharos_oturum';
const DAKIKA = 60_000;
const ozet = (anahtar: string) => createHash('sha256').update(anahtar).digest('hex');

export const cerezdekiAnahtar = (req: { headers?: Record<string, any> }): string | null =>
    new RegExp(`(?:^|;\\s*)${OTURUM_CEREZI}=([\\w-]{43})(?:;|$)`).exec(req.headers?.cookie ?? '')?.[1] ?? null;

/**
 * Oturumlar sunucuda tutulur; çıkış, hesabın kapatılması ve rol değişikliği anında geçerli olur.
 * Tarayıcıdaki anahtarın yalnızca özeti saklanır, veritabanını okuyan biri oturumu kullanamaz.
 */
@Injectable()
export class SessionService {
    constructor(private prisma: PrismaService) { }

    async ac(userId: string, ipAddress?: string, userAgent?: string): Promise<string> {
        const anahtar = randomBytes(32).toString('base64url');
        const simdi = Date.now();
        await this.prisma.userSession.deleteMany({ where: { OR: [{ expiresAt: { lt: new Date(simdi) } }, { lastSeenAt: { lt: new Date(simdi - OTURUM.bostaKalmaDakika * DAKIKA) } }] } });
        const acik = await this.prisma.userSession.findMany({ where: { userId }, orderBy: { lastSeenAt: 'desc' }, select: { id: true } });
        const fazla = acik.slice(OTURUM.enFazlaOturum - 1).map(o => o.id);
        if (fazla.length) await this.prisma.userSession.deleteMany({ where: { id: { in: fazla } } });
        await this.prisma.userSession.create({
            data: { userId, tokenHash: ozet(anahtar), expiresAt: new Date(simdi + OTURUM.enUzunSaat * 60 * DAKIKA), ipAddress, userAgent: userAgent?.slice(0, 250) },
        });
        return anahtar;
    }

    /** @param arkaPlan Ekranın kendiliğinden yaptığı istek; oturumu canlı tutmaz. */
    async dogrula(anahtar: string | null, arkaPlan = false) {
        const oturum = anahtar && await this.prisma.userSession.findUnique({ where: { tokenHash: ozet(anahtar) }, include: { user: { include: ROLLERIYLE } } });
        if (!oturum) throw new UnauthorizedException('Oturumunuz sona erdi. Yeniden giriş yapın.');

        const simdi = Date.now();
        const bosta = simdi - oturum.lastSeenAt.getTime();
        if (oturum.expiresAt.getTime() <= simdi || bosta > OTURUM.bostaKalmaDakika * DAKIKA || !oturum.user.isActive || oturum.user.isDeleted) {
            await this.kapat(oturum.id);
            throw new UnauthorizedException('Oturumunuz sona erdi. Yeniden giriş yapın.');
        }
        if (!arkaPlan && bosta > DAKIKA) {
            await this.prisma.userSession.updateMany({ where: { id: oturum.id }, data: { lastSeenAt: new Date(simdi) } });
        }
        const kullanici = oturumKullanicisi(oturum.user);
        return {
            ...kullanici, userId: oturum.userId, oturumId: oturum.id,
            /** Çıkar çatışması bildirdiği için denetim kayıtlarını göremediği birimler */
            kapaliBirimler: yetkiliMi(kullanici, 'AUDIT:VIEW') ? (await kapaliBirimler(this.prisma, [oturum.userId])).get(oturum.userId) ?? [] : [],
        };
    }

    async anahtarlaKapat(anahtar: string): Promise<void> {
        await this.prisma.userSession.deleteMany({ where: { tokenHash: ozet(anahtar) } });
    }

    async kapat(id: string): Promise<void> {
        await this.prisma.userSession.deleteMany({ where: { id } });
    }
}

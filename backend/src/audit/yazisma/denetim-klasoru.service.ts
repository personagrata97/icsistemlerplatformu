import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { ortakKlasorAdresi, ortakKlasorler } from '../../common/ortak-klasor';
import { PrismaService } from '../../common/prisma.service';
import { CommunicationService } from '../communication.service';
import { icerikDegisebilir } from '../denetim-akisi';
import type { KlasorDto } from './yazisma.dto';

/** Denetimin kurumun ortak klasöründeki çalışma dosyaları. Yalnızca yeri tutulur; klasörü kimin açacağına Windows yetkisi karar verir. */
@Injectable()
export class DenetimKlasoruService {
    constructor(private prisma: PrismaService, private yazismalar: CommunicationService, private kayitlar: AuditLogService) { }

    async liste(auditId: string, user: any) {
        const denetim = await this.yazismalar.denetim(auditId, user);
        const items = await this.prisma.denetimKlasoru.findMany({ where: { auditId }, orderBy: { created_at: 'asc' }, include: { ekleyen: { select: { id: true, displayName: true } } } });
        return { duzenlenebilir: this.yazismalar.gorevli(denetim, user) && icerikDegisebilir(denetim.status), kokler: ortakKlasorler(), items };
    }

    async ekle(auditId: string, dto: KlasorDto, user: any) {
        await this.degistirilebilir(auditId, user);
        const adres = await this.adres(auditId, dto.adres);
        const k = await this.prisma.denetimKlasoru.create({ data: { auditId, ad: dto.ad, adres, aciklama: dto.aciklama, ekleyenId: user.id } });
        await this.kaydet(auditId, 'Klasör bağlantısı eklendi', `"${k.ad}": ${k.adres}`);
        return k;
    }

    async duzenle(auditId: string, id: string, dto: KlasorDto, user: any) {
        await this.degistirilebilir(auditId, user);
        const onceki = await this.kayit(auditId, id), adres = await this.adres(auditId, dto.adres, id);
        const k = await this.prisma.denetimKlasoru.update({ where: { id }, data: { ad: dto.ad, adres, aciklama: dto.aciklama } });
        await this.kaydet(auditId, 'Klasör bağlantısı değiştirildi', `"${k.ad}": ${onceki.adres === k.adres ? k.adres : `${onceki.adres} → ${k.adres}`}`);
        return k;
    }

    async sil(auditId: string, id: string, user: any) {
        await this.degistirilebilir(auditId, user);
        const k = await this.kayit(auditId, id);
        await this.prisma.denetimKlasoru.delete({ where: { id } });
        await this.kaydet(auditId, 'Klasör bağlantısı silindi', `"${k.ad}": ${k.adres}`);
    }

    private async degistirilebilir(auditId: string, user: any) {
        const { status } = await this.yazismalar.gorevliOlmali(auditId, user);
        if (!icerikDegisebilir(status)) throw new BadRequestException(`Klasör bağlantıları değiştirilemez. Denetimin durumu: ${status}.`);
    }

    private async adres(auditId: string, ham: string, haric?: string) {
        const adres = ortakKlasorAdresi(ham);
        const digerleri = await this.prisma.denetimKlasoru.findMany({ where: { auditId, id: { not: haric } }, select: { ad: true, adres: true } });
        const ayni = digerleri.find(k => k.adres.toLowerCase() === adres.toLowerCase());
        if (ayni) throw new BadRequestException(`Bu klasör "${ayni.ad}" adıyla ekli.`);
        return adres;
    }

    private async kayit(auditId: string, id: string) {
        const k = await this.prisma.denetimKlasoru.findFirst({ where: { id, auditId } });
        if (!k) throw new NotFoundException('Klasör bağlantısı bulunamadı.');
        return k;
    }

    private kaydet = (auditId: string, action: string, details: string) => this.kayitlar.createLog({ action, details, targetType: 'Audit', targetId: auditId });
}

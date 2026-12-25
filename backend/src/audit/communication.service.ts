import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import { gorulebilirDenetim } from './audit-access.util';
import { icerikDegisebilir } from './denetim-akisi';
import { DENETIM } from './denetim-durumu';
import { TOPLANTI_DURUMU, ToplantiDto, ToplantiGuncelleDto, YAZI_DURUMU, YaziDto, YaziGuncelleDto } from './dto/iletisim.dto';
import { calisabilir } from './program/program-akisi';

/** Denetimin yazışmaları ve toplantıları. Denetimi göremeyen okuyamaz, denetimde görevli olmayan değiştiremez. */
@Injectable()
export class CommunicationService {
    constructor(private prisma: PrismaService, private auditLogService: AuditLogService) { }

    async yazilar(auditId: string, user: any) {
        const denetim = await this.denetim(auditId, user);
        const duzenlenebilir = this.gorevli(denetim, user) && this.yaziYazilir(denetim.status);
        const items = await this.prisma.auditCommunication.findMany({
            where: { auditId }, orderBy: { created_at: 'desc' }, include: { sentBy: { select: { id: true, displayName: true, title: true } } },
        });
        return { duzenlenebilir, items };
    }

    async yaziEkle(auditId: string, dto: YaziDto, user: any) {
        await this.yaziIcin(auditId, user);
        const status = dto.status || YAZI_DURUMU.TASLAK;
        const yazi = await this.prisma.auditCommunication.create({
            data: { auditId, type: dto.type, subject: dto.subject, content: dto.content, status, ...this.gonderim(status, user) },
        });
        await this.kaydet(auditId, 'Resmî yazı eklendi', `"${yazi.subject}" (${status}).`);
        return yazi;
    }

    async yaziGuncelle(auditId: string, id: string, dto: YaziGuncelleDto, user: any) {
        await this.yaziIcin(auditId, user);
        const status = dto.status || undefined;
        // Koşul tek sorguda denetlenir: bu sırada gönderilen yazı değişmez.
        const { count } = await this.prisma.auditCommunication.updateMany({
            where: { id, auditId, status: YAZI_DURUMU.TASLAK },
            data: { type: dto.type, subject: dto.subject, content: dto.content, status, ...this.gonderim(status, user) },
        });
        if (!count) await this.yaziDegismez(auditId, id, 'değiştirilemez');
        const yazi = await this.prisma.auditCommunication.findUniqueOrThrow({ where: { id } });
        await this.kaydet(auditId, 'Resmî yazı güncellendi', `"${yazi.subject}" (${yazi.status}).`);
        return yazi;
    }

    async yaziSil(auditId: string, id: string, user: any) {
        await this.yaziIcin(auditId, user);
        const yazi = await this.prisma.auditCommunication.findFirst({ where: { id, auditId } });
        const { count } = await this.prisma.auditCommunication.deleteMany({ where: { id, auditId, status: YAZI_DURUMU.TASLAK } });
        if (!yazi || !count) await this.yaziDegismez(auditId, id, 'silinemez');
        await this.kaydet(auditId, 'Resmî yazı silindi', `"${yazi!.subject}" taslağı silindi.`);
        return { silinen: 1 };
    }

    /** Yanlışlıkla gönderildi işaretlenen yazı gerekçeyle taslağa döner; yazının önceki hali işlem kayıtlarında durur. */
    async yaziGeriCek(auditId: string, id: string, gerekce: string, user: any) {
        await this.yaziIcin(auditId, user);
        const { count } = await this.prisma.auditCommunication.updateMany({ where: { id, auditId, status: YAZI_DURUMU.GONDERILDI }, data: { status: YAZI_DURUMU.TASLAK, sentById: null, sentAt: null } });
        const yazi = await this.prisma.auditCommunication.findFirst({ where: { id, auditId } });
        if (!yazi) throw new NotFoundException('Yazı bulunamadı.');
        if (!count) throw new BadRequestException('Yalnızca gönderilmiş yazı geri çekilebilir.');
        await this.kaydet(auditId, 'Resmî yazı geri çekildi', `"${yazi.subject}" taslağa alındı. Gerekçe: ${gerekce}`);
        return yazi;
    }

    async toplantilar(auditId: string, user: any) {
        const denetim = await this.denetim(auditId, user);
        const items = await this.prisma.auditMeeting.findMany({ where: { auditId }, orderBy: { meetingDate: 'desc' } });
        return { duzenlenebilir: this.gorevli(denetim, user) && icerikDegisebilir(denetim.status), items };
    }

    async toplantiEkle(auditId: string, dto: ToplantiDto, user: any) {
        await this.toplantiIcin(auditId, user);
        this.toplantiDenetle(dto);
        const toplanti = await this.prisma.auditMeeting.create({ data: { auditId, ...this.toplantiAlanlari(dto), type: dto.type } });
        await this.kaydet(auditId, 'Toplantı eklendi', `"${toplanti.title}" (${toplanti.status}).`);
        return toplanti;
    }

    async toplantiGuncelle(auditId: string, id: string, dto: ToplantiGuncelleDto, user: any) {
        await this.toplantiIcin(auditId, user);
        const onceki = await this.toplanti(auditId, id);
        this.toplantiDenetle({ meetingDate: onceki.meetingDate, status: onceki.status, minutes: onceki.minutes, ...dto });
        const toplanti = await this.prisma.auditMeeting.update({ where: { id }, data: { ...this.toplantiAlanlari(dto), type: dto.type } });
        await this.kaydet(auditId, 'Toplantı güncellendi', `"${toplanti.title}" (${toplanti.status}).`);
        return toplanti;
    }

    async toplantiSil(auditId: string, id: string, user: any) {
        await this.toplantiIcin(auditId, user);
        const toplanti = await this.toplanti(auditId, id);
        if (toplanti.status === TOPLANTI_DURUMU.GERCEKLESTI) throw new BadRequestException('Gerçekleşen toplantı silinemez. Yanlışlık varsa kaydı düzeltin.');
        await this.prisma.auditMeeting.delete({ where: { id } });
        await this.kaydet(auditId, 'Toplantı silindi', `"${toplanti.title}" silindi.`);
        return { silinen: 1 };
    }

    // ---- Ortak ----

    private async denetim(id: string, user: any) {
        const denetim = await this.prisma.audit.findFirst({
            where: { AND: [{ id, isDeleted: false }, gorulebilirDenetim(user)] },
            select: { id: true, status: true, creatorId: true, supervisorId: true, teamMembers: { where: { aktif: true }, select: { userId: true } } },
        });
        if (!denetim) throw new NotFoundException('Denetim bulunamadı.');
        return denetim;
    }

    private gorevli(d: { creatorId: string | null; supervisorId: string | null; teamMembers: Array<{ userId: string }> }, user: any) {
        const idler = [d.creatorId, d.supervisorId, ...d.teamMembers.map(u => u.userId)].filter((x): x is string => Boolean(x));
        return calisabilir({ gorevliler: idler }, user);
    }

    /** Sonuç raporu yazısı denetim tamamlandıktan sonra yazılır; iptal edilen denetimde yazışma yapılmaz. */
    private yaziYazilir = (durum: string) => durum !== DENETIM.IPTAL;

    private async gorevliOlmali(auditId: string, user: any) {
        const denetim = await this.denetim(auditId, user);
        if (!this.gorevli(denetim, user)) throw new BadRequestException('Yazışma ve toplantıları yalnızca denetimde görevli olanlar değiştirebilir.');
        return denetim;
    }

    private async yaziIcin(auditId: string, user: any) {
        const denetim = await this.gorevliOlmali(auditId, user);
        if (!this.yaziYazilir(denetim.status)) throw new BadRequestException('İptal edilen denetimde yazışma yapılamaz.');
    }

    private async toplantiIcin(auditId: string, user: any) {
        const denetim = await this.gorevliOlmali(auditId, user);
        if (!icerikDegisebilir(denetim.status)) throw new BadRequestException(`Toplantı kayıtları değiştirilemez. Denetimin durumu: ${denetim.status}.`);
    }

    private async yaziDegismez(auditId: string, id: string, ne: string): Promise<never> {
        if (await this.prisma.auditCommunication.count({ where: { id, auditId } })) throw new BadRequestException(`Gönderilmiş yazı ${ne}.`);
        throw new NotFoundException('Yazı bulunamadı.');
    }

    private async toplanti(auditId: string, id: string) {
        const toplanti = await this.prisma.auditMeeting.findFirst({ where: { id, auditId } });
        if (!toplanti) throw new NotFoundException('Toplantı bulunamadı.');
        return toplanti;
    }

    private toplantiDenetle(t: { meetingDate?: string | Date | null; status?: string; minutes?: string | null }) {
        if (t.status !== TOPLANTI_DURUMU.GERCEKLESTI) return;
        if (t.meetingDate && new Date(t.meetingDate).getTime() > Date.now()) throw new BadRequestException('İleri tarihli toplantı gerçekleşmiş olarak kaydedilemez.');
        if (!t.minutes?.trim()) throw new BadRequestException('Gerçekleşen toplantı için görüşülenleri ve kararları yazın.');
    }

    private toplantiAlanlari(dto: ToplantiGuncelleDto) {
        const { title, meetingDate, location, agenda, minutes, attendees, status } = dto;
        return { title, meetingDate: meetingDate ? new Date(meetingDate) : undefined, location, agenda, minutes, attendees, status };
    }

    private gonderim = (durum: string | undefined, user: any) => (durum === YAZI_DURUMU.GONDERILDI ? { sentById: user.id as string, sentAt: new Date() } : {});

    private kaydet(auditId: string, action: string, details: string) {
        return this.auditLogService.createLog({ action, details, targetType: 'Audit', targetId: auditId });
    }
}

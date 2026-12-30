import { BadRequestException, Injectable } from '@nestjs/common';
import type { KanitBilgisiDto } from '../../common/kanit/kanit.dto';
import { PrismaService } from '../../common/prisma.service';
import { FindingService } from '../finding.service';
import { SONUCA_ACIK } from '../program/program-akisi';
import { ProgramService } from '../program/program.service';
import type { KanitHedefiDto } from './yazisma.dto';

/** E-postadan ya da birimin gönderdiği belgeden alınan dosyanın bulguya veya test adımına kanıt olarak konması. Dosya kopyalanır, aslı yerinde kalır. */
@Injectable()
export class KanitAktarimiService {
    constructor(private prisma: PrismaService, private bulgular: FindingService, private program: ProgramService) { }

    /** Pencerede seçilebilecek bulgular ve sonucu girilebilen test adımları */
    async hedefler(auditId: string) {
        const [bulgular, adimlar] = await Promise.all([
            this.prisma.finding.findMany({ where: { auditId, isDeleted: false }, select: { id: true, code: true, title: true }, orderBy: { created_at: 'asc' } }),
            this.prisma.auditTest.findMany({ where: { program: { auditId }, status: { in: SONUCA_ACIK } }, select: { id: true, title: true, program: { select: { baslik: true } } }, orderBy: { created_at: 'asc' } }),
        ]);
        return { bulgular, adimlar: adimlar.map(a => ({ id: a.id, title: a.title, program: a.program.baslik })) };
    }

    async aktar(auditId: string, hedef: KanitHedefiDto, dosya: { ad: string; icerik: Buffer }, bilgi: KanitBilgisiDto, user: any) {
        if (!hedef.bulguId === !hedef.adimId) throw new BadRequestException('Kanıtın ekleneceği bulguyu ya da test adımını seçin.');
        const file = { originalname: dosya.ad, buffer: dosya.icerik } as Express.Multer.File;
        if (hedef.bulguId) {
            if (!(await this.prisma.finding.count({ where: { id: hedef.bulguId, auditId, isDeleted: false } }))) throw new BadRequestException('Seçilen bulgu bu denetimde yok.');
            return this.bulgular.uploadEvidence(hedef.bulguId, file, bilgi, user);
        }
        if (!(await this.prisma.auditTest.count({ where: { id: hedef.adimId!, program: { auditId } } }))) throw new BadRequestException('Seçilen test adımı bu denetimde yok.');
        return this.program.kanitEkle(hedef.adimId!, file, bilgi, user);
    }
}

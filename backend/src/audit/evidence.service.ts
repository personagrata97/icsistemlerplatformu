import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import * as fs from 'fs';
import * as path from 'path';
import { gorulebilirBulgu, gorulebilirDenetim } from './audit-access.util';
import { farkliKisiOlmali } from '../common/four-eyes.util';

@Injectable()
export class EvidenceService {
    constructor(private prisma: PrismaService) {}

    /** Kanıt, bağlı olduğu bulguyu ya da denetimi görebilen kişiye açıktır. */
    private async gorulebilirKanit(id: string, user: any) {
        const kanit = await this.prisma.evidence.findUnique({ where: { id } });
        const gorunur = kanit && await this.kaynagiGorur(kanit.kaynakTuru, kanit.kaynakId, user);
        if (!gorunur) throw new NotFoundException('Kanıt kaydı bulunamadı.');
        return kanit;
    }

    private async kaynagiGorur(tur: string, id: string, user: any): Promise<boolean> {
        const bulgu = gorulebilirBulgu(user);
        if (tur === 'BULGU') return (await this.prisma.finding.count({ where: { AND: [{ id, isDeleted: false }, bulgu] } })) > 0;
        if (tur === 'AKSIYON') return (await this.prisma.findingAction.count({ where: { id, finding: { AND: [{ isDeleted: false }, bulgu] } } })) > 0;
        if (tur === 'PROGRAM_ADIMI') return (await this.prisma.auditProgramStep.count({ where: { id, program: { audit: gorulebilirDenetim(user) } } })) > 0;
        if (tur === 'CALISMA_KAGIDI') return (await this.prisma.auditWorkpaper.count({ where: { id, audit: gorulebilirDenetim(user) } })) > 0;
        return false;
    }

    async dosya(id: string, user: any): Promise<{ yol: string; ad: string }> {
        const kanit = await this.gorulebilirKanit(id, user);
        const saklanan = path.basename(kanit.dosyaId ?? '');
        const yol = path.join(process.cwd(), 'uploads', 'evidence', saklanan);
        if (!saklanan || !fs.existsSync(yol)) throw new NotFoundException('Kanıt dosyası bulunamadı.');
        const uzanti = path.extname(saklanan);
        return { yol, ad: kanit.ad.toLowerCase().endsWith(uzanti.toLowerCase()) ? kanit.ad : kanit.ad + uzanti };
    }

    async verifyEvidence(id: string, user: any) {
        const evidence = await this.gorulebilirKanit(id, user);

        farkliKisiOlmali([evidence.yukleyenId], user.id, 'Kendi yüklediğiniz kanıtı doğrulayamazsınız.');

        if (evidence.gecersizMi) {
            throw new BadRequestException('Geçersiz kılınmış bir kanıt doğrulanamaz.');
        }

        return this.prisma.evidence.update({
            where: { id },
            data: {
                dogrulandiMi: true,
                dogrulayanId: user.id,
                dogrulamaTarihi: new Date()
            },
            include: {
                yukleyen: { select: { id: true, displayName: true, email: true, title: true } },
                dogrulayan: { select: { id: true, displayName: true, email: true, title: true } }
            }
        });
    }

    async invalidateEvidence(id: string, gerekce: string, user: any) {
        const evidence = await this.gorulebilirKanit(id, user);

        if (!gerekce || gerekce.trim().length === 0) {
            throw new BadRequestException('Kanıtı geçersiz kılmak için bir gerekçe belirtilmelidir.');
        }
        farkliKisiOlmali([evidence.yukleyenId], user.id, 'Kendi yüklediğiniz kanıtı geçersiz kılamazsınız.');

        return this.prisma.evidence.update({
            where: { id },
            data: {
                gecersizMi: true,
                gecersizlikGerekcesi: gerekce.trim(),
                dogrulandiMi: false
            },
            include: {
                yukleyen: { select: { id: true, displayName: true, email: true, title: true } },
                dogrulayan: { select: { id: true, displayName: true, email: true, title: true } }
            }
        });
    }

    async getEvidenceChain(bulguId: string, user: any) {
        const finding = await this.prisma.finding.findFirst({
            where: { AND: [{ id: bulguId, isDeleted: false }, gorulebilirBulgu(user)] },
            include: {
                findingActions: true
            }
        });

        if (!finding) {
            throw new NotFoundException('Bulgu bulunamadı.');
        }

        // Direct finding evidence
        const directEvidences = await this.prisma.evidence.findMany({
            where: { kaynakTuru: 'BULGU', kaynakId: bulguId },
            include: {
                yukleyen: { select: { id: true, displayName: true, email: true, title: true } },
                dogrulayan: { select: { id: true, displayName: true, email: true, title: true } }
            },
            orderBy: { createdAt: 'desc' }
        });

        // Action evidences
        const actionIds = (finding.findingActions || []).map(a => a.id);
        const actionEvidences = actionIds.length > 0 ? await this.prisma.evidence.findMany({
            where: { kaynakTuru: 'AKSIYON', kaynakId: { in: actionIds } },
            include: {
                yukleyen: { select: { id: true, displayName: true, email: true, title: true } },
                dogrulayan: { select: { id: true, displayName: true, email: true, title: true } }
            },
            orderBy: { createdAt: 'desc' }
        }) : [];

        // Audit program step evidences if finding has auditId
        let programStepEvidences: any[] = [];
        if (finding.auditId) {
            const steps = await this.prisma.auditProgramStep.findMany({
                where: { program: { auditId: finding.auditId } }
            });
            const stepIds = steps.map(s => s.id);
            if (stepIds.length > 0) {
                programStepEvidences = await this.prisma.evidence.findMany({
                    where: { kaynakTuru: 'PROGRAM_ADIMI', kaynakId: { in: stepIds } },
                    include: {
                        yukleyen: { select: { id: true, displayName: true, email: true, title: true } },
                        dogrulayan: { select: { id: true, displayName: true, email: true, title: true } }
                    },
                    orderBy: { createdAt: 'desc' }
                });
            }
        }

        return {
            findingId: bulguId,
            findingTitle: finding.title,
            findingCode: finding.code || finding.id,
            directEvidences,
            actionEvidences,
            programStepEvidences,
            totalCount: directEvidences.length + actionEvidences.length + programStepEvidences.length
        };
    }
}

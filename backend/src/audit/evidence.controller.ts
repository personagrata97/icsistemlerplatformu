import { Controller, Delete, Get, Post, Body, Param, Res, Request } from '@nestjs/common';
import { Response } from 'express';
import { buildContentDisposition } from '../common/file-disposition.util';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { KanitGecersizDto } from './dto/finding.dto';
import { EvidenceService } from './evidence.service';

@Controller('audit/evidence')
export class EvidenceController {
    constructor(private readonly evidenceService: EvidenceService) {}

    @Get(':id/file')
    @RequirePermissions('AUDIT:VIEW')
    async getEvidenceFile(@Param('id') id: string, @Request() req: any, @Res() res: Response) {
        const { yol, ad } = await this.evidenceService.dosya(id, req.user);
        res.setHeader('Content-Disposition', buildContentDisposition(ad, 'attachment'));
        res.sendFile(yol);
    }

    @Post(':id/verify')
    @RequirePermissions('AUDIT:FINDING_SUPERVISE')
    async verifyEvidence(@Param('id') id: string, @Request() req: any) {
        return this.evidenceService.verifyEvidence(id, req.user);
    }

    @Post(':id/invalidate')
    @RequirePermissions('AUDIT:FINDING_SUPERVISE')
    async invalidateEvidence(
        @Param('id') id: string,
        @Body() dto: KanitGecersizDto,
        @Request() req: any
    ) {
        return this.evidenceService.invalidateEvidence(id, dto.gerekce, req.user);
    }

    @Delete(':id')
    @RequirePermissions('AUDIT:EDIT')
    async deleteEvidence(@Param('id') id: string, @Request() req: any) {
        return this.evidenceService.sil(id, req.user);
    }

    @Get('chain/:bulguId')
    @RequirePermissions('AUDIT:VIEW')
    async getEvidenceChain(@Param('bulguId') bulguId: string, @Request() req: any) {
        return this.evidenceService.getEvidenceChain(bulguId, req.user);
    }
}

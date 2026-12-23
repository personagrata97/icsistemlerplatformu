import { Controller, Get, Post, Body, Param, Res, UseGuards, Request } from '@nestjs/common';
import { Response } from 'express';
import { buildContentDisposition } from '../common/file-disposition.util';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { EvidenceService } from './evidence.service';

@Controller('audit/evidence')
@UseGuards(JwtAuthGuard, PermissionsGuard)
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
        @Body('gerekce') gerekce: string,
        @Request() req: any
    ) {
        return this.evidenceService.invalidateEvidence(id, gerekce, req.user);
    }

    @Get('chain/:bulguId')
    @RequirePermissions('AUDIT:VIEW')
    async getEvidenceChain(@Param('bulguId') bulguId: string, @Request() req: any) {
        return this.evidenceService.getEvidenceChain(bulguId, req.user);
    }
}

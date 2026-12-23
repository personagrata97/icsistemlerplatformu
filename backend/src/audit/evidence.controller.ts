import { Controller, Get, Post, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { EvidenceService } from './evidence.service';

@Controller('audit/evidence')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class EvidenceController {
    constructor(private readonly evidenceService: EvidenceService) {}

    @Post()
    @RequirePermissions('AUDIT:EDIT')
    async attachEvidence(@Body() body: any, @Request() req: any) {
        return this.evidenceService.attachEvidence(body, req.user.id);
    }

    @Post(':id/verify')
    @RequirePermissions('AUDIT:FINDING_SUPERVISE')
    async verifyEvidence(@Param('id') id: string, @Request() req: any) {
        return this.evidenceService.verifyEvidence(id, req.user.id);
    }

    @Post(':id/invalidate')
    @RequirePermissions('AUDIT:FINDING_SUPERVISE')
    async invalidateEvidence(
        @Param('id') id: string,
        @Body('gerekce') gerekce: string,
        @Request() req: any
    ) {
        return this.evidenceService.invalidateEvidence(id, gerekce, req.user.id);
    }

    @Get('entity')
    @RequirePermissions('AUDIT:VIEW')
    async getEvidenceByEntity(
        @Query('kaynakTuru') kaynakTuru: string,
        @Query('kaynakId') kaynakId: string
    ) {
        return this.evidenceService.getEvidenceByEntity(kaynakTuru, kaynakId);
    }

    @Get('chain/:bulguId')
    @RequirePermissions('AUDIT:VIEW')
    async getEvidenceChain(@Param('bulguId') bulguId: string) {
        return this.evidenceService.getEvidenceChain(bulguId);
    }
}

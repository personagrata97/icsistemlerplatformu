import { Controller, Get, Param, Request } from '@nestjs/common';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { EvidenceService } from './evidence.service';

@Controller('audit/evidence')
export class EvidenceController {
    constructor(private readonly evidenceService: EvidenceService) {}

    @Get('chain/:bulguId')
    @RequirePermissions('AUDIT:VIEW')
    getEvidenceChain(@Param('bulguId') bulguId: string, @Request() req: any) {
        return this.evidenceService.getEvidenceChain(bulguId, req.user);
    }
}

import { Body, Controller, Param, Post, Request } from '@nestjs/common';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { ImzaciCikarDto, ImzaDto } from './imza.dto';
import { ImzaService } from './imza.service';

/** Belgeyi imzalayacak kişiyi imza listesi belirler; servis yalnızca o kişinin imzasını kabul eder. */
@Controller('imza')
export class ImzaController {
    constructor(private readonly imza: ImzaService) { }

    @Post(':id')
    @RequirePermissions('AUDIT:VIEW', 'CONTROL:VIEW')
    imzala(@Param('id') id: string, @Body() { sifre }: ImzaDto, @Request() req: any) { return this.imza.imzala(id, sifre, req.user); }

    @Post(':id/imzacilar/:imzaId/cikar')
    @RequirePermissions('AUDIT:AUDIT_APPROVE', 'CONTROL:STAFF_MANAGE')
    cikar(@Param('id') id: string, @Param('imzaId') imzaId: string, @Body() { gerekce }: ImzaciCikarDto, @Request() req: any) { return this.imza.cikar(id, imzaId, gerekce, req.user); }
}

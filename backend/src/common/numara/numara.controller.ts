import { Body, Controller, Get, Param, Put, Request } from '@nestjs/common';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { NumaraDuzeniDto } from './numara.dto';
import { NumaraService } from './numara.service';

@Controller('numaralar')
export class NumaraController {
    constructor(private readonly numaralar: NumaraService) { }

    @Get()
    @RequirePermissions('ADMIN:PARAM_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'CONTROL:STAFF_MANAGE', 'ETHICS:ASSIGN')
    liste(@Request() req: any) { return this.numaralar.liste(req.user); }

    /** Hangi satırı kimin değiştirebileceğini servis denetler. */
    @Put(':anahtar')
    @RequirePermissions('ADMIN:PARAM_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'CONTROL:STAFF_MANAGE', 'ETHICS:ASSIGN')
    guncelle(@Param('anahtar') anahtar: string, @Body() dto: NumaraDuzeniDto, @Request() req: any) { return this.numaralar.guncelle(anahtar, dto, req.user); }
}

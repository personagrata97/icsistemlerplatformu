import { Body, Controller, Get, Param, Put, Request } from '@nestjs/common';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { AYAR_SAHIPLERI } from '../ayar-sahibi';
import { NumaraDuzeniDto } from './numara.dto';
import { NumaraService } from './numara.service';

@Controller('numaralar')
export class NumaraController {
    constructor(private readonly numaralar: NumaraService) { }

    @Get()
    @RequirePermissions(...AYAR_SAHIPLERI)
    liste(@Request() req: any) { return this.numaralar.liste(req.user); }

    /** Hangi satırı kimin değiştirebileceğini servis denetler. */
    @Put(':anahtar')
    @RequirePermissions(...AYAR_SAHIPLERI)
    guncelle(@Param('anahtar') anahtar: string, @Body() dto: NumaraDuzeniDto, @Request() req: any) { return this.numaralar.guncelle(anahtar, dto, req.user); }
}

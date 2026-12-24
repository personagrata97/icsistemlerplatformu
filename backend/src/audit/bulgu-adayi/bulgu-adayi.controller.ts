import { Body, Controller, Get, Post, Query, Request } from '@nestjs/common';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { AdaydanBulguDto, AdayGerekGorulmediDto, AdayListesiDto } from '../dto/bulgu-adayi.dto';
import { BulguAdayiService } from './bulgu-adayi.service';

@Controller('audit/finding-candidates')
export class BulguAdayiController {
    constructor(private readonly adaylar: BulguAdayiService) { }

    @Get()
    @RequirePermissions('AUDIT:CREATE')
    listele(@Query() filtre: AdayListesiDto) { return this.adaylar.listele(filtre); }

    @Post('finding')
    @RequirePermissions('AUDIT:CREATE')
    bulguAc(@Body() dto: AdaydanBulguDto, @Request() req: any) { return this.adaylar.bulguAc(dto, req.user); }

    @Post('dismiss')
    @RequirePermissions('AUDIT:CREATE')
    gerekGorulmedi(@Body() dto: AdayGerekGorulmediDto, @Request() req: any) { return this.adaylar.gerekGorulmedi(dto, req.user); }
}

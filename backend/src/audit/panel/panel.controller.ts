import { Controller, Get, Query, Request } from '@nestjs/common';
import { RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { Sayi } from '../../common/alanlar';
import { PanelService } from './panel.service';

export class PanelDto {
    @Sayi('Yıl', { enAz: 2000, enCok: 2100, tam: true }) yil?: number;
}

@Controller('audit/panel')
export class PanelController {
    constructor(private readonly paneller: PanelService) { }

    @Get()
    @RequirePermissions('AUDIT:VIEW')
    panel(@Request() req: any, @Query() { yil }: PanelDto) { return this.paneller.panel(req.user, yil); }

    @Get('yonetici')
    @RequirePermissions('AUDIT:EXECUTIVE_VIEW')
    yonetici(@Request() req: any, @Query() { yil }: PanelDto) { return this.paneller.yonetici(req.user, yil); }
}

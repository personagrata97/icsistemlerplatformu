import { Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { OturumYeterli } from '../../auth/decorators/permissions.decorator';
import { BirimeAcik } from '../../auth/decorators/unit-access.decorator';
import { CurrentUser } from '../current-user.decorator';
import { BildirimListesiDto, BildirimModuluDto } from './bildirim.dto';
import { NotificationService } from './notification.service';

/** Herkes yalnızca kendine gelen bildirimleri görür ve okundu işaretler. */
@BirimeAcik()
@OturumYeterli()
@Controller('notifications')
export class NotificationController {
    constructor(private readonly bildirimler: NotificationService) { }

    @Get()
    listele(@CurrentUser() user: any, @Query() dto: BildirimListesiDto) { return this.bildirimler.listele(user.id, dto); }

    @Get('unread-count')
    async okunmamis(@CurrentUser() user: any, @Query() { module }: BildirimModuluDto) { return { count: await this.bildirimler.okunmamis(user.id, module) }; }

    @Patch('read-all')
    hepsiniOku(@CurrentUser() user: any, @Query() { module }: BildirimModuluDto) { return this.bildirimler.hepsiniOku(user.id, module); }

    @Patch(':id/read')
    oku(@Param('id') id: string, @CurrentUser() user: any) { return this.bildirimler.oku(id, user.id); }
}

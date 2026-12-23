import { Controller, Get, Patch, Param, UseGuards, Request, Query } from '@nestjs/common';
import { NotificationService } from './notification.service';
import { BirimeAcik } from '../../auth/decorators/unit-access.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OturumYeterli } from '../../auth/decorators/permissions.decorator';

@UseGuards(JwtAuthGuard)
@BirimeAcik()
@Controller('notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  @OturumYeterli()
  async getUserNotifications(@Request() req, @Query('module') module?: string) {
    const userId = req.user.id;
    return this.notificationService.getUserNotifications(userId, module);
  }

  @Get('unread-count')
  @OturumYeterli()
  async getUnreadCount(@Request() req, @Query('module') module?: string) {
    const userId = req.user.id;
    const count = await this.notificationService.getUnreadCount(userId, module);
    return { count };
  }

  @Patch('read-all')
  @OturumYeterli()
  async markAllAsRead(@Request() req, @Query('module') module?: string) {
    const userId = req.user.id;
    return this.notificationService.markAllAsRead(userId, module);
  }

  @Patch(':id/read')
  @OturumYeterli()
  async markAsRead(@Param('id') id: string, @Request() req: any) {
    return this.notificationService.markAsRead(id, req.user.id);
  }
}

import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    Query,
    Request,
    UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ProfileService } from './profile.service';

/**
 * Pharos İç Sistemler Platformu — Kişisel Çalışma Alanı (Self-Service) API
 * Tüm uçlar yalnızca oturum açmış kullanıcının JWT kimliği (req.user.id) üzerinden çalışır.
 * Path parametresinde userId bulunmadığından IDOR erişimi mümkün değildir.
 */
@Controller('profile/me')
@UseGuards(JwtAuthGuard)
export class ProfileController {
    constructor(private readonly profileService: ProfileService) {}

    @Get('workspace')
    getWorkspace(@Request() req: any, @Query('module') module?: string) {
        return this.profileService.getWorkspace(req.user, module);
    }

    @Patch()
    updateMyProfile(@Request() req: any, @Body() body: any) {
        return this.profileService.updateMyProfile(req.user, body);
    }

    @Post('leaves')
    createMyLeave(@Request() req: any, @Body() body: any) {
        return this.profileService.createMyLeave(req.user, body);
    }

    @Delete('leaves/:id')
    cancelMyLeave(@Request() req: any, @Param('id') id: string) {
        return this.profileService.cancelMyLeave(req.user, id);
    }

    @Post('trainings')
    createMyTraining(@Request() req: any, @Body() body: any) {
        return this.profileService.createMyTraining(req.user, body);
    }

    @Delete('trainings/:id')
    deleteMyTraining(@Request() req: any, @Param('id') id: string) {
        return this.profileService.deleteMyTraining(req.user, id);
    }

    @Post('certificates')
    createMyCertificate(@Request() req: any, @Body() body: any) {
        return this.profileService.createMyCertificate(req.user, body);
    }

    @Delete('certificates/:id')
    deleteMyCertificate(@Request() req: any, @Param('id') id: string) {
        return this.profileService.deleteMyCertificate(req.user, id);
    }

    @Post('experiences')
    createMyExperience(@Request() req: any, @Body() body: any) {
        return this.profileService.createMyExperience(req.user, body);
    }

    @Delete('experiences/:id')
    deleteMyExperience(@Request() req: any, @Param('id') id: string) {
        return this.profileService.deleteMyExperience(req.user, id);
    }

    @Post('education')
    createMyEducation(@Request() req: any, @Body() body: any) {
        return this.profileService.createMyEducation(req.user, body);
    }

    @Delete('education/:id')
    deleteMyEducation(@Request() req: any, @Param('id') id: string) {
        return this.profileService.deleteMyEducation(req.user, id);
    }

    @Post('timesheets')
    createMyTimesheet(@Request() req: any, @Body() body: any) {
        return this.profileService.createMyTimesheet(req.user, body);
    }

    @Post('timesheets/:id/submit')
    submitMyTimesheet(@Request() req: any, @Param('id') id: string) {
        return this.profileService.submitMyTimesheet(req.user, id);
    }

    @Delete('timesheets/:id')
    deleteMyTimesheet(@Request() req: any, @Param('id') id: string) {
        return this.profileService.deleteMyTimesheet(req.user, id);
    }

    @Post('independence')
    createMyIndependence(@Request() req: any, @Body() body: any) {
        return this.profileService.createMyIndependence(req.user, body);
    }

    @Post('change-password')
    changeMyPassword(@Request() req: any, @Body() body: { currentPassword: string; newPassword: string }) {
        return this.profileService.changeMyPassword(req.user, body.currentPassword, body.newPassword);
    }
}

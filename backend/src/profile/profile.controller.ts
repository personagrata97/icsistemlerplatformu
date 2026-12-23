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
import { BirimeAcik } from '../auth/decorators/unit-access.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ProfileService } from './profile.service';
import { BeyanOlusturDto } from '../audit/dto/independence.dto';
import { OturumYeterli } from '../auth/decorators/permissions.decorator';

/**
 * Pharos İç Sistemler Platformu — Kişisel Çalışma Alanı (Self-Service) API
 * Tüm uçlar yalnızca oturum açmış kullanıcının JWT kimliği (req.user.id) üzerinden çalışır.
 * Path parametresinde userId bulunmadığından IDOR erişimi mümkün değildir.
 */
@BirimeAcik()
@Controller('profile/me')
@UseGuards(JwtAuthGuard)
export class ProfileController {
    constructor(private readonly profileService: ProfileService) {}

    @Get('workspace')
    @OturumYeterli()
    getWorkspace(@Request() req: any, @Query('module') module?: string) {
        return this.profileService.getWorkspace(req.user, module);
    }

    @Patch()
    @OturumYeterli()
    updateMyProfile(@Request() req: any, @Body() body: any) {
        return this.profileService.updateMyProfile(req.user, body);
    }

    @Post('leaves')
    @OturumYeterli()
    createMyLeave(@Request() req: any, @Body() body: any) {
        return this.profileService.createMyLeave(req.user, body);
    }

    @Delete('leaves/:id')
    @OturumYeterli()
    cancelMyLeave(@Request() req: any, @Param('id') id: string) {
        return this.profileService.cancelMyLeave(req.user, id);
    }

    @Post('trainings')
    @OturumYeterli()
    createMyTraining(@Request() req: any, @Body() body: any) {
        return this.profileService.createMyTraining(req.user, body);
    }

    @Delete('trainings/:id')
    @OturumYeterli()
    deleteMyTraining(@Request() req: any, @Param('id') id: string) {
        return this.profileService.deleteMyTraining(req.user, id);
    }

    @Post('certificates')
    @OturumYeterli()
    createMyCertificate(@Request() req: any, @Body() body: any) {
        return this.profileService.createMyCertificate(req.user, body);
    }

    @Delete('certificates/:id')
    @OturumYeterli()
    deleteMyCertificate(@Request() req: any, @Param('id') id: string) {
        return this.profileService.deleteMyCertificate(req.user, id);
    }

    @Post('experiences')
    @OturumYeterli()
    createMyExperience(@Request() req: any, @Body() body: any) {
        return this.profileService.createMyExperience(req.user, body);
    }

    @Delete('experiences/:id')
    @OturumYeterli()
    deleteMyExperience(@Request() req: any, @Param('id') id: string) {
        return this.profileService.deleteMyExperience(req.user, id);
    }

    @Post('education')
    @OturumYeterli()
    createMyEducation(@Request() req: any, @Body() body: any) {
        return this.profileService.createMyEducation(req.user, body);
    }

    @Delete('education/:id')
    @OturumYeterli()
    deleteMyEducation(@Request() req: any, @Param('id') id: string) {
        return this.profileService.deleteMyEducation(req.user, id);
    }

    @Post('timesheets')
    @OturumYeterli()
    createMyTimesheet(@Request() req: any, @Body() body: any) {
        return this.profileService.createMyTimesheet(req.user, body);
    }

    @Post('timesheets/:id/submit')
    @OturumYeterli()
    submitMyTimesheet(@Request() req: any, @Param('id') id: string) {
        return this.profileService.submitMyTimesheet(req.user, id);
    }

    @Delete('timesheets/:id')
    @OturumYeterli()
    deleteMyTimesheet(@Request() req: any, @Param('id') id: string) {
        return this.profileService.deleteMyTimesheet(req.user, id);
    }

    @Post('independence')
    @OturumYeterli()
    createMyIndependence(@Request() req: any, @Body() body: BeyanOlusturDto) {
        return this.profileService.createMyIndependence(req.user, body);
    }
}

import { Controller, Get, Param, Request, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JobProgressService } from './job-progress.service';
import { OturumYeterli } from '../auth/decorators/permissions.decorator';

@Controller('jobs')
@UseGuards(JwtAuthGuard)
@SkipThrottle()
export class JobProgressController {
    constructor(private readonly jobProgress: JobProgressService) {}

    @Get(':jobId')
    @OturumYeterli()
    getStatus(@Param('jobId') jobId: string, @Request() req: any) {
        return this.jobProgress.get(jobId, req.user);
    }
}

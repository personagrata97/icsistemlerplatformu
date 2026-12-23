import { Controller, Get, Param, Request } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { JobProgressService } from './job-progress.service';
import { OturumYeterli } from '../auth/decorators/permissions.decorator';

@Controller('jobs')
@SkipThrottle()
export class JobProgressController {
    constructor(private readonly jobProgress: JobProgressService) {}

    @Get(':jobId')
    @OturumYeterli()
    getStatus(@Param('jobId') jobId: string, @Request() req: any) {
        return this.jobProgress.get(jobId, req.user);
    }
}

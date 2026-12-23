import {
    Controller,
    Get,
    Post,
    Put,
    Delete,
    Body,
    Param,
    Query,
    UseGuards,
    Request,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { QualityService } from './quality.service';

@Controller('audit/quality')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class QualityController {
    constructor(private readonly qualityService: QualityService) { }

    // ==================== METRICS ====================

    @Get('metrics')
    @RequirePermissions('AUDIT:VIEW')
    getMetrics(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
        @Query('period') period?: string,
    ) {
        return this.qualityService.getMetrics(period, {
            page: page ? parseInt(page, 10) : undefined,
            pageSize: pageSize ? parseInt(pageSize, 10) : undefined,
            sortBy,
            sortDir,
        });
    }

    @Get('metrics/:id')
    @RequirePermissions('AUDIT:VIEW')
    getMetric(@Param('id') id: string) {
        return this.qualityService.getMetricById(id);
    }

    @Post('metrics')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    createMetric(@Body() data: any, @Request() req: any) {
        return this.qualityService.createMetric(data, req.user);
    }

    @Put('metrics/:id')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    updateMetric(@Param('id') id: string, @Body() data: any, @Request() req: any) {
        return this.qualityService.updateMetric(id, data, req.user);
    }

    @Delete('metrics/:id')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    deleteMetric(@Param('id') id: string, @Request() req: any) {
        return this.qualityService.deleteMetric(id, req.user);
    }

    // ==================== ASSESSMENTS ====================

    @Get('assessments')
    @RequirePermissions('AUDIT:VIEW')
    getAssessments(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
        @Query('type') type?: string,
    ) {
        return this.qualityService.getAssessments(type, {
            page: page ? parseInt(page, 10) : undefined,
            pageSize: pageSize ? parseInt(pageSize, 10) : undefined,
            sortBy,
            sortDir,
        });
    }

    @Get('assessments/:id')
    @RequirePermissions('AUDIT:VIEW')
    getAssessment(@Param('id') id: string) {
        return this.qualityService.getAssessmentById(id);
    }

    @Post('assessments')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    createAssessment(@Body() data: any, @Request() req: any) {
        return this.qualityService.createAssessment(data, req.user);
    }

    @Put('assessments/:id')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    updateAssessment(@Param('id') id: string, @Body() data: any, @Request() req: any) {
        return this.qualityService.updateAssessment(id, data, req.user);
    }

    @Delete('assessments/:id')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    deleteAssessment(@Param('id') id: string, @Request() req: any) {
        return this.qualityService.deleteAssessment(id, req.user);
    }

    // ==================== ACTIONS ====================

    @Get('actions')
    @RequirePermissions('AUDIT:VIEW')
    getActions(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
        @Query('assessmentId') assessmentId?: string,
        @Query('status') status?: string,
    ) {
        return this.qualityService.getActions(assessmentId, status, {
            page: page ? parseInt(page, 10) : undefined,
            pageSize: pageSize ? parseInt(pageSize, 10) : undefined,
            sortBy,
            sortDir,
        });
    }

    @Get('actions/:id')
    @RequirePermissions('AUDIT:VIEW')
    getAction(@Param('id') id: string) {
        return this.qualityService.getActionById(id);
    }

    @Post('actions')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    createAction(@Body() data: any, @Request() req: any) {
        return this.qualityService.createAction(data, req.user);
    }

    @Put('actions/:id')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    updateAction(@Param('id') id: string, @Body() data: any, @Request() req: any) {
        return this.qualityService.updateAction(id, data, req.user);
    }

    @Delete('actions/:id')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    deleteAction(@Param('id') id: string, @Request() req: any) {
        return this.qualityService.deleteAction(id, req.user);
    }

    // ==================== STATS ====================

    @Get('stats')
    @RequirePermissions('AUDIT:VIEW')
    getStats() {
        return this.qualityService.getStats();
    }

    @Get('auto-metrics')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    calculateAutoMetrics() {
        return this.qualityService.calculateAutoMetrics();
    }

    // ==================== QUALITY REVIEWS ====================

    @Get('checklist-templates')
    @RequirePermissions('AUDIT:VIEW')
    getChecklistTemplates() {
        return this.qualityService.getChecklistTemplates();
    }

    @Get('reviews')
    @RequirePermissions('AUDIT:VIEW')
    getReviewsByAudit(@Query('auditId') auditId?: string) {
        return this.qualityService.getReviewsByAudit(auditId);
    }

    @Post('reviews')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    createReview(@Body() body: { auditId: string, tur: string }, @Request() req: any) {
        return this.qualityService.createReview(body, req.user);
    }

    @Post('reviews/create-from-checklist')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    createFromChecklist(@Body() body: { auditId: string, tur: string }, @Request() req: any) {
        return this.qualityService.createFromChecklist(body.auditId, body, req.user);
    }

    @Post('reviews/:reviewId/items')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    addReviewItem(@Param('reviewId') reviewId: string, @Body() body: any, @Request() req: any) {
        return this.qualityService.addReviewItem(reviewId, body, req.user);
    }

    @Put('review-items/:itemId')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    updateReviewItem(@Param('itemId') itemId: string, @Body() body: any, @Request() req: any) {
        return this.qualityService.updateReviewItem(itemId, body, req.user);
    }

    @Post('reviews/:reviewId/complete')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    completeReview(@Param('reviewId') reviewId: string, @Body() body: { genelSonuc: string, ozet?: string }, @Request() req: any) {
        return this.qualityService.completeReview(reviewId, body, req.user);
    }

    // ==================== IIA GIAS 2024 ====================

    @Post('seed-gias-2024')
    @RequirePermissions('AUDIT:QUALITY_MANAGE')
    seedGias2024(@Request() req: any) {
        return this.qualityService.seedGias2024Checklist(req.user);
    }

    @Get('annual-assurance')
    @RequirePermissions('AUDIT:VIEW')
    getAnnualAssurance(@Query('year') year?: string) {
        return this.qualityService.getAnnualAssuranceSummary(year ? parseInt(year, 10) : undefined);
    }
}

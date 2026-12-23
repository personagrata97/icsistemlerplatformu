import {
    BadRequestException, Body, Controller, Delete, Get, Param, Post, Put, Query, Request, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { IndependenceGuard } from '../auth/guards/independence.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { validateUploadedFileSecurity } from '../common/file-security.validator';
import { CalculateSampleSizeDto, DatabaseSampleDto, FileSampleConfigDto, RecordSampleResultsDto } from './dto/sampling.dto';
import { SamplingService } from './sampling.service';

const EVREN_UZANTILARI = ['.xlsx', '.xls', '.csv'];
const evrenDosyasi = () => FileInterceptor('file', { limits: { fieldSize: 1024 * 1024, fileSize: 50 * 1024 * 1024 } });

function dosyaKontrol(file: Express.Multer.File | undefined): Express.Multer.File {
    if (!file) throw new BadRequestException('Evren dosyası yüklenmedi.');
    validateUploadedFileSecurity(file, EVREN_UZANTILARI);
    return file;
}

function hataMesajlari(hatalar: ValidationError[]): string[] {
    return hatalar.flatMap(h => [...Object.values(h.constraints ?? {}), ...hataMesajlari(h.children ?? [])]);
}

@Controller('audit/sampling')
@UseGuards(JwtAuthGuard, PermissionsGuard, IndependenceGuard)
export class SamplingController {
    constructor(private readonly samplingService: SamplingService) { }

    @Get()
    @RequirePermissions('AUDIT:VIEW')
    getAll(
        @Query('page') page?: string,
        @Query('pageSize') pageSize?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortDir') sortDir?: 'asc' | 'desc',
        @Query('auditId') auditId?: string,
        @Query('method') method?: string,
        @Query('status') status?: string,
        @Query('conclusions') conclusions?: string,
        @Query('search') search?: string,
    ) {
        return this.samplingService.getAll({
            page: page ? parseInt(page, 10) : undefined,
            pageSize: pageSize ? parseInt(pageSize, 10) : undefined,
            sortBy, sortDir, auditId, method, status, conclusions, search,
        });
    }

    @Get('stats/summary')
    @RequirePermissions('AUDIT:VIEW')
    getStats() {
        return this.samplingService.getStats();
    }

    @Get('rules')
    @RequirePermissions('AUDIT:VIEW')
    getRules() {
        return this.samplingService.getRules();
    }

    @Get(':id')
    @RequirePermissions('AUDIT:VIEW')
    getById(@Param('id') id: string) {
        return this.samplingService.getById(id);
    }

    @Post('calculate')
    @RequirePermissions('AUDIT:VIEW')
    calculateSampleSize(@Body() dto: CalculateSampleSizeDto) {
        return this.samplingService.calculateSampleSize(dto);
    }

    @Post('from-file')
    @RequirePermissions('AUDIT:CREATE')
    @UseInterceptors(evrenDosyasi())
    async createFromFile(@Body('config') config: string, @UploadedFile() file: Express.Multer.File, @Request() req: any) {
        dosyaKontrol(file);
        let ham: unknown;
        try {
            ham = JSON.parse(config);
        } catch {
            throw new BadRequestException('Örneklem parametreleri okunamadı.');
        }
        const dto = plainToInstance(FileSampleConfigDto, ham);
        const hatalar = await validate(dto ?? {}, { whitelist: true });
        if (hatalar.length > 0) throw new BadRequestException(hataMesajlari(hatalar));
        return this.samplingService.createFromFile(dto, file, req.user);
    }

    @Post('from-database')
    @RequirePermissions('AUDIT:CREATE')
    createFromDatabase(@Body() dto: DatabaseSampleDto, @Request() req: any) {
        return this.samplingService.createFromDatabase(dto, req.user);
    }

    @Post(':id/verify')
    @RequirePermissions('AUDIT:VIEW')
    @UseInterceptors(evrenDosyasi())
    verifySelection(@Param('id') id: string, @UploadedFile() file: Express.Multer.File) {
        return this.samplingService.verifySelection(id, dosyaKontrol(file));
    }

    @Put(':id/results')
    @RequirePermissions('AUDIT:EDIT')
    recordResults(@Param('id') id: string, @Body() dto: RecordSampleResultsDto, @Request() req: any) {
        return this.samplingService.recordResults(id, dto, req.user);
    }

    @Post(':id/convert-to-finding')
    @RequirePermissions('AUDIT:EDIT')
    convertToFinding(@Param('id') id: string, @Request() req: any) {
        return this.samplingService.convertToFinding(id, req.user);
    }

    @Delete(':id')
    @RequirePermissions('AUDIT:EDIT')
    delete(@Param('id') id: string, @Request() req: any) {
        return this.samplingService.delete(id, req.user);
    }
}

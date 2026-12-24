import { Body, Controller, Post, Request, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { belgeyiGonder } from '../common/belge/gonder';
import { BilgiNotuService } from './bilgi-notu.service';
import { BilgiNotuDto } from './dto/bilgi-notu.dto';

@Controller('audit/bilgi-notu')
export class BilgiNotuController {
    constructor(private readonly bilgiNotu: BilgiNotuService) { }

    @Post()
    @RequirePermissions('AUDIT:EXPORT')
    async olustur(@Body() dto: BilgiNotuDto, @Request() req: any, @Res() res: Response) { belgeyiGonder(res, await this.bilgiNotu.olustur(dto, req.user)); }
}

import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { OturumYeterli, RequirePermissions } from '../../auth/decorators/permissions.decorator';
import { isGunuSayisi } from '../is-gunu';
import { TakvimService } from './takvim.service';
import { TatilDto } from './tatil.dto';

const EN_UZUN_ARALIK = 10 * 366 * 86400000;

function gecerliYil(yil: number): number {
    if (yil < 2000 || yil > 2100) throw new BadRequestException('2000 ile 2100 arasında bir yıl seçin.');
    return yil;
}

@Controller('takvim')
export class TakvimController {
    constructor(private readonly takvim: TakvimService) { }

    /** İki tarih arasındaki iş günü sayısı, ilk ve son gün dahil */
    @Get('is-gunu')
    @OturumYeterli()
    isGunu(@Query('ilk') ilk: string, @Query('son') son: string) {
        const [a, b] = [new Date(ilk), new Date(son)];
        const fark = b.getTime() - a.getTime();
        if (Number.isNaN(fark) || fark > EN_UZUN_ARALIK) throw new BadRequestException('Geçerli bir tarih aralığı girin.');
        return { isGunu: isGunuSayisi(a, b) };
    }

    @Get('tatiller')
    @RequirePermissions('ADMIN:PARAM_EDIT')
    listele(@Query('yil', ParseIntPipe) yil: number) {
        return this.takvim.listele(gecerliYil(yil));
    }

    @Post('tatiller/onay/:yil')
    @RequirePermissions('ADMIN:PARAM_EDIT')
    onayla(@Param('yil', ParseIntPipe) yil: number) {
        return this.takvim.onayla(gecerliYil(yil));
    }

    @Post('tatiller')
    @RequirePermissions('ADMIN:PARAM_EDIT')
    ekle(@Body() dto: TatilDto) {
        return this.takvim.kaydet(dto);
    }

    @Put('tatiller/:id')
    @RequirePermissions('ADMIN:PARAM_EDIT')
    guncelle(@Param('id') id: string, @Body() dto: TatilDto) {
        return this.takvim.kaydet(dto, id);
    }

    @Delete('tatiller/:id')
    @RequirePermissions('ADMIN:PARAM_EDIT')
    sil(@Param('id') id: string) {
        return this.takvim.sil(id);
    }
}

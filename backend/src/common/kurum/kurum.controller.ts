import { Controller, Get, Query, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import * as fs from 'fs';
import { Public } from '../../auth/decorators/public.decorator';
import { pngMi } from '../gorsel';
import { getActiveGovernanceConfig } from '../governance-config.types';
import { kurumSimgesi, kurumTemasi, logoYolu } from './kurum-kimligi';

/** Giriş ekranı ve etik bildirim sayfası da okuduğu için oturumsuz açılır; kurumun görünen kimliğinden ve giriş yönteminden başka bilgi vermez. */
@Controller('kurum')
@Public()
// Her sayfa açılışında okunur; aynı adresten çalışan kullanıcılar birbirinin sınırına takılmasın.
@SkipThrottle()
export class KurumController {
    /** Tarayıcı saklar ama her seferinde değişip değişmediğini sorar; yeni logo hemen görünür. */
    private gonder = (res: Response, tur: string, icerik: Buffer | string) => res.set('Cache-Control', 'no-cache').type(tur).send(icerik);

    @Get('kimlik')
    kimlik() { return { ad: getActiveGovernanceConfig().identity.companyFullName, sirketHesabi: process.env.LDAP_ENABLED === 'true' }; }

    @Get('tema.css')
    tema(@Res() res: Response) { this.gonder(res, 'text/css', kurumTemasi()); }

    @Get('logo')
    logo(@Query('varsayilan') varsayilan: string | undefined, @Res() res: Response) {
        const icerik = fs.readFileSync(logoYolu(varsayilan === '1'));
        this.gonder(res, pngMi(icerik) ? 'image/png' : 'image/jpeg', icerik);
    }

    @Get('simge')
    simge(@Query('varsayilan') varsayilan: string | undefined, @Res() res: Response) {
        const { tur, icerik } = kurumSimgesi(varsayilan === '1');
        this.gonder(res, tur, icerik);
    }
}

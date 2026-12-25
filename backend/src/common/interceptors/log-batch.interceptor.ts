import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { catchError, concatMap, defaultIfEmpty, from, map, Observable, throwError } from 'rxjs';
import { BekleyenKayitlar } from '../logs/bekleyen-kayitlar';
import { PrismaService } from '../prisma.service';
import { istekBaglami } from '../request-context';

const AZAMI_BEKLEME = 1_000;

/** İsteğin işlem kayıtlarını toplayıp yanıttan önce yazar. Uzun süren isteklerde kayıtlar en çok bir saniye bekler. */
@Injectable()
export class LogBatchInterceptor implements NestInterceptor {
    constructor(private readonly prisma: PrismaService) { }

    intercept(_: ExecutionContext, next: CallHandler): Observable<any> {
        const baglam = istekBaglami();
        if (!baglam) return next.handle();
        const bekleyen = baglam.kayitlar = new BekleyenKayitlar();
        let yazim: Promise<void> | null = null;
        const yaz = () => {
            clearTimeout(sure);
            return yazim ??= this.prisma.kayitlariYaz(bekleyen.kapat());
        };
        const sure = setTimeout(yaz, AZAMI_BEKLEME);
        return next.handle().pipe(
            defaultIfEmpty(undefined),
            concatMap(sonuc => from(yaz()).pipe(map(() => sonuc))),
            catchError(hata => from(yaz()).pipe(concatMap(() => throwError(() => hata)))),
        );
    }
}

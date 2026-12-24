import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsString, Length, Matches } from 'class-validator';

export const TATIL_TURLERI = ['Ulusal', 'Dini', 'İdari İzin'];

export class TatilDto {
    @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Geçerli bir tarih girin.' })
    tarih: string;

    @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
    @IsString({ message: 'Tatilin adını girin.' })
    @Length(2, 100, { message: 'Tatilin adı 2 ile 100 karakter arasında olmalıdır.' })
    ad: string;

    @IsIn(TATIL_TURLERI, { message: 'Tatil türünü seçin.' })
    tur: string;

    /** Her yıl aynı tarihte yinelenir (dini bayramlar ve idari izinler yinelenmez) */
    @IsBoolean({ message: 'Her yıl yinelenip yinelenmediğini belirtin.' })
    herYil: boolean;
}

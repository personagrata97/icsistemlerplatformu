import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
    @IsString({ message: 'Kullanıcı adı geçersiz.' })
    @IsNotEmpty({ message: 'Kullanıcı adı boş bırakılamaz.' })
    username: string;

    @IsString({ message: 'Şifre geçersiz.' })
    @IsNotEmpty({ message: 'Şifre boş bırakılamaz.' })
    password: string;
}

/** Şifrenin başındaki ve sonundaki boşluk da şifrenin parçasıdır, atılmaz. */
export class SifreDegistirDto {
    @IsString({ message: 'Şu anki şifre geçersiz.' })
    @IsNotEmpty({ message: 'Şu anki şifrenizi yazın.' })
    @MaxLength(200, { message: 'Şifre çok uzun.' })
    eski: string;

    @IsString({ message: 'Yeni şifre geçersiz.' })
    @IsNotEmpty({ message: 'Yeni şifrenizi yazın.' })
    @MaxLength(200, { message: 'Şifre çok uzun.' })
    yeni: string;
}

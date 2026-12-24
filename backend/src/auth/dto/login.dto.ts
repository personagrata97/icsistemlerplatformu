import { IsString, IsNotEmpty } from 'class-validator';

export class LoginDto {
    @IsString({ message: 'Kullanıcı adı geçersiz.' })
    @IsNotEmpty({ message: 'Kullanıcı adı boş bırakılamaz.' })
    username: string;

    @IsString({ message: 'Şifre geçersiz.' })
    @IsNotEmpty({ message: 'Şifre boş bırakılamaz.' })
    password: string;
}

import { Kimlik, Kimlikler, Liste, Metin, Secenek } from '../../common/alanlar';

export class RolOlusturDto {
    @Kimlik('Rol kodu', { zorunlu: true }) code: string;
    @Metin('Rol adı', { zorunlu: true, enFazla: 100 }) name: string;
    @Metin('Açıklama', { enFazla: 500 }) description?: string;
}

export class RolSilDto {
    @Metin('Silme gerekçesi', { zorunlu: true, enFazla: 1000 }) reason: string;
}

export class RolYetkisiDto {
    @Kimlik('Yetki', { zorunlu: true }) permissionId: string;
    @Secenek('Yetki kapsamı', ['OWN', 'DEPARTMENT', 'ALL'], { zorunlu: true }) scope: string;
}

export class RolYetkileriDto {
    @Liste('Yetkiler', () => RolYetkisiDto, { zorunlu: true }) permissions: RolYetkisiDto[];
}

export class KullaniciRolleriDto {
    @Kimlikler('Roller', { enCok: 50 }) roleIds: string[];
}

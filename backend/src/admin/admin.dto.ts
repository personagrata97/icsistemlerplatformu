import { Kimlik, Kimlikler, EvetHayir, Liste, Metin, Sayi, Secenek } from '../common/alanlar';
import { KisiBilgisiDto, KullaniciAdi } from '../ekip/ekip.dto';

const Gerekce = (zorunlu = true) => Metin('Gerekçe', { zorunlu, enAz: zorunlu ? 10 : undefined, enFazla: 1000 });
export const HESAP_DURUMLARI = ['ETKIN', 'PASIF', 'KILITLI', 'GIRMEDI', 'KULLANILMIYOR'] as const;

export class ListeDto {
    @Sayi('Sayfa', { enAz: 1, tam: true }) page?: number;
    @Sayi('Sayfa boyu', { enAz: 1, enCok: 1000, tam: true }) pageSize?: number;
    @Metin('Sıralama', { enFazla: 40 }) sortBy?: string;
    @Secenek('Sıralama yönü', ['asc', 'desc']) sortDir?: 'asc' | 'desc';
    @Metin('Arama', { enFazla: 200 }) ara?: string;
}
export class KullaniciListesiDto extends ListeDto {
    @Metin('Durum') durum?: string;
    @Metin('Rol', { enFazla: 2000 }) rol?: string;
    @Metin('Birim', { enFazla: 2000 }) birim?: string;
}
export class TalepListesiDto extends ListeDto {
    @Metin('Durum') durum?: string;
    @Metin('Talep türü') tur?: string;
}

export class KullaniciDto extends KisiBilgisiDto {
    @Kimlik('Birim') birimId?: string;
}
export class YeniKullaniciDto extends KullaniciDto {
    @KullaniciAdi() username: string;
    /** Boş gelirse şirket hesapları açıksa şirket hesabı, değilse yerel hesap açılır. */
    @EvetHayir('Yerel hesap') yerel?: boolean;
    @Kimlikler('Roller', { enCok: 50 }) roller?: string[];
    @Gerekce(false) gerekce?: string;
}
export class KullaniciAdiDto {
    @KullaniciAdi() username: string;
    @Gerekce() gerekce: string;
}
export class KullaniciRolleriDto {
    @Kimlikler('Roller', { enCok: 50 }) roller: string[];
    @Gerekce() gerekce: string;
}
export class RolDto {
    @Metin('Rol adı', { zorunlu: true, enAz: 3, enFazla: 100 }) name: string;
    @Metin('Açıklama', { enFazla: 500 }) description?: string;
}
export class YeniRolDto extends RolDto {
    @Kimlik('Örnek alınan rol') kaynakId?: string;
}
export class RolYetkisiDto {
    @Kimlik('Yetki', { zorunlu: true }) permissionId: string;
    @Secenek('Yetki kapsamı', ['OWN', 'DEPARTMENT', 'ALL'], { zorunlu: true }) scope: string;
}
export class RolYetkileriDto {
    @Liste('Yetkiler', () => RolYetkisiDto) yetkiler: RolYetkisiDto[];
    @Gerekce() gerekce: string;
}
export class RolOnizlemeDto {
    @Liste('Yetkiler', () => RolYetkisiDto) yetkiler: RolYetkisiDto[];
}
export class KullaniciOnizlemeDto {
    @Secenek('Talep türü', ['ROL', 'SIFRE', 'KULLANICI_ADI'], { zorunlu: true }) tur: 'ROL' | 'SIFRE' | 'KULLANICI_ADI';
    @Kimlikler('Roller', { enCok: 50 }) roller?: string[];
}
export class TalepSonucuDto {
    @Secenek('İşlem', ['ONAYLA', 'REDDET', 'GERI_CEK'], { zorunlu: true }) islem: 'ONAYLA' | 'REDDET' | 'GERI_CEK';
    @Metin('Not', { enFazla: 1000 }) not?: string;
}

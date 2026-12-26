import { EvetHayir, Kimlik, Metin, Eposta, Secenek } from '../common/alanlar';
import { applyDecorators } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsEmail, IsIn, IsOptional } from 'class-validator';
import { Listeden } from '../common/listeler/listeden';
import { MODUL_KODLARI } from './sema';

const Liste = (ad: string, enCok: number) => applyDecorators(IsOptional(), IsArray({ message: `${ad} geçersiz.` }), ArrayMaxSize(enCok, { message: `${ad} en fazla ${enCok} olabilir.` }));

export class BirimDto {
    @Metin('Birim adı', { zorunlu: true, enAz: 2, enFazla: 200 }) name: string;
    /** Boş bırakılırsa addan üretilir */
    @Metin('Birim kodu', { enFazla: 20 }) code?: string | null;
    @Listeden('Birim türü', 'BIRIM_TURU', { zorunlu: true }) type: string;
    @Kimlik('Bağlı olduğu birim') parentId?: string | null;
    @Liste('Yürüttüğü modüller', 4) @IsIn([...MODUL_KODLARI], { each: true, message: 'Modül geçersiz.' }) moduller?: string[];
    @Kimlik('Birim sorumlusu') sorumluId?: string | null;
    @Kimlik('Vekil') vekilId?: string | null;
    @Eposta('Birim e-postası') eposta?: string | null;
    @Liste('Bilgi için adresler', 20) @IsEmail({}, { each: true, message: 'Bilgi için yazılan adreslerden biri geçerli bir e-posta adresi değil.' }) bilgiEpostalari?: string[];
}
export class BirimPasifDto {
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 1000 }) gerekce: string;
    @Kimlik('Devralacak birim') devirId?: string | null;
}
export class SiraDto { @Secenek('Yön', ['yukari', 'asagi'], { zorunlu: true }) yon: 'yukari' | 'asagi'; }
export class BirimBaglaDto {
    @Metin('Kayıtlardaki ad', { zorunlu: true }) ad: string;
    @Kimlik('Birim', { zorunlu: true }) birimId: string;
}
export class KadroDto {
    @Metin('Ünvan', { zorunlu: true, enAz: 2, enFazla: 120 }) name: string;
    @Secenek('Modül', [...MODUL_KODLARI, 'genel'], { zorunlu: true }) module: string;
}
export class KadroDurumDto { @EvetHayir('Durum', { zorunlu: true }) aktif: boolean; }
export class KadroBaglaDto {
    @Metin('Kişilerdeki ünvan', { zorunlu: true }) ad: string;
    @Kimlik('Ünvan', { zorunlu: true }) kadroId: string;
}

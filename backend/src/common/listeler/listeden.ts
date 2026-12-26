import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsOptional, ValidateBy } from 'class-validator';
import { type ListeKodu, secenekler } from './listeler';

/** Ekrandan yönetilen listeden seçim. "yeni" verilen alan pasif seçeneği kabul etmez. */
export const Listeden = (ad: string, kod: ListeKodu, { zorunlu, yeni }: { zorunlu?: boolean; yeni?: boolean } = {}) => applyDecorators(
    Transform(({ value }) => (value === '' ? null : value)), ...(zorunlu ? [] : [IsOptional()]),
    ValidateBy({ name: 'listeden', validator: { validate: v => secenekler(kod).some(s => s.ad === v && (s.aktif || !yeni)), defaultMessage: () => (zorunlu ? `${ad} seçin.` : `${ad} geçersiz.`) } }),
);

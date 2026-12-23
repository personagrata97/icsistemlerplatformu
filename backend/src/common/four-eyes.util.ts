import { ForbiddenException } from '@nestjs/common';

/**
 * Dört göz ilkesi: işi hazırlayan, aynı işi onaylayamaz.
 * Rol istisnası ve kapatma ayarı yoktur; kişiler ada göre değil kimliğe göre karşılaştırılır.
 */
export const ayniKisiMi = (hazirlayanlar: Array<string | null | undefined>, onaylayanId: string | null | undefined): boolean =>
    Boolean(onaylayanId) && hazirlayanlar.includes(onaylayanId);

export function farkliKisiOlmali(hazirlayanlar: Array<string | null | undefined>, onaylayanId: string | null | undefined, mesaj: string): void {
    if (!onaylayanId || ayniKisiMi(hazirlayanlar, onaylayanId)) throw new ForbiddenException(mesaj);
}

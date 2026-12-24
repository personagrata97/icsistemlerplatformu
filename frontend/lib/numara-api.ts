import { cagir } from './cagir';

/** backend/src/common/numara/numara.ts ile aynı tutulur. */
export const NUMARA_BICIMLERI = ['{ÖNEK}-{YIL}-{SIRA}', '{ÖNEK}.{SIRA}.{YIL}', '{YIL}-{ÖNEK}-{SIRA}'] as const;
export interface NumaraDuzeni {
    anahtar: string; ad: string; modul: 'audit' | 'control' | 'ethics'; onekKaynagi: string | null;
    onek: string; bicim: string; hane: number; ornek: string; duzenleyebilir: boolean;
}
export const numaraYaz = ({ onek, bicim, hane }: Pick<NumaraDuzeni, 'onek' | 'bicim' | 'hane'>) =>
    bicim.replace('{ÖNEK}', onek).replace('{YIL}', String(new Date().getFullYear())).replace('{SIRA}', '1'.padStart(hane, '0'));

export const numaraApi = {
    liste: () => cagir<NumaraDuzeni[]>('numaralar', 'Kayıt numaraları yüklenemedi.'),
    kaydet: ({ anahtar, onek, bicim, hane }: NumaraDuzeni) => cagir(`numaralar/${encodeURIComponent(anahtar)}`, 'Numara düzeni kaydedilemedi.', 'PUT', { onek, bicim, hane }),
};

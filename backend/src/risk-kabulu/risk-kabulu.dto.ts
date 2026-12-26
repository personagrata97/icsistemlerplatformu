import { Metin, Secenek, Tarih } from '../common/alanlar';
import { RISK_KABULU_ISLEMLERI, type RiskKabuluIslemi } from './risk-kabulu-akisi';

export class RiskKabuluTalebiDto {
    @Metin('Aksiyonun neden alınamadığı', { zorunlu: true, enAz: 50, enFazla: 4000 }) gerekce: string;
    @Metin('Riski azaltmak için alınan önlem', { zorunlu: true, enAz: 20, enFazla: 4000 }) onlem: string;
    @Tarih('Kabulün bitiş tarihi', { zorunlu: true }) bitisTarihi: string;
}
export class RiskKabuluIslemDto {
    @Secenek('İşlem', Object.keys(RISK_KABULU_ISLEMLERI), { zorunlu: true }) islem: RiskKabuluIslemi;
    @Metin('Gerekçe', { enFazla: 4000 }) not?: string;
    /** Yalnızca yönetici onayında */
    @Metin('Şifre', { enFazla: 200 }) sifre?: string;
}

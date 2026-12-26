import { gunAnahtari } from '../common/is-gunu';
import { Kimlik, Metin, Secenek, Tarih } from '../common/alanlar';
import { Listeden } from '../common/listeler/listeden';

export const IZIN = { BEKLEMEDE: 'Beklemede', ONAYLI: 'Onaylandı', RET: 'Reddedildi', IPTAL: 'İptal Edildi' } as const;
/** Takvimi dolduran izinler; "Planlandı" eski kayıtlarda bekleyen talep demektir. */
export const BEKLEYEN_IZIN: string[] = [IZIN.BEKLEMEDE, 'Planlandı'];
export const GECERLI_IZIN: string[] = [...BEKLEYEN_IZIN, IZIN.ONAYLI];

/** Bugün izinde olanın onaylı izni */
export const BUGUN_IZINLI = (t = new Date()) => {
    const gun = new Date(`${gunAnahtari(t)}T00:00:00Z`);
    return { isDeleted: false, status: IZIN.ONAYLI as string, startDate: { lte: gun }, endDate: { gte: gun } };
};
/** İzin talebine karar veren modül yöneticisinin yetkisi */
export const IZIN_YONETICISI = { AUDIT: 'AUDIT:STAFF_MANAGE', CONTROL: 'CONTROL:STAFF_MANAGE', RISK: 'RISK:STAFF_MANAGE', SANCTION: 'SANCTION:MATCH_APPROVE' } as const;
export type IzinModulu = keyof typeof IZIN_YONETICISI;
export const IZIN_MODULLERI = Object.keys(IZIN_YONETICISI) as IzinModulu[];

export class IzinDto {
    @Listeden('İzin türü', 'IZIN_TURU', { zorunlu: true }) type: string;
    @Tarih('Başlangıç tarihi', { zorunlu: true }) startDate: string;
    @Tarih('Bitiş tarihi', { zorunlu: true }) endDate: string;
    @Kimlik('Vekil') proxyUserId?: string;
    @Metin('Açıklama', { enFazla: 1000 }) description?: string;
}
export class IzinTalebiDto extends IzinDto {
    @Secenek('Modül', IZIN_MODULLERI, { zorunlu: true }) modul: IzinModulu;
}
export class IzinOnizlemeDto {
    @Secenek('Modül', IZIN_MODULLERI, { zorunlu: true }) modul: IzinModulu;
    @Tarih('Başlangıç tarihi', { zorunlu: true }) startDate: string;
    @Tarih('Bitiş tarihi', { zorunlu: true }) endDate: string;
}
export class EkipIzniDto {
    @Secenek('Modül', IZIN_MODULLERI, { zorunlu: true }) modul: IzinModulu;
}
export class IzinKarariDto {
    @Secenek('Karar', [IZIN.ONAYLI, IZIN.RET, IZIN.IPTAL], { zorunlu: true }) karar: string;
    @Metin('Gerekçe', { enFazla: 1000 }) gerekce?: string;
}

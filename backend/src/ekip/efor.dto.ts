import { Kimlik, Kimlikler, Metin, Sayi, Secenek, Tarih } from '../common/alanlar';
import { BadRequestException } from '@nestjs/common';
import type { ListeKodu } from '../common/listeler/listeler';

export const EFOR = { TASLAK: 'Taslak', ONAYDA: 'Onay Bekliyor', ONAYLI: 'Onaylandı', REVIZYON: 'Revizyon Gerekli' } as const;
/** Kişinin değiştirebildiği, silebildiği ve onaya gönderebildiği kayıtlar */
export const ACIK_EFOR: string[] = [EFOR.TASLAK, EFOR.REVIZYON];

/** Efor güne çevrilirken bir gün sayılan süre */
export const GUNLUK_SAAT = 8;

/** Her modülün çalışma türleri ayrı listededir (src/common/listeler). */
export const CALISMA_LISTESI = { AUDIT: 'CALISMA_TURU_AUDIT', CONTROL: 'CALISMA_TURU_CONTROL' } as const satisfies Record<string, ListeKodu>;
export type EforModulu = keyof typeof CALISMA_LISTESI;
export const EFOR_MODULLERI = Object.keys(CALISMA_LISTESI) as EforModulu[];
export const EFOR_YONETICISI = { AUDIT: 'AUDIT:STAFF_MANAGE', CONTROL: 'CONTROL:STAFF_MANAGE' } as const;

export class EforDto {
    @Secenek('Modül', EFOR_MODULLERI, { zorunlu: true }) modul: EforModulu;
    @Tarih('Tarih', { zorunlu: true }) date: string;
    @Sayi('Süre', { zorunlu: true, enAz: 0.25, enCok: 24 }) hours: number;
    @Metin('Çalışma türü', { zorunlu: true, enFazla: 100 }) activityType: string;
    @Kimlik('Denetim') auditId?: string;
    @Metin('Açıklama', { enFazla: 1000 }) description?: string;
}
export class YeniEforDto extends EforDto {
    /** Verilirse aradaki her iş gününe aynı kayıt açılır */
    @Tarih('Bitiş tarihi') endDate?: string;
}
export class EforSorgusu {
    @Secenek('Modül', EFOR_MODULLERI, { zorunlu: true }) modul: EforModulu;
    @Metin('Ay', { enFazla: 7 }) ay?: string;
}
export class EforSecimiDto {
    @Kimlikler('Efor kaydı', { zorunlu: true }) kayitlar: string[];
}
export class EforKarariDto extends EforSecimiDto {
    @Secenek('Modül', EFOR_MODULLERI, { zorunlu: true }) modul: EforModulu;
    @Secenek('Karar', [EFOR.ONAYLI, EFOR.REVIZYON], { zorunlu: true }) karar: string;
    @Metin('Gerekçe', { enFazla: 1000 }) gerekce?: string;
}

/** "2026-12" ayının ilk ve son günü */
export function ayAraligi(ay: string) {
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(ay)) throw new BadRequestException('Ay geçersiz.');
    const [yil, sira] = ay.split('-').map(Number);
    return { gte: `${ay}-01`, lte: new Date(Date.UTC(yil, sira, 0)).toISOString().slice(0, 10) };
}

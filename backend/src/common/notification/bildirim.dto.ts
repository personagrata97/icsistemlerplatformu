import { Metin, Sayi, Secenek } from '../alanlar';

export const BILDIRIM_MODULLERI = ['audit', 'control', 'risk', 'sanction', 'settings'] as const;

export class BildirimModuluDto {
    @Secenek('Modül', BILDIRIM_MODULLERI) module?: string;
}

export class BildirimListesiDto extends BildirimModuluDto {
    @Sayi('Sayfa', { enAz: 1, tam: true }) page?: number;
    @Sayi('Sayfa büyüklüğü', { enAz: 1, enCok: 100, tam: true }) pageSize?: number;
    @Metin('Arama', { enFazla: 200 }) ara?: string;
    @Metin('Durum', { enFazla: 50 }) durum?: string;
    @Metin('Konu', { enFazla: 1000 }) konu?: string;
}

import { EvetHayir, Kimlik, Kimlikler, Liste, Metin, Nesne, SayiTablosu, Tarih } from '../alanlar';

export class EkOnayVerDto {
    @Kimlik('İşlem', { zorunlu: true }) islem: string;
    @Metin('Değerlendirme notu', { enFazla: 4000 }) not?: string;
}

class EkOnayAdimiDto {
    /** Yeni eklenen adımda boştur */
    @Kimlik('Adım') id?: string | null;
    @Kimlik('İşlem', { zorunlu: true }) islem: string;
    @Metin('Onayın adı', { zorunlu: true, enAz: 3, enFazla: 60 }) ad: string;
    @Kimlikler('Onayı verecek rol', { zorunlu: true, enCok: 10 }) roller: string[];
}
class AkisAyariDto {
    @Liste('Ek onaylar', () => EkOnayAdimiDto, { enCok: 30 }) ekOnaylar: EkOnayAdimiDto[];
    @SayiTablosu('Notun en az uzunluğu', { enAz: 1, enCok: 500 }) notlar: Record<string, number>;
    @SayiTablosu('Hatırlatma günü', { enAz: 1, enCok: 60 }) hatirlatmalar: Record<string, number>;
    @SayiTablosu('Kuralın değeri', { enAz: 0, enCok: 10000 }) kurallar?: Record<string, number>;
}
export class AkisOnizleDto {
    @Nesne('İş akışı', () => AkisAyariDto, { zorunlu: true }) ayar: AkisAyariDto;
}
export class AkisKaydetDto extends AkisOnizleDto {
    @Metin('Gerekçe', { zorunlu: true, enAz: 10, enFazla: 1000 }) gerekce: string;
    @Tarih('Yürürlük tarihi') yururluk?: string | null;
    @EvetHayir('Açık kayıtlar', { zorunlu: true }) acikKayitlar: boolean;
}

import { EvetHayir, Kismi, Metin, Metinler, Sayi, Secenek, Tarih } from '../../common/alanlar';

export const YAZI_TURU = ['ASSIGNMENT_LETTER', 'OPENING_SCOPE_LETTER', 'NOTIFICATION', 'DRAFT_REPORT', 'FINAL_REPORT', 'OTHER'];
export const YAZI_DURUMU = { TASLAK: 'Taslak', GONDERILDI: 'Gönderildi' } as const;
export const TOPLANTI_DURUMU = { PLANLANDI: 'Planlandı', GERCEKLESTI: 'Gerçekleşti', IPTAL: 'İptal Edildi' } as const;

export class YaziDto {
    @Secenek('Yazı türü', YAZI_TURU, { zorunlu: true })
    type: string;

    @Metin('Konu', { zorunlu: true, enFazla: 500 })
    subject: string;

    @Metin('İçerik', { zorunlu: true, enFazla: 20000 })
    content: string;

    @Secenek('Durum', Object.values(YAZI_DURUMU))
    status?: string | null;

    /** Gönderilirken e-posta da çıkar; kapalıysa yazı sistem dışında iletilmiş sayılır. */
    @EvetHayir('E-posta gönderimi')
    epostayla?: boolean;
}
export class YaziGuncelleDto extends Kismi(YaziDto) { }

export class ToplantiDto {
    @Secenek('Toplantı türü', ['OPENING', 'INTERIM', 'CLOSING'], { zorunlu: true })
    type: string;

    @Metin('Toplantı başlığı', { zorunlu: true })
    title: string;

    @Tarih('Toplantı tarihi', { zorunlu: true })
    meetingDate: string;

    @Sayi('Toplantı süresi', { tam: true, enAz: 5, enCok: 720 })
    dakika?: number;

    /** Takvim daveti gidecek adresler; boşsa davet gönderilmez, gönderilmişse iptal edilir. */
    @Metinler('Davetliler', { enCok: 100, enFazla: 200 })
    davetliler?: string[];

    @Metin('Yer')
    location?: string | null;

    @Metin('Gündem', { enFazla: 4000 })
    agenda?: string | null;

    @Metin('Görüşülenler ve kararlar', { enFazla: 20000 })
    minutes?: string | null;

    @Metin('Katılımcılar', { enFazla: 4000 })
    attendees?: string | null;

    @Secenek('Durum', Object.values(TOPLANTI_DURUMU), { zorunlu: true })
    status: string;
}
export class YaziTaslagiDto {
    @Secenek('Yazı türü', YAZI_TURU, { zorunlu: true })
    tur: string;
}

export class ToplantiGuncelleDto extends Kismi(ToplantiDto) { }

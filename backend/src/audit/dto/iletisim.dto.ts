import { Kismi, Metin, Secenek, Tarih } from '../../common/alanlar';

export const YAZI_TURU = ['ASSIGNMENT_LETTER', 'OPENING_SCOPE_LETTER', 'NOTIFICATION', 'DRAFT_REPORT', 'FINAL_REPORT', 'OTHER'];
export const YAZI_DURUMU = { TASLAK: 'Taslak', GONDERILDI: 'Gönderildi' } as const;
export const TOPLANTI_DURUMU = { PLANLANDI: 'Planlandı', GERCEKLESTI: 'Gerçekleşti', IPTAL: 'İptal' } as const;

export class YaziDto {
    @Secenek('Yazı türü', YAZI_TURU, { zorunlu: true })
    type: string;

    @Metin('Konu', { zorunlu: true, enFazla: 500 })
    subject: string;

    @Metin('İçerik', { zorunlu: true, enFazla: 20000 })
    content: string;

    @Secenek('Durum', Object.values(YAZI_DURUMU))
    status?: string | null;
}
export class YaziGuncelleDto extends Kismi(YaziDto) { }

export class ToplantiDto {
    @Secenek('Toplantı türü', ['OPENING', 'INTERIM', 'CLOSING'], { zorunlu: true })
    type: string;

    @Metin('Toplantı başlığı', { zorunlu: true })
    title: string;

    @Tarih('Toplantı tarihi', { zorunlu: true })
    meetingDate: string;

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
export class ToplantiGuncelleDto extends Kismi(ToplantiDto) { }

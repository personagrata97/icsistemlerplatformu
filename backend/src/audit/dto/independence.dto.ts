import { EvetHayir, Kimlik, Kimlikler, Metin, Sayi, Secenek } from '../../common/alanlar';

/** Yıl gövdede bulunmaz: beyan yalnızca içinde bulunulan yıl için verilir, geçmiş yıla sonradan beyan yazılamaz. */
export class BeyanVerDto {
    /** Boşsa yıllık beyan */
    @Kimlik('Denetim') auditId?: string | null;
    @EvetHayir('Mali ilişki') hasFinancialLink?: boolean;
    @EvetHayir('Yakınlık') hasFamilyLink?: boolean;
    @EvetHayir('Önceki görev') hasPreviousRole?: boolean;
    @EvetHayir('Başka durum') hasOtherIssue?: boolean;
    @Kimlikler('İlgili birimler', { enCok: 50 }) birimler?: string[];
    @Metin('Açıklama', { enFazla: 4000 }) aciklama?: string | null;
    @Metin('Şifre', { zorunlu: true, enFazla: 200 }) sifre: string;
}

export class BeyanKarariDto {
    @Secenek('Karar', ['GOREV_ALABILIR', 'GOREV_ALAMAZ'], { zorunlu: true }) karar: 'GOREV_ALABILIR' | 'GOREV_ALAMAZ';
    @Metin('Gerekçe', { enFazla: 2000 }) gerekce?: string | null;
}

export class BeyanYiliDto {
    @Sayi('Yıl', { zorunlu: true, enAz: 2000, enCok: 2100, tam: true }) yil: number;
}

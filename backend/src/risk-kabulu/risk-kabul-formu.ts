import { belgeKur, durumRengi, riskRengi } from '../common/belge/belge';
import { belgeKaydet } from '../common/belge/belge-kaydi';
import type { BelgeYazici } from '../common/belge/word';
import { tarihSaatYaz, tarihYaz } from '../common/tarih';
import { makamliUnvan } from '../imza/imza.service';
import { RISK_KABULU_ADI, TALEP_SURUYOR } from './risk-kabulu-akisi';

interface FormKisisi { displayName: string; title: string | null }
export interface FormKaydi {
    kaynak: string; kayitNo: string | null; konu: string; seviye: string; birim: string; durum: string; gerekce: string; onlem: string; bitisTarihi: Date; created_at: Date;
    isteyen: FormKisisi; gorus: string | null; gorusMetni: string | null; gorusVeren: FormKisisi | null; gorusTarihi: Date | null; sonucNotu: string | null; sonucTarihi: Date | null; sonucVeren: string | null; sonucVerenUnvan: string | null;
    onaylar: { makam: string; ad: string; unvan: string | null; tarih: string; not: string }[];
}

/** Makam ünvanı da anlatıyorsa ünvan ayrıca yazılmaz. */
const unvanVeMakam = (o: { ad: string; unvan: string | null; makam: string }) => [o.ad, ...makamliUnvan(o.unvan, o.makam)].filter(Boolean).join(', ');

export const FORM_ADI = 'Risk Kabul Formu';

const ayar = (k: FormKaydi, birim: string) => ({ ad: FORM_ADI, kayit: [k.kayitNo, k.birim].filter(Boolean).join(' · '), birim });

function talebiYaz(b: BelgeYazici, k: FormKaydi, tespit: string | undefined, durum?: string) {
    b.belgeBasligi(k.konu, FORM_ADI);
    b.bilgi([
        [k.kaynak === 'TEFTIS' ? 'Bulgu No' : 'Eksiklik No', k.kayitNo], ['Birim', k.birim], ['Risk Seviyesi', k.seviye, riskRengi(k.seviye)],
        ['Talep Eden', [k.isteyen.displayName, k.isteyen.title].filter(Boolean).join(', ')], ['Talep Tarihi', tarihSaatYaz(k.created_at)], ['Kabulün Bitiş Tarihi', tarihYaz(k.bitisTarihi)],
        ...(durum ? [['Durum', durum, durumRengi(durum)] as [string, string, ReturnType<typeof durumRengi>]] : []),
    ], { sutun: 3 });
    b.baslik('Birimin Talebi');
    b.alanlar([['Tespit', tespit], ['Kabul Gerekçesi', k.gerekce], ['Alınacak Önlem', k.onlem]]);
    if (!k.gorus) return;
    b.baslik('Risk Yönetiminin Görüşü');
    b.alanlar([
        ['Görüş', k.gorus === 'OLUMLU' ? 'Olumlu' : 'Olumsuz'], ['Gerekçe', k.gorusMetni],
        ['Görüşü Veren', [k.gorusVeren?.displayName, k.gorusVeren?.title].filter(Boolean).join(', ')], ['Tarih', k.gorusTarihi && tarihSaatYaz(k.gorusTarihi)],
    ]);
}

/** Talebin ret, durdurma ya da sona erme sonucu. Olumsuz görüş talebi de bitirir, aynı gerekçe iki kez yazılmaz. */
export function sonucuYaz(b: BelgeYazici, k: FormKaydi) {
    if (!k.sonucNotu || !k.sonucTarihi || k.gorus === 'OLUMSUZ') return;
    b.baslik('Sonuç');
    b.alanlar([['Durum', RISK_KABULU_ADI[k.durum]], ['Gerekçe', k.sonucNotu], ['İşlemi Yapan', [k.sonucVeren, k.sonucVerenUnvan].filter(Boolean).join(', ')], ['Tarih', tarihSaatYaz(k.sonucTarihi)]]);
}

/** Yöneticinin imzalayacağı metin. İmzaya açılınca değişmez. */
export function imzalanacakForm(k: FormKaydi, tespit: string | undefined, birim: string): string {
    const { yazici, metin } = belgeKaydet(ayar(k, birim));
    talebiYaz(yazici, k, tespit);
    return metin();
}

/** İmzaya açılmamış ya da imzalanmadan biten talebin formu */
export function imzasizForm(k: FormKaydi, tespit: string | undefined, birim: string): Promise<Buffer> {
    const b = belgeKur({ ...ayar(k, birim), filigran: TALEP_SURUYOR.includes(k.durum) && 'TASLAK' });
    talebiYaz(b, k, tespit, RISK_KABULU_ADI[k.durum]);
    if (k.onaylar.length) { b.baslik('Yönetici Onayı'); b.alanlar(k.onaylar.flatMap(o => [['Onaylayan', unvanVeMakam(o)], ['Tarih', tarihSaatYaz(new Date(o.tarih))], ['Gerekçe', o.not]] as [string, string][])); }
    sonucuYaz(b, k);
    return b.bitir();
}

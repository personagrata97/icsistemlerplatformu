import type { PrismaService } from '../common/prisma.service';
import { acik } from './yaptirim-tarama.service';

/** Müşterinin künyesi, sözleşmeleri ve son ödemeleri */
export async function musteriKunyesi(prisma: PrismaService, id: string | null) {
    if (!id) return null;
    const m = await prisma.musteri.findUnique({
        where: { musteri_id: id }, include: {
            sozlesmeler: { select: { sozlesme_id: true, toplam_tutar: true, baslangic_tarihi: true, durum: true, fesihTalepTarihi: true, tahsisat_hakedis_tarihi: true, teslim_tarihi_planlanan: true, teslim_tarihi_gerceklesen: true, sube: true, devirler: { select: { id: true, tarih: true, devredenAd: true, devralanAd: true, yakinlik: true }, orderBy: { tarih: 'desc' } } }, orderBy: { baslangic_tarihi: 'desc' }, take: 100 },
            matches: { select: { id: true, durum: true, skor: true, eslesenAd: true, entity: { select: { adSoyad: true, list: { select: { ad: true } } } } }, orderBy: { skor: 'desc' }, take: 20 },
        },
    });
    if (!m) return null;
    const hareketler = await prisma.odemeHareketi.findMany({
        where: { sozlesme: { musteri_id: id } }, orderBy: { tarih: 'desc' }, take: 200,
        select: { hareket_id: true, sozlesme_id: true, tarih: true, tutar: true, tip: true, kanal: true, odeyenAdSoyad: true, alacakliAdSoyad: true, alacakliIban: true },
    });
    return {
        musteri_id: m.musteri_id, ad_soyad: m.ad_soyad, musteriTuru: m.musteriTuru, sube: m.sube, segment: m.segment, uyruk: m.uyruk, dogumTarihi: m.dogumTarihi, pasaportNo: m.pasaportNo,
        tckn: acik(m.tckn), vergiNo: acik(m.vergiNo), telefon: acik(m.telefon), adres: acik(m.adres), meslek: m.meslek, aylikGelir: m.aylikGelir === null ? null : Number(m.aylikGelir), sozlesmeler: m.sozlesmeler.map(s => ({ ...s, toplam_tutar: Number(s.toplam_tutar) })),
        hareketler: hareketler.map(h => ({ ...h, tutar: Number(h.tutar), alacakliIban: acik(h.alacakliIban) })), eslesmeler: m.matches,
    };
}

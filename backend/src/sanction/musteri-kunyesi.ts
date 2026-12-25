import type { PrismaService } from '../common/prisma.service';
import { acik } from './yaptirim-tarama.service';

/** Müşterinin künyesi, sözleşmeleri ve son ödemeleri */
export async function musteriKunyesi(prisma: PrismaService, id: string | null) {
    if (!id) return null;
    const m = await prisma.musteri.findUnique({
        where: { musteri_id: id }, include: {
            sozlesmeler: { select: { sozlesme_id: true, toplam_tutar: true, baslangic_tarihi: true, durum: true, devirVarMi: true, devirTarihi: true, devralanAdSoyad: true, fesihTalepTarihi: true }, orderBy: { baslangic_tarihi: 'desc' }, take: 100 },
            matches: { select: { id: true, durum: true, skor: true, eslesenAd: true, entity: { select: { adSoyad: true, list: { select: { ad: true } } } } }, orderBy: { skor: 'desc' }, take: 20 },
        },
    });
    if (!m) return null;
    const hareketler = await prisma.odemeHareketi.findMany({
        where: { sozlesme: { musteri_id: id } }, orderBy: { tarih: 'desc' }, take: 200,
        select: { hareket_id: true, sozlesme_id: true, tarih: true, tutar: true, tip: true, odemeYonu: true, alacakliAdSoyad: true, alacakliIban: true },
    });
    return {
        musteri_id: m.musteri_id, ad_soyad: m.ad_soyad, musteriTuru: m.musteriTuru, sube: m.sube, segment: m.segment, uyruk: m.uyruk, dogumTarihi: m.dogumTarihi, pasaportNo: m.pasaportNo,
        tckn: acik(m.tckn), vergiNo: acik(m.vergiNo), sozlesmeler: m.sozlesmeler.map(s => ({ ...s, toplam_tutar: Number(s.toplam_tutar) })),
        hareketler: hareketler.map(h => ({ ...h, tutar: Number(h.tutar), alacakliIban: acik(h.alacakliIban) })), eslesmeler: m.matches,
    };
}

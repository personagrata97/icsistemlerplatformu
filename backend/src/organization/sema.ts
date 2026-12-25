/** Üstten alta doğru birim türleri. frontend/lib/organization-api.ts ile aynı tutulur. */
export const BIRIM_TURLERI = ['Kurul', 'Genel Müdürlük', 'Genel Müdür Yardımcılığı', 'Grup Başkanlığı', 'Direktörlük', 'Bölge Müdürlüğü', 'Müdürlük', 'Birim', 'Servis', 'Şube'];
export const MODUL_KODLARI = ['audit', 'control', 'risk', 'sanction'] as const;

interface Dugum { id: string; name: string; parentId: string | null; sortOrder: number }

/** Birimleri ağaç sırasına dizer: her birimden hemen sonra ona bağlı olanlar gelir. Üstü bulunmayan birim en üstte sayılır. */
export function semaSirasi<T extends Dugum>(birimler: T[]): (T & { derinlik: number })[] {
    const kimlikler = new Set(birimler.map(b => b.id)), altlar = new Map<string, T[]>();
    for (const b of birimler) {
        const ust = b.parentId && kimlikler.has(b.parentId) ? b.parentId : '';
        altlar.set(ust, [...(altlar.get(ust) ?? []), b]);
    }
    const sonuc: (T & { derinlik: number })[] = [];
    const gez = (ust: string, derinlik: number) => {
        for (const b of (altlar.get(ust) ?? []).sort((x, y) => x.sortOrder - y.sortOrder || x.name.localeCompare(y.name, 'tr'))) {
            sonuc.push({ ...b, derinlik });
            gez(b.id, derinlik + 1);
        }
    };
    gez('', 0);
    return sonuc;
}

/** Birimin kendisi ve altındaki bütün birimler; birim bunlardan birine bağlanamaz. */
export function altBirimler(id: string, birimler: Pick<Dugum, 'id' | 'parentId'>[]): Set<string> {
    const bulunan = new Set([id]), sirada = [id];
    while (sirada.length) {
        const ust = sirada.pop();
        for (const b of birimler) if (b.parentId === ust && !bulunan.has(b.id)) { bulunan.add(b.id); sirada.push(b.id); }
    }
    return bulunan;
}

const buyuk = (s: string) => s.toLocaleUpperCase('tr-TR');
const TUR_EKI: Record<string, string> = { 'Genel Müdür Yardımcılığı': 'GMY', 'Direktörlük': 'DİR', 'Bölge Müdürlüğü': 'BÖL', 'Müdürlük': 'MÜD', 'Birim': 'BRM', 'Servis': 'SRV', 'Şube': 'ŞB' };
const EK_SOZCUK = /^(genel|müdür|yardımcılığı|müdürlüğü|müdürlük|direktörlüğü|direktörlük|birimi|servisi|şubesi|başkanlığı|bölge|ve|ile)$/;

/** Kod yazılmadıysa addan üretilir: "Bilgi Teknolojileri Müdürlüğü" → "BT-MÜD". Kullanılmış kodun sonuna sayı eklenir. */
export function kodUret(ad: string, tur: string, kullanilan: Iterable<string>): string {
    const dolu = new Set(kullanilan), hepsi = ad.trim().split(/[^\p{L}\d]+/u).filter(Boolean);
    const sozcukler = hepsi.filter(s => !EK_SOZCUK.test(s.toLocaleLowerCase('tr-TR')));
    const kok = buyuk(sozcukler.length > 1 ? sozcukler.map(s => s[0]).join('').slice(0, 6) : (sozcukler[0] ?? hepsi[0] ?? 'BRM').slice(0, 8));
    const kod = [kok, TUR_EKI[tur]].filter(Boolean).join('-');
    for (let i = 1; ; i++) { const aday = i === 1 ? kod : `${kod}-${i}`; if (!dolu.has(aday)) return aday; }
}

import type { AkisIslemi } from '@/components/ui/AkisIslemleri';
import { cagir, dosyaFormu, formVerisi } from './cagir';
import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { istek, sorguMetni, UZUN_ISLEM } from './http';
import type { IslemKaydi } from './logs-api';

/** backend/src/audit/etik-akisi.ts ile aynı tutulur. */
export const ETIK_DURUMU = { YENI: 'Yeni', BEYANDA: 'Beyan Bekliyor', INCELENIYOR: 'İnceleniyor', ONAYDA: 'Sonuç Onayında', KAPANDI: 'Kapatıldı' } as const;
export type EtikDurumu = (typeof ETIK_DURUMU)[keyof typeof ETIK_DURUMU];
export type EtikIslemi = 'ATA' | 'ATAMAYI_DEGISTIR' | 'BEYAN_VER' | 'SONUC_SUN' | 'SONUCU_GERI_CEK' | 'INCELEMEDEN_KAPAT' | 'IADE_ET' | 'KAPAT' | 'YENIDEN_AC' | 'BILGI_DUZENLE' | 'GIZLE';
export const ETIK_SURESI: Record<string, string> = { GECIKTI: 'Süresi Geçen', YAKLASIYOR: 'Son 3 Gün' };
/** backend/src/audit/dto/ethics.dto.ts ile aynı tutulur. */
export const ELLE_KAYIT_KAYNAKLARI = ['E-posta', 'Telefon', 'Yüz Yüze', 'Dilekçe'];
/** backend/src/audit/etik-ekleri.ts ile aynı tutulur. */
export const ETIK_UZANTILARI = '.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.heic,.mp3,.m4a,.wav,.mp4,.msg,.eml';
/** Kurum içinden 25 MB, girişsiz sayfadan 10 MB */
export const EK_SINIRI = { kurum: 25, sahibi: 10 };

export interface EtikKisisi { id: string; displayName: string; title: string | null }
export interface EtikSuresi { sonGun: string; kalan: number; durum: 'GECIKTI' | 'YAKLASIYOR' | 'NORMAL' }
export interface EtikSatiri {
    id: string; recordNo: string | null; type: string; priority: string; status: EtikDurumu; source: string; slaDeadline: string | null; closedAt: string | null; investigationOutcome: string | null;
    assignee: EtikKisisi | null; gelis: string; sure: EtikSuresi | null;
}
interface Adet { ad: string; adet: number }
export interface EtikListesi {
    items: EtikSatiri[]; total: number; ozet: { yeni: number; incelemede: number; onayda: number; geciken: number };
    dagilim: { konular: Adet[]; sonuclar: Adet[] }; inceleyenler: { id: string; displayName: string }[];
}
export interface EtikMesaji { id: string; metin: string; sahibinden: boolean; yazan: EtikKisisi | null; created_at: string }
export interface EtikEki { id: string; ad: string; dosya: string; boyut: number | null; kurumdan: boolean; yukleyen: EtikKisisi | null; created_at: string }
export interface EtikDetayi {
    id: string; recordNo: string | null; type: string; priority: string; status: EtikDurumu; source: string; anonymous: boolean; gelis: string; created_at: string; updated_at: string;
    assignee: EtikKisisi | null; assignedAt: string | null; beyanVerildi: boolean; sure: EtikSuresi | null; adiGecenler: string | null; icerikAcik: boolean;
    name?: string | null; email?: string | null; phone?: string | null; description?: string;
    sonuc: { ad: string; ozet: string | null; disiplin: { oneri: string | null; aciklama: string | null }; gecerli: boolean; sunan: EtikKisisi | null; sunulma: string | null } | null;
    kapatan: EtikKisisi | null; closedAt: string | null; denetimler: { id: string; auditCode: string | null; title: string }[]; bulgu: { id: string; code: string | null; title: string } | null;
    islemler: AkisIslemi<EtikIslemi>[]; sonuclar: string[]; nedenler: string[]; mesajlar: EtikMesaji[]; notlar: { id: string; metin: string; yazan: EtikKisisi | null; created_at: string }[];
    ekler: EtikEki[]; gizlenenler: (EtikKisisi & { kendiliginden: boolean })[]; gecmis: IslemKaydi[]; yazabilir: boolean; epostasiVar: boolean;
}
export interface EtikAdayi extends EtikKisisi { acikIs: number; engel: string | null }
export interface EtikSonucu { sonuc: string; ozet: string; disiplin: string | null; disiplinAciklamasi?: string; denetimler: string[]; bulguId: string | null }
export interface OkunanEposta { ad: string | null; eposta: string | null; konu: string | null; metin: string; tarih: string | null; ekler: { ad: string; boyut: number }[]; kayitli: boolean }
/** id, kaydeden kişi bildirimi görebiliyorsa gelir. Kod, bildirim sahibine e-postayla gönderildiyse gelmez. */
export interface ElleKayitSonucu { id: string | null; recordNo: string | null; trackingCode: string | null; alinmayan: string[]; saklanamadi: boolean }

/** Bildirim sahibinin takip koduyla gördüğü kayıt */
export interface SahibininBildirimi {
    type: string; anonymous: boolean; description: string; name: string | null; email: string | null; phone: string | null; asama: 'ALINDI' | 'INCELENIYOR' | 'SONUCLANDI'; createdAt: string; assignedAt: string | null; closedAt: string | null;
    messages: { id: string; content: string; createdAt: string; kurumdan: boolean }[]; evidences: { id: string; fileName: string; fileSize: number | null; dosya: string; createdAt: string }[];
}

const K = 'audit/ethics';
const yol = (id: string, ek?: string) => `${K}/${encodeURIComponent(id)}${ek ? `/${ek}` : ''}`;
const dosyaOku = async (adres: string, ayar?: Parameters<typeof istek>[1]) => {
    const yanit = await istek(`${API_BASE_URL}/secure-files/ethics/${adres}`, ayar);
    if (!yanit.ok) throw await parseApiError(yanit, 'Dosya açılamadı.');
    return yanit.blob();
};

export const etikApi = {
    liste: (suzgec: object) => cagir<EtikListesi>(`${K}?${sorguMetni({ ...suzgec })}`, 'Etik bildirimler okunamadı.'),
    getir: (id: string) => cagir<EtikDetayi>(yol(id), 'Bildirim okunamadı.'),
    adaylar: (id: string) => cagir<EtikAdayi[]>(yol(id, 'adaylar'), 'İnceleyebilecek kişiler okunamadı.'),
    yetkililer: (id: string) => cagir<(EtikKisisi & { gizli: boolean })[]>(yol(id, 'yetkililer'), 'Etik yetkilileri okunamadı.'),
    baglanabilir: (id: string) => cagir<{ denetimler: { id: string; ad: string }[]; bulgular: { id: string; ad: string }[] }>(yol(id, 'baglanabilir'), 'Denetim ve bulgu listesi okunamadı.'),
    islem: (id: string, islem: EtikIslemi, not?: string) => cagir(yol(id, 'islem'), 'İşlem yapılamadı.', 'POST', { islem, not }),
    ata: (id: string, a: { kisiId: string; oncelik?: string; gerekce?: string }) => cagir(yol(id, 'ata'), 'İnceleyecek kişi kaydedilemedi.', 'POST', a),
    beyan: (id: string, b: { catisma: boolean; aciklama?: string }) => cagir<{ id: string | null }>(yol(id, 'beyan'), 'Beyan kaydedilemedi.', 'POST', b),
    sonuc: (id: string, s: EtikSonucu) => cagir(yol(id, 'sonuc'), 'Sonuç kaydedilemedi.', 'POST', s),
    incelemedenKapat: (id: string, k: { neden: string; aciklama: string }) => cagir(yol(id, 'incelemeden-kapat'), 'Kapatma onaya sunulamadı.', 'POST', k),
    kapat: (id: string, yanit?: string) => cagir(yol(id, 'kapat'), 'Bildirim kapatılamadı.', 'POST', { yanit }),
    bilgi: (id: string, b: { konu: string; oncelik: string; adiGecenler?: string; gerekce?: string }) => cagir(yol(id), 'Değişiklikler kaydedilemedi.', 'PUT', b),
    gizle: (id: string, g: { kisiler: string[]; gerekce: string }) => cagir(yol(id, 'gizlenenler'), 'Değişiklikler kaydedilemedi.', 'PUT', g),
    mesaj: (id: string, metin: string) => cagir(yol(id, 'mesaj'), 'Mesaj gönderilemedi.', 'POST', { metin }),
    not: (id: string, metin: string) => cagir(yol(id, 'not'), 'Not eklenemedi.', 'POST', { metin }),
    belge: (id: string, dosya: File) => cagir(yol(id, 'belge'), 'Dosya eklenemedi.', 'POST', dosyaFormu(dosya), UZUN_ISLEM),
    ek: (dosya: string) => dosyaOku(`staff/${encodeURIComponent(dosya)}`),
    epostayiOku: (dosya: File) => cagir<OkunanEposta>(`${K}/manual/eposta`, 'E-posta dosyası okunamadı.', 'POST', dosyaFormu(dosya), UZUN_ISLEM),
    elleKaydet: (b: Record<string, string | undefined>, eposta: File | null, ekler: File[]) => {
        const form = formVerisi(b);
        if (eposta) form.append('eposta', eposta);
        ekler.forEach(e => form.append('ekler', e));
        return cagir<ElleKayitSonucu>(`${K}/manual`, 'Bildirim kaydedilemedi.', 'POST', form, UZUN_ISLEM);
    },
};

/** Etik Hat sayfasının istekleri oturum bilgisi taşımaz. Kurum içinden yapılan bildirim de kişiye bağlanamaz. */
async function girissiz<T>(ek: string, hata: string, kod?: string, govde?: object): Promise<T> {
    const yanit = await istek(`${API_BASE_URL}/${K}${ek}`, { kimliksiz: true, method: govde ? 'POST' : 'GET', headers: kod ? { 'X-Takip-Kodu': kod } : undefined, body: govde && (govde instanceof FormData ? govde : JSON.stringify(govde)) });
    if (!yanit.ok) throw await parseApiError(yanit, hata);
    return yanit.json();
}
export const etikHatApi = {
    bildir: (b: { type: string; description: string; anonymous: boolean; name?: string; email?: string; phone?: string }) => girissiz<{ trackingCode: string }>('', 'Bildiriminiz gönderilemedi.', undefined, b),
    sorgula: (kod: string) => girissiz<SahibininBildirimi>('/query', 'Bildiriminiz okunamadı.', kod),
    mesaj: (kod: string, metin: string) => girissiz('/query/message', 'Mesajınız gönderilemedi.', kod, { metin }),
    dosya: (kod: string, dosya: File) => girissiz('/query/evidence', 'Dosya eklenemedi.', kod, dosyaFormu(dosya)),
    ek: (kod: string, dosya: string) => dosyaOku(encodeURIComponent(dosya), { kimliksiz: true, headers: { 'X-Takip-Kodu': kod } }),
};

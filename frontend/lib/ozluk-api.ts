import { dosyaFormu } from './cagir';
import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { istek } from './http';

export const DERECELER = ['Lise', 'Ön Lisans', 'Lisans', 'Yüksek Lisans', 'Doktora'];

export const GECICI_GOREV = 'Geçici Görevlendirme';
export const GOREV_TURLERI = ['Terfi', 'Atama', GECICI_GOREV];

export interface OzlukBelgesi { id: string; ad: string }
export interface Egitim { id: string; name: string; provider: string | null; startDate: string; endDate: string; hours: number | null; status: string; description: string | null; kurumAtadi: boolean; belge: OzlukBelgesi | null; tahminiUcret: number | null; ucret: number | null; degistirilebilir: boolean; silinebilir: boolean }
export interface Sertifika { id: string; name: string; provider: string | null; date: string | null; belge: OzlukBelgesi | null }
export interface Deneyim { id: string; companyName: string; position: string; department: string | null; startDate: string; endDate: string | null; isCurrent: boolean; description: string | null }
export interface Ogrenim { id: string; schoolName: string; faculty: string | null; department: string; degree: string | null; graduationYear: number | null }
export interface GorevDegisikligi { id: string; type: string | null; title: string; previousTitle: string | null; department: string | null; previousDepartment: string | null; promotionDate: string; endDate: string | null; notes: string | null }
export interface Ozluk {
    egitimler: Egitim[]; sertifikalar: Sertifika[]; deneyimler: Deneyim[]; ogrenimler: Ogrenim[]; gorevler: GorevDegisikligi[];
    egitimOzeti: { yil: number; tamamlanan: number; planlanan: number; hedef: number };
}
export interface OzlukKaydi { egitimler: Egitim; sertifikalar: Sertifika; deneyimler: Deneyim; ogrenimler: Ogrenim; gorevler: GorevDegisikligi }
export type OzlukTuru = keyof OzlukKaydi;

/** kisi: "ben" ya da ekipteki personelin kimliği */
async function cagir<T>(kisi: string, yol = '', method = 'GET', govde?: object): Promise<T> {
    const res = await istek(`${API_BASE_URL}/ozluk/${kisi}${yol}`, { method, ...(govde && { body: govde instanceof FormData ? govde : JSON.stringify(govde) }) });
    if (!res.ok) throw await parseApiError(res, method === 'GET' ? 'Özlük kayıtları okunamadı.' : 'Kayıt kaydedilemedi.');
    return res.json();
}
export const ozlukApi = {
    oku: (kisi: string) => cagir<Ozluk>(kisi),
    kaydet: (kisi: string, tur: OzlukTuru, veri: object, id?: string) => cagir<{ id?: string }>(kisi, id ? `/${tur}/${id}` : `/${tur}`, id ? 'PUT' : 'POST', veri),
    sil: (kisi: string, tur: OzlukTuru, id: string, gerekce?: string) => cagir(kisi, `/${tur}/${id}`, 'DELETE', { gerekce }),
    sertifikaBelgesi: (kisi: string, id: string, dosya: File) => cagir(kisi, `/sertifikalar/${id}/belge`, 'POST', dosyaFormu(dosya)),
    fotografYukle: (kisi: string, dosya: File) => cagir(kisi, '/fotograf', 'POST', dosyaFormu(dosya)),
    fotografKaldir: (kisi: string) => cagir(kisi, '/fotograf', 'DELETE'),
};

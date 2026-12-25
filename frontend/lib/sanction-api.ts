import { cagir, dosyaFormu } from './cagir';
import { sorguMetni, UZUN_ISLEM } from './http';
import type { AyarEtkisi, Eslesme, EslesmeDetayi, EslesmeIslemi, EslesmeSonucu, ListeGuncellemesi, ListeKaydi, ListeRaporu, ListeYuklemeSonucu, SorguKaydi, TaramaAyari, TaramaKaydi, TaramaSonucu, YaptirimListesi } from './yaptirim';

const AYAR = 'sanction/parameters';

export const sanctionApi = {
    getDashboardStats: () => cagir<{ yuksek: number; bekleyen: number; onayda: number; dogrulanan: number }>('sanction/dashboard', 'Ana panel okunamadı.'),

    // Eşleşmeler
    getMatches: (suzgec: { page: number; pageSize: number; ara?: string; durum?: string; liste?: string; sortBy?: string; sortDir?: string }) => cagir<{ items: Eslesme[]; total: number }>(`sanction/matches?${sorguMetni(suzgec)}`, 'Eşleşmeler okunamadı.'),
    getMatch: (id: string) => cagir<EslesmeDetayi>(`sanction/matches/${id}`, 'Eşleşme okunamadı.'),
    decideMatch: (id: string, sonuc: EslesmeSonucu, gerekce: string) => cagir<EslesmeDetayi>(`sanction/matches/${id}/decision`, 'Sonuç kaydedilemedi.', 'POST', { sonuc, gerekce }),
    matchWorkflow: (id: string, islem: EslesmeIslemi, not?: string) => cagir<EslesmeDetayi>(`sanction/matches/${id}/workflow`, 'İşlem yapılamadı.', 'POST', { islem, not }),

    // Tarama
    query: (aranan: string, dogumTarihi?: string) => cagir<{ kayitSayisi: number; sonuclar: SorguKaydi[] }>('sanction/query', 'Sorgu yapılamadı.', 'POST', { aranan, dogumTarihi: dogumTarihi || undefined }),
    screenPortfolio: () => cagir<TaramaSonucu>('sanction/screening/portfolio', 'Tarama yapılamadı.', 'POST', undefined, UZUN_ISLEM),
    getHistory: (suzgec: { page: number; pageSize: number; ara?: string; neden?: string; sortBy?: string; sortDir?: string }) => cagir<{ items: TaramaKaydi[]; total: number }>(`sanction/history?${sorguMetni(suzgec)}`, 'Tarama geçmişi okunamadı.'),

    // Listeler
    getLists: () => cagir<YaptirimListesi[]>('sanction/lists', 'Yaptırım listeleri okunamadı.'),
    getListEntities: (kod: string, suzgec: { page: number; pageSize: number; search?: string; tur?: string; sortBy?: string; sortDir?: string }) => cagir<{ items: ListeKaydi[]; total: number }>(`sanction/lists/${kod}/entities?${sorguMetni(suzgec)}`, 'Liste kayıtları okunamadı.'),
    getListUpdates: (kod: string) => cagir<ListeGuncellemesi[]>(`sanction/lists/${kod}/updates`, 'Listenin geçmişi okunamadı.'),
    checkList: (dosya: File) => cagir<ListeRaporu>('sanction/lists/check', 'Dosya incelenemedi.', 'POST', dosyaFormu(dosya), UZUN_ISLEM),
    importList: (dosya: File, onay: boolean, jobId: string) => cagir<ListeYuklemeSonucu>(`sanction/lists/import?${sorguMetni({ onay: String(onay), jobId })}`, 'Liste yüklenemedi.', 'POST', dosyaFormu(dosya), UZUN_ISLEM),
    addCustomEntity: (veri: { tur: string; adSoyad: string; kimlikNo?: string; dogumTarihi?: string; gerekce: string }) => cagir<{ id: string; tarama: TaramaSonucu }>('sanction/lists/custom/entities', 'Kayıt eklenemedi.', 'POST', veri, UZUN_ISLEM),
    removeCustomEntity: (id: string, gerekce: string) => cagir(`sanction/lists/custom/entities/${id}/remove`, 'Kayıt çıkarılamadı.', 'POST', { gerekce }),

    // Kurallar
    getParameters: () => cagir<TaramaAyari[]>(AYAR, 'Uyum kuralları okunamadı.'),
    previewParameter: (kod: string, deger: string) => cagir<AyarEtkisi | null>(`${AYAR}/${kod}/preview`, 'Etkisi hesaplanamadı.', 'POST', { deger }, UZUN_ISLEM),
    proposeParameter: (kod: string, deger: string, gerekce: string) => cagir<{ onayda: boolean }>(`${AYAR}/${kod}`, 'Kural kaydedilemedi.', 'POST', { deger, gerekce }, UZUN_ISLEM),
    approveParameter: (kod: string) => cagir(`${AYAR}/${kod}/approve`, 'Değişiklik onaylanamadı.', 'POST', undefined, UZUN_ISLEM),
    rejectParameter: (kod: string, gerekce: string) => cagir(`${AYAR}/${kod}/reject`, 'Değişiklik geri çevrilemedi.', 'POST', { gerekce }),
    withdrawParameter: (kod: string) => cagir(`${AYAR}/${kod}/withdraw`, 'Değişiklik geri çekilemedi.', 'POST'),
};

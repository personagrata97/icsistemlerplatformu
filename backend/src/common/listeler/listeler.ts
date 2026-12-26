import { BadRequestException } from '@nestjs/common';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { AyarModulu } from '../ayar-sahibi';

export type Baglanti = PrismaClient | Prisma.TransactionClient;
/** Seçeneğin adını taşıyan kayıtlar. Ad değişince buradaki kayıtlarda da değişir. */
interface Kullanim {
    tablo: string; alan: string; kosul?: object;
    /** Birden çok seçenek ", " ile yan yana yazılıyor */
    coklu?: boolean;
    /** Seçeneğin yanına "Ad: açıklama" biçiminde serbest metin de yazılabilir */
    aciklamali?: boolean;
}
interface ListeTanimi {
    ad: string; modul: AyarModulu; aciklama: string; kullanim: Kullanim[];
    /** Seçeneğin sistemde başlattığı özel davranışlar. Kod ada değil buna bakar; ad serbestçe değişir. */
    ozellikler?: Record<string, { ad: string; aciklama: string }>;
    varsayilan: (string | [ad: string, ozellik: string | null, aciklama?: string])[];
    /** Listede yer almayan ama kayıtta geçebilen değerler */
    sabit?: string[];
}
const listeleriTanimla = <K extends string>(l: Record<K, ListeTanimi>) => l;

const GOREV_DISI = { GOREV_DISI: { ad: 'Görev dışı', aciklama: 'Denetime bağlanmaz, görev saatlerine katılmaz.' } };
const kararDisi = ['Karar Bekleniyor', 'Disiplin Cezası Gerekli Görülmedi'];

/** Ekrandan yönetilen seçim listeleri. İlk kurulumda varsayılan seçenekler yazılır, sonrasında geçerli olan veritabanıdır. */
export const LISTELER = listeleriTanimla({
    DENETIM_TURU: {
        ad: 'Denetim Türleri', modul: 'audit', aciklama: 'Denetim açma ve denetim planı',
        kullanim: [{ tablo: 'audit', alan: 'type' }, { tablo: 'auditPlanItem', alan: 'auditType' }],
        ozellikler: {
            SUREC: { ad: 'Süreç denetimi', aciklama: 'Denetim açılırken birimin süreci de seçilir.' },
            BIRIM: { ad: 'Birim denetimi', aciklama: 'Plana eklenen birimde bu tür seçili gelir.' },
            SUBE: { ad: 'Şube denetimi', aciklama: 'Plana eklenen şubede bu tür seçili gelir; bulgularda şube süreleri geçerlidir.' },
            BILGI_SISTEMLERI: { ad: 'Bilgi sistemleri denetimi', aciklama: 'Bilgi sistemleri dönem raporunda yer alır.' },
            DANISMANLIK: { ad: 'Danışmanlık', aciklama: 'Birimin son denetim tarihini değiştirmez; görev alanlar o birimi bir süre denetleyemez.' },
            TAKIP: { ad: 'Takip', aciklama: 'Birimin son denetim tarihini değiştirmez.' },
            SORUSTURMA: { ad: 'Soruşturma ya da inceleme', aciklama: 'Soruşturma raporuyla sonuçlanır; birimin son denetim tarihini değiştirmez.' },
        },
        varsayilan: [['Süreç Denetimi', 'SUREC'], ['Şube Denetimi', 'SUBE'], ['Birim Denetimi', 'BIRIM'], ['Bilgi Teknolojileri Denetimi', 'BILGI_SISTEMLERI'], ['Uyum Denetimi', null],
            ['Danışmanlık Denetimi', 'DANISMANLIK'], ['Takip Denetimi', 'TAKIP'], ['Soruşturma', 'SORUSTURMA'], ['İnceleme', 'SORUSTURMA']],
    },
    BULGU_KATEGORISI: {
        ad: 'Bulgu Kategorileri', modul: 'audit', aciklama: 'Bulgu yazma penceresi', kullanim: [{ tablo: 'finding', alan: 'category', coklu: true }],
        ozellikler: { MEVZUAT: { ad: 'Mevzuat', aciklama: 'Mevzuat kuralı seçilen bulguya kendiliğinden eklenir.' } },
        varsayilan: ['Operasyonel', 'Finansal', ['Mevzuat ve Uyum', 'MEVZUAT'], 'Bilgi Sistemleri', 'Bilgi Güvenliği', 'Kişisel Veri Güvenliği', 'Suistimal', 'Suç Gelirleri ve Yaptırım', 'İş Sürekliliği', 'İtibar', 'Diğer'],
    },
    KOK_NEDEN: {
        ad: 'Kök Nedenler', modul: 'audit', aciklama: 'Bulgu yazma penceresi', kullanim: [{ tablo: 'finding', alan: 'rootCause', aciklamali: true }],
        ozellikler: { ACIKLAMA: { ad: 'Açıklama ister', aciklama: 'Seçilince nedenin ayrıca yazılması zorunludur.' } },
        varsayilan: ['Personel Yetersizliği', 'Eğitim ve Bilgi Eksikliği', 'Prosedür Eksikliği', 'Prosedüre Uyulmaması', 'Görev ve Yetki Belirsizliği', 'Kontrol Eksikliği', 'Gözetim Eksikliği', 'Sistem Yetersizliği', 'Dış Hizmet Sağlayıcı', ['Diğer', 'ACIKLAMA']],
    },
    OLAY_TURU: {
        ad: 'Olay Türleri', modul: 'audit', aciklama: 'Soruşturma raporu', kullanim: [{ tablo: 'audit', alan: 'fraudType' }],
        varsayilan: ['Zimmet', 'Rüşvet ve Yolsuzluk', 'Belgede Sahtecilik', 'Çıkar Çatışması', 'Bilgi Sızdırma', 'Yetki Aşımı', 'Taciz ve Psikolojik Baskı', 'Operasyonel Hata', 'Diğer'],
    },
    DISIPLIN_ONERISI: {
        ad: 'Disiplin Önerileri', modul: 'audit', aciklama: 'Soruşturma raporu ve etik bildirim sonucu', kullanim: [{ tablo: 'audit', alan: 'disciplinaryAction' }], sabit: kararDisi,
        varsayilan: [
            ['Dikkat Çekme', null, 'Madde 6: yazılı ikaz, ceza sayılmaz, özlük dosyasında tutulur'], ['İhtar', null, 'Madde 8: yazılı kusur bildirimi'], ['Kınama', null, 'Madde 9: terfi 1 yıl engellenir'],
            ['Ağır Kınama', null, 'Madde 10: terfi 2 yıl engellenir'], ['İşten Çıkarma', null, 'Madde 11: ihbarsız ve tazminatsız haklı fesih'], ['İkale / Bildirimli Fesih', null, 'Madde 11: Disiplin Komitesi önerisi'],
            ['Görevden Uzaklaştırma', null, 'Madde 14: geçici tedbir, Teftiş Kurulu teklifi ve Genel Müdür onayı'], ['Şirket Kaybı Tahsilatı', null, 'Madde 18: zararın tahsili'], ['Savcılığa Suç Duyurusu', null, 'Madde 5, 17 ve 18: yargı yoluna başvuru'],
        ],
    },
    CALISMA_TURU_AUDIT: {
        ad: 'Çalışma Türleri (Teftiş Kurulu)', modul: 'audit', aciklama: 'Efor yazma penceresi', kullanim: [{ tablo: 'auditTimesheet', alan: 'activityType', kosul: { modul: 'AUDIT' } }], ozellikler: GOREV_DISI,
        varsayilan: ['Planlama', 'Saha Çalışması', 'Raporlama', 'Bulgu Takibi', ['Eğitim', 'GOREV_DISI'], ['İdari İş', 'GOREV_DISI']],
    },
    CALISMA_TURU_CONTROL: {
        ad: 'Çalışma Türleri (İç Kontrol)', modul: 'control', aciklama: 'Efor yazma penceresi', kullanim: [{ tablo: 'auditTimesheet', alan: 'activityType', kosul: { modul: 'CONTROL' } }], ozellikler: GOREV_DISI,
        varsayilan: ['Planlama', 'Kontrol Testi', 'Raporlama', 'Eksiklik Takibi', ['Eğitim', 'GOREV_DISI'], ['İdari İş', 'GOREV_DISI']],
    },
    ETIK_KONU: {
        ad: 'Etik Bildirim Konuları', modul: 'ethics', aciklama: 'Etik Hat formu ve elle kaydedilen bildirim', kullanim: [{ tablo: 'ethicsReport', alan: 'type' }],
        ozellikler: { E_POSTA: { ad: 'E-posta', aciklama: 'E-postayla gelen bildirim bu konuyla açılır.' } },
        varsayilan: ['Yolsuzluk ve Rüşvet', 'Hırsızlık, Zimmet ve Varlıkların Kötüye Kullanımı', 'Mali Suçlar ve Kayıt Hileleri', 'Çıkar Çatışması', 'Mobbing (Psikolojik Taciz)', 'Cinsel Taciz ve Şiddet', 'Ayrımcılık ve Eşitsizlik',
            'Bilgi Güvenliği ve KVKK İhlali', 'Tedarikçi ve İş Ortağı İhlalleri', 'Mevzuat ve Kurum Politikalarına Aykırılık', 'Çevre, İş Sağlığı ve Güvenliği', 'Kurum İtibarını Zedeleyici Eylemler', ['Diğer', 'E_POSTA']],
    },
    BIRIM_TURU: {
        ad: 'Birim Türleri', modul: 'settings', aciklama: 'Organizasyon yapısındaki birimler', kullanim: [{ tablo: 'orgUnit', alan: 'type' }],
        ozellikler: {
            SUBE: { ad: 'Şube', aciklama: 'Bulgularında şube süreleri geçerlidir.' }, GMY: { ad: 'Genel Müdür Yardımcılığı', aciklama: 'Bağlı birimlerin risk kabulünü bu birimin sorumlusu onaylar.' },
            GM: { ad: 'Genel Müdürlük', aciklama: 'Doğrudan bağlı birimlerin risk kabulünü Genel Müdür onaylar.' }, KURUL: { ad: 'Kurul', aciklama: 'İç sistemler birimlerinin risk kabulünü kurul onaylar.' },
        },
        varsayilan: [['Kurul', 'KURUL'], ['Genel Müdürlük', 'GM'], ['Genel Müdür Yardımcılığı', 'GMY'], 'Grup Başkanlığı', 'Direktörlük', 'Bölge Müdürlüğü', 'Müdürlük', 'Birim', 'Servis', ['Şube', 'SUBE']],
    },
    IZIN_TURU: {
        ad: 'İzin Türleri', modul: 'settings', aciklama: 'İzin talebi, bütün modüller', kullanim: [{ tablo: 'userLeave', alan: 'type' }],
        ozellikler: { YILLIK: { ad: 'Yıllık izin', aciklama: 'Çalışma Alanım\'da yıl içinde kullanılan gün olarak sayılır.' } },
        varsayilan: [['Yıllık İzin', 'YILLIK'], 'Geçici Görevlendirme', 'Eğitim Görevlendirmesi', 'Sağlık Raporu', 'Mazeret İzni', 'Doğum ya da Babalık İzni', 'Evlilik İzni', 'Ölüm İzni', 'Ücretsiz İzin', 'İdari İzin'],
    },
});
export type ListeKodu = keyof typeof LISTELER;
export const LISTE_KODLARI = Object.keys(LISTELER) as ListeKodu[];
export const listeTanimi = (kod: ListeKodu): ListeTanimi => LISTELER[kod];

export interface Secili { ad: string; ozellik: string | null; aciklama: string | null; aktif: boolean }
export const varsayilanSecenekler = (kod: ListeKodu): Secili[] => listeTanimi(kod).varsayilan.map(v => {
    const [ad, ozellik = null, aciklama = null] = typeof v === 'string' ? [v] : v;
    return { ad, ozellik, aciklama, aktif: true };
});

/** Her istekte okunmaması için bellekte durur; açılışta ve her değişiklikte yenilenir. */
let SECENEKLER = Object.fromEntries(LISTE_KODLARI.map(k => [k, varsayilanSecenekler(k)])) as Record<ListeKodu, Secili[]>;

export async function listeleriOku(db: Baglanti) {
    const satirlar = await db.listeSecenegi.findMany({ orderBy: [{ sira: 'asc' }, { ad: 'asc' }] });
    SECENEKLER = Object.fromEntries(LISTE_KODLARI.map(k => {
        const l = satirlar.filter(s => s.liste === k).map(({ ad, ozellik, aciklama, isActive }) => ({ ad, ozellik, aciklama, aktif: isActive }));
        return [k, l.length ? l : varsayilanSecenekler(k)];
    })) as typeof SECENEKLER;
}
export const secenekler = (kod: ListeKodu) => SECENEKLER[kod];
/** Verilen özelliği taşıyan seçenekler; pasif olanlar eski kayıtlarda geçtiği için dahildir. */
export const ozellikliler = (kod: ListeKodu, ...ozellik: string[]) => SECENEKLER[kod].filter(s => s.ozellik && ozellik.includes(s.ozellik)).map(s => s.ad);
export const ozelligi = (kod: ListeKodu, ad?: string | null) => SECENEKLER[kod].find(s => s.ad === ad)?.ozellik ?? null;
/** Serbest yazılabilen alanlarda: listede olmayan değer yalnızca kayıtta önceden varsa kabul edilir. */
export function listedeOlmali(kod: ListeKodu, alan: string, yeni?: string | null, eski?: string | null) {
    const { kullanim: [{ coklu, aciklamali }], sabit = [] } = listeTanimi(kod), adlar = [...SECENEKLER[kod].map(s => s.ad), ...sabit];
    if (!yeni || yeni === eski) return;
    const onceki = eski && coklu ? eski.split(', ') : [eski];
    const taninmayan = (coklu ? yeni.split(', ') : [yeni]).find(d => !adlar.includes(d) && !onceki.includes(d) && !(aciklamali && adlar.some(a => d.startsWith(`${a}: `))));
    if (taninmayan) throw new BadRequestException(`${alan} listesinde olmayan değer: ${taninmayan}`);
}
/** Kendiliğinden yazılacak seçenek: özelliği taşıyan ilk etkin seçenek, yoksa ilk etkin seçenek */
export const varsayilani = (kod: ListeKodu, ozellik: string) => {
    const etkin = SECENEKLER[kod].filter(s => s.aktif);
    return (etkin.find(s => s.ozellik === ozellik) ?? etkin[0]).ad;
};

import { SAVINGS_FINANCE_RULES, type SavingsFinanceRule } from './savings-finance-rules';

/**
 * Suistimal ve gelir kaybı kuralları. Mevzuat bu işlemlerin çoğunu yasaklamaz, müşteri de şikâyet etmez; kayıp ancak kayıtlar karşılaştırılınca görülür.
 * İşaretlenen kayıt incelenecek kayıttır: haklı bir gerekçesi olabilir, sonucu müfettiş verir.
 */
export const SUISTIMAL_KURALLARI: SavingsFinanceRule[] = [
    {
        id: 'RISK_01_SURE_SONRASI_UCRET_IADESI', code: 'TFS-RSK-01', tur: 'RISK', title: 'Cayma süresi geçtikten sonra organizasyon ücretinin iade edilmesi', konu: 'Cayma ve Fesih', sourceTables: ['SOZLESME', 'ODEME'], riskLevel: 'Yüksek',
        kural: 'Organizasyon ücreti yalnızca ilk 14 gün içinde cayan müşteriye iade edilir. Bu süreden sonra ayrılan müşteriye birikimi ödenir, ücret şirketin geliri olarak kalır.',
        onceki: null,
        aykirilik: 'Talep 14 günden sonra yapıldığı halde müşteriye, biriktirdiğinden fazlası iade edilmişse. Dosyada gerekçe ve yetkili onayı arayın.',
        bulgu: {
            baslik: 'Cayma süresi geçen müşteriye organizasyon ücretinin iade edilmesi',
            etki: 'Şirket kazandığı geliri kaybeder. İade kişiye göre yapılıyorsa müşteriler arasında ayrım ve çalışana çıkar sağlanması söz konusu olabilir.',
            oneri: 'Süresi geçen dosyada organizasyon ücreti iadesi sistemde kapatılsın; istisnalar gerekçesiyle birlikte yönetimin onayına gitsin ve her ay listelensin.',
        },
    },
    {
        id: 'RISK_02_GERIYE_TARIHLI_CAYMA', code: 'TFS-RSK-02', tur: 'RISK', title: 'Cayma talebinin geriye tarihli olması', konu: 'Cayma ve Fesih', sourceTables: ['SOZLESME', 'ODEME'], riskLevel: 'Yüksek',
        kural: 'Cayan müşteri talebinden sonra ödeme yapmaz. Talep tarihi, dilekçenin şirkete ulaştığı gündür.',
        onceki: null,
        aykirilik: 'Talep ilk 14 gün içinde görünüyor ama müşteri talepten sonra da ödeme yapmışsa. Dilekçenin geliş kaydını ve sisteme girildiği günü kontrol edin.',
        bulgu: {
            baslik: 'Cayma talebinin geriye tarihli kaydedilmesi',
            etki: 'Süresi geçmiş müşteriye, süresinde caymış gibi organizasyon ücreti iade edilir.',
            oneri: 'Cayma talebinin tarihini sistem versin, elle geriye tarih girilemesin; dilekçe geliş kaydıyla birlikte dosyaya eklensin.',
        },
    },
    {
        id: 'RISK_03_FAZLA_IADE', code: 'TFS-RSK-03', tur: 'RISK', title: 'Müşteriye ödediğinden fazlasının iade edilmesi', konu: 'Cayma ve Fesih', sourceTables: ['SOZLESME', 'ODEME'], riskLevel: 'Kritik',
        kural: 'İade, müşterinin o sözleşme için ödediği toplam tutarı geçemez.',
        onceki: null,
        aykirilik: 'İadelerin toplamı, müşteriden alınan bütün ödemelerin toplamından fazlaysa.',
        bulgu: {
            baslik: 'Müşteriye ödediğinden fazlasının iade edilmesi',
            etki: 'Şirketin parası karşılıksız olarak dışarı çıkar; aynı iadenin iki kez ödenmiş olması da mümkündür.',
            oneri: 'İade tutarı müşterinin ödemelerinden sistemde hesaplansın, elle artırılamasın; ikinci iade kaydı ayrıca onaya gitsin.',
        },
    },
    {
        id: 'RISK_04_IADENIN_BASKASINA_ODENMESI', code: 'TFS-RSK-04', tur: 'RISK', title: 'İadenin müşteri dışında birine ödenmesi', konu: 'Cayma ve Fesih', sourceTables: ['SOZLESME', 'ODEME'], riskLevel: 'Kritik',
        kural: 'Cayma ve fesih iadesi yalnızca sözleşme sahibinin adına kayıtlı hesaba ödenir.',
        onceki: null,
        aykirilik: 'İadenin alacaklısı müşteri değilse. Hesap sahibinin müşteriyle ve şirket çalışanlarıyla ilişkisini araştırın.',
        bulgu: {
            baslik: 'Cayma ya da fesih iadesinin müşteri dışında birine ödenmesi',
            etki: 'İade başkasının eline geçebilir; müşteri parasını yeniden isteyebilir.',
            oneri: 'İade hesabının sahibi ödemeden önce sözleşme sahibiyle eşleştirilsin; eşleşmeyen hesaba ödeme yapılamasın.',
        },
    },
    {
        id: 'RISK_05_EKSIK_UCRET_TAHSILATI', code: 'TFS-RSK-05', tur: 'RISK', title: 'Organizasyon ücretinin eksik tahsil edilmesi', konu: 'Organizasyon Ücreti ve Taksit', sourceTables: ['SOZLESME', 'TESLIMAT'], riskLevel: 'Yüksek',
        kural: 'Organizasyon ücretinin tamamı ilk aylarda tahsil edilir; ücret borcu bitmeden tahsisat yapılmaz.',
        onceki: null,
        aykirilik: 'Teslimat yapılmış ya da sözleşmenin üzerinden 180 gün geçmiş olmasına karşın ücretin bir kısmı alınmamışsa.',
        bulgu: {
            baslik: 'Organizasyon ücretinin tamamının tahsil edilmemesi',
            etki: 'Şirketin en önemli geliri eksik toplanır; alınmayan tutar kayıtlardan sessizce silinebilir.',
            oneri: 'Ödenmemiş ücret her ay listelensin; ücret borcu olan dosyada tahsisat durdurulsun, silinen tutarlar ayrıca onaylansın.',
        },
    },
    {
        id: 'RISK_06_DUSUK_UCRET', code: 'TFS-RSK-06', tur: 'RISK', title: 'Organizasyon ücretinin benzer sözleşmelerden düşük olması', konu: 'Organizasyon Ücreti ve Taksit', sourceTables: ['SOZLESME'], riskLevel: 'Yüksek',
        kural: 'Organizasyon ücreti tarifeye göre alınır; indirim, yetki sınırı içinde ve gerekçesiyle yapılır.',
        onceki: null,
        aykirilik: 'Ücretin sözleşme tutarına oranı, konusu ve planı aynı olan sözleşmelerin ortanca oranından %25’ten fazla düşükse. İndirimi yapanı, onayı ve kampanyayı kontrol edin.',
        bulgu: {
            baslik: 'Onaysız ya da yetki sınırını aşan organizasyon ücreti indirimi',
            etki: 'Gelir kaybı doğar; indirimin tanıdığa ya da çıkar karşılığı yapılması mümkündür.',
            oneri: 'İndirim oranı kişinin yetkisine göre sistemde sınırlansın; sınırı aşan indirim onaya gitsin, indirimler personel ve şube bazında izlensin.',
        },
    },
    {
        id: 'RISK_07_HAK_EDISTEN_ONCE_TAHSISAT', code: 'TFS-RSK-07', tur: 'RISK', title: 'Hak edilmeden tahsisat yapılması', konu: 'Tahsisat ve Vade', sourceTables: ['TESLIMAT', 'SOZLESME'], riskLevel: 'Kritik',
        kural: 'Tahsisat, müşterinin hak ettiği tarihten önce ödenmez.',
        onceki: null,
        aykirilik: 'Teslimat, kayıttaki hak ediş tarihinden önce yapılmışsa. Tarihi öne alan kişiyi ve onayı işlem kayıtlarından bulun.',
        bulgu: {
            baslik: 'Hak ediş tarihinden önce tahsisat yapılması',
            etki: 'Sırası gelmeyen müşteriye öncelik verilir, bekleyen müşterilerin parası bu iş için kullanılır.',
            oneri: 'Hak ediş tarihi sistemde hesaplansın ve elle değiştirilemesin; tarihten önce ödeme talimatı oluşturulamasın.',
        },
    },
    {
        id: 'RISK_08_TESLIMDEN_SONRA_ODEME_YOK', code: 'TFS-RSK-08', tur: 'RISK', title: 'Teslimattan sonra hiç taksit ödenmemesi', konu: 'Teminat ve Ödeme', sourceTables: ['TESLIMAT', 'SOZLESME'], riskLevel: 'Kritik',
        kural: 'Finansmanı kullanan müşteri taksitlerini ödemeye devam eder.',
        onceki: null,
        aykirilik: 'Teslimatın üzerinden 90 gün geçtiği halde müşteri hiç taksit ödememişse. Satışın gerçek olup olmadığını, değerlemeyi, kimlik ve gelir belgelerini inceleyin.',
        bulgu: {
            baslik: 'Teslimattan sonra hiç ödeme yapılmayan finansmanlar',
            etki: 'Gerçek olmayan bir alım ya da sahte belgeyle finansman kullandırılmış olabilir; alacağın tahsili güçleşir.',
            oneri: 'İlk taksitini ödemeyen dosyalar hemen incelemeye alınsın; satıcı, değerleme ve gelir belgesi ödemeden önce ayrı bir kişi tarafından doğrulansın.',
        },
    },
    {
        id: 'RISK_09_FAZLA_YA_DA_FESIHTEN_SONRA_TAHSISAT', code: 'TFS-RSK-09', tur: 'RISK', title: 'Sözleşme tutarından fazla ya da fesihten sonra tahsisat', konu: 'Tahsisat ve Vade', sourceTables: ['TESLIMAT', 'SOZLESME'], riskLevel: 'Kritik',
        kural: 'Tahsisat ödemelerinin toplamı sözleşme tutarını geçemez; ayrılan müşteriye tahsisat yapılmaz.',
        onceki: null,
        aykirilik: 'Tahsisat ödemelerinin toplamı sözleşme tutarından fazlaysa ya da fesih talebinden sonra tahsisat ödenmişse.',
        bulgu: {
            baslik: 'Sözleşme tutarını aşan ya da fesihten sonra yapılan tahsisat ödemesi',
            etki: 'Aynı finansman iki kez ödenmiş ya da hakkı olmayan birine para çıkmış olabilir.',
            oneri: 'Ödeme talimatı, kalan tahsisat tutarı ve sözleşmenin durumu kontrol edilmeden oluşturulamasın.',
        },
    },
];

/** Müfettişin örneklemde ve bulguda seçebildiği bütün kurallar */
export const DENETIM_KURALLARI = [...SAVINGS_FINANCE_RULES, ...SUISTIMAL_KURALLARI];
/** Tek kural yerine bütün suistimal kurallarının seçildiğini gösterir; kural seçilmezse bütün mevzuat kuralları uygulanır */
export const BUTUN_SUISTIMAL = 'BUTUN_SUISTIMAL';
/** Seçilen kuralın ekranda ve belgede görünen adı */
export function secilenKural(id: string | null | undefined): { code: string | null; ad: string } | null {
    if (id === BUTUN_SUISTIMAL) return { code: null, ad: 'Bütün suistimal ve gelir kaybı kuralları' };
    const k = DENETIM_KURALLARI.find(x => x.id === id);
    return k ? { code: k.code, ad: `${k.code} ${k.title}` } : null;
}

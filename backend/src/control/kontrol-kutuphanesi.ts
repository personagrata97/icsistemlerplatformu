export interface KutuphaneKontrolu {
    kod: string; title: string; description: string; processName: string; riskTitle: string; dayanak: string | null;
    type: string; method: string; frequency: string; component: string; likelihood: number; impact: number; keyControl: boolean; testAraligi: number;
}

/** Tasarruf finansman şirketleri için hazır kontroller. Mevzuat sınırlarını İç Kontrol gözden geçirir; değerler kullanıcı onayı olmadan değişmez. */
export const KONTROL_KUTUPHANESI: KutuphaneKontrolu[] = [
    {
        kod: 'TFS-01', title: 'Cayma hakkında organizasyon ücretinin iadesi', processName: 'Sözleşme cayma ve iade', riskTitle: 'Müşteriye eksik ya da geç iade yapılması', dayanak: '6361 sayılı Kanun, madde 39/A',
        description: 'Sözleşmeden 14 gün içinde cayan müşteriye organizasyon ücreti dahil bütün ödemelerin eksiksiz iade edildiği kontrol edilir.',
        type: 'Önleyici', method: 'Yarı Otomatik', frequency: 'Günlük', component: 'Kontrol Faaliyetleri', likelihood: 4, impact: 4, keyControl: true, testAraligi: 6,
    },
    {
        kod: 'TFS-02', title: 'Tasarruf fon havuzu ile şirket hesaplarının ayrılması', processName: 'Fon havuzu ve hazine muhasebesi', riskTitle: 'Tasarruf sahiplerinin parasının şirket parasına karışması', dayanak: 'Tasarruf Finansman Şirketleri Yönetmeliği, madde 20',
        description: 'Tasarruf sahiplerinin birikimleri şirketin öz varlığından ve organizasyon ücreti gelirinden ayrı hesaplarda izlenir; her gün banka hesaplarıyla karşılaştırılır.',
        type: 'Tespit Edici', method: 'Otomatik', frequency: 'Günlük', component: 'Kontrol Faaliyetleri', likelihood: 4, impact: 5, keyControl: true, testAraligi: 6,
    },
    {
        kod: 'TFS-03', title: 'Tahsisat öncesi ipotek, rehin ve kefalet kontrolü', processName: 'Tahsisat ve teminat', riskTitle: 'Teminatsız finansman kullandırılması', dayanak: null,
        description: 'Finansman kullandırılmadan önce tapu ipoteğinin, araç rehninin ya da kefaletin tamamlandığını iki ayrı yetkili doğrular.',
        type: 'Önleyici', method: 'Elle', frequency: 'Sürekli', component: 'Kontrol Faaliyetleri', likelihood: 4, impact: 5, keyControl: true, testAraligi: 6,
    },
    {
        kod: 'TFS-04', title: 'Çekilişte noter tutanağı ve grup doluluğu', processName: 'Çekilişli grup yönetimi', riskTitle: 'Doluluğu yetersiz grupta çekiliş yapılması', dayanak: 'Tasarruf Finansman Şirketleri Yönetmeliği, madde 21',
        description: 'Çekilişten önce grubun en az %40 dolu olduğu, çekilişten sonra noter tutanağının dosyada bulunduğu kontrol edilir.',
        type: 'Önleyici', method: 'Otomatik', frequency: 'Aylık', component: 'Risk Değerlendirmesi', likelihood: 3, impact: 4, keyControl: false, testAraligi: 12,
    },
    {
        kod: 'TFS-05', title: 'Erken teslimatta oran ve bekleme süresi', processName: 'Sözleşme açılışı ve tahsisat planlama', riskTitle: 'Süresi dolmadan tahsisat planlanması', dayanak: null,
        description: 'Tahsisat tarihinin sözleşmenin ilk 6 ayına ve toplam vadenin %45\'inden öncesine gelmediği sözleşme girişinde kontrol edilir.',
        type: 'Önleyici', method: 'Otomatik', frequency: 'Sürekli', component: 'Kontrol Faaliyetleri', likelihood: 3, impact: 4, keyControl: true, testAraligi: 12,
    },
    {
        kod: 'TFS-06', title: 'Taksit oranı ve azami vade sınırları', processName: 'Ürün tasarımı ve sözleşme girişi', riskTitle: 'Vade ve ödeme planı sınırlarının aşılması', dayanak: null,
        description: 'En düşük taksitin en yüksek taksitin üçte birinden az olmadığı, vadenin konutta 120, taşıtta 60 ayı geçmediği sözleşme girişinde kontrol edilir.',
        type: 'Önleyici', method: 'Otomatik', frequency: 'Sürekli', component: 'Kontrol Faaliyetleri', likelihood: 3, impact: 4, keyControl: false, testAraligi: 12,
    },
    {
        kod: 'TFS-07', title: 'Müşteri kabulünde yaptırım taraması ve iade hesabının doğrulanması', processName: 'Müşteri kabul ve ödeme', riskTitle: 'Yaptırım listesindeki kişiyle işlem yapılması, iadenin üçüncü kişiye ödenmesi', dayanak: '5549 sayılı Kanun',
        description: 'Yeni müşteri yaptırım listelerinde taranır. Fesih ve cayma iadeleri yalnızca sözleşme sahibinin adına kayıtlı hesaba ödenir.',
        type: 'Önleyici', method: 'Otomatik', frequency: 'Sürekli', component: 'Bilgi ve İletişim', likelihood: 5, impact: 5, keyControl: true, testAraligi: 6,
    },
    {
        kod: 'TFS-08', title: 'Haftalık likidite ve öz kaynak oranının mizanla karşılaştırılması', processName: 'Yasal raporlama', riskTitle: 'Likidite yetersizliğinin geç fark edilmesi ya da yanlış bildirilmesi', dayanak: null,
        description: 'BDDK\'ya bildirilen haftalık likidite yeterlilik oranı ile öz kaynak oranı mizandan yeniden hesaplanır, bildirimin süresinde yapıldığı kontrol edilir.',
        type: 'Tespit Edici', method: 'Yarı Otomatik', frequency: 'Haftalık', component: 'İzleme Faaliyetleri', likelihood: 4, impact: 5, keyControl: true, testAraligi: 3,
    },
    {
        kod: 'TFS-09', title: 'Sözleşme devri ve erken fesihte ikinci onay', processName: 'Sözleşme devir ve fesih', riskTitle: 'Muvazaalı devir ve suistimal', dayanak: null,
        description: 'Sözleşmenin ilk 90 günü içindeki yüksek tutarlı devir ve fesih taleplerini ikinci bir yetkili onaylar.',
        type: 'Önleyici', method: 'Elle', frequency: 'Sürekli', component: 'Risk Değerlendirmesi', likelihood: 4, impact: 4, keyControl: true, testAraligi: 6,
    },
    {
        kod: 'TFS-10', title: 'Onay, ödeme ve muhasebe yetkilerinin ayrılması', processName: 'Erişim ve yetki yönetimi', riskTitle: 'Aynı kişinin işlemi hem başlatıp hem sonuçlandırması', dayanak: null,
        description: 'Aynı kullanıcıda onay, ödeme ve muhasebe yetkilerinin birlikte bulunmadığı ve işlem kayıtlarının değiştirilmediği aylık olarak kontrol edilir.',
        type: 'Tespit Edici', method: 'Otomatik', frequency: 'Aylık', component: 'Kontrol Ortamı', likelihood: 4, impact: 5, keyControl: true, testAraligi: 6,
    },
];

export interface KutuphaneKontrolu {
    kod: string; title: string; description: string; processName: string; riskTitle: string; dayanak: string | null;
    type: string; method: string; frequency: string; component: string; likelihood: number; impact: number; keyControl: boolean; testAraligi: number;
}

/** Tasarruf finansman şirketleri için hazır kontroller. Mevzuat sınırlarını İç Kontrol gözden geçirir; değerler kullanıcı onayı olmadan değişmez. */
export const KONTROL_KUTUPHANESI: KutuphaneKontrolu[] = [
    {
        kod: 'TFS-01', title: 'Cayma süresi geçtikten sonra yapılan organizasyon ücreti iadelerinin incelenmesi', processName: 'Sözleşme cayma ve fesih', riskTitle: 'Süresi geçen iadelerle gelir kaybı ve tanıdığa ayrıcalık', dayanak: null,
        description: 'İlk 14 günden sonra organizasyon ücreti iade edilen dosyalar her ay listelenir. Gerekçe, yetkili onayı ve dilekçenin şirkete geldiği tarih kontrol edilir.',
        type: 'Tespit Edici', method: 'Yarı Otomatik', frequency: 'Aylık', component: 'Kontrol Faaliyetleri', likelihood: 4, impact: 4, keyControl: true, testAraligi: 6,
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
        kod: 'TFS-04', title: 'Çekiliş sonucunun noter tutanağıyla karşılaştırılması', processName: 'Çekilişli grup yönetimi', riskTitle: 'Çekilişte adı okunmayan müşteriye tahsisat hakkı verilmesi', dayanak: 'Tasarruf Finansman Şirketleri Yönetmeliği, madde 21',
        description: 'Çekilişten önce grubun en az %40 dolu olduğu kontrol edilir. Sistemde tahsisat hakkı verilen müşteri, noter tutanağındaki isimle karşılaştırılır.',
        type: 'Tespit Edici', method: 'Yarı Otomatik', frequency: 'Aylık', component: 'Kontrol Faaliyetleri', likelihood: 3, impact: 5, keyControl: true, testAraligi: 6,
    },
    {
        kod: 'TFS-05', title: 'Erken teslimatta oran ve bekleme süresi', processName: 'Sözleşme açılışı ve tahsisat planlama', riskTitle: 'Süresi dolmayan müşteriye öncelik verilmesi', dayanak: null,
        description: 'Tahsisat tarihinin sözleşmenin ilk 6 ayına ve toplam vadenin %45\'inden öncesine gelmediği sözleşme girişinde kontrol edilir.',
        type: 'Önleyici', method: 'Otomatik', frequency: 'Sürekli', component: 'Kontrol Faaliyetleri', likelihood: 3, impact: 4, keyControl: true, testAraligi: 12,
    },
    {
        kod: 'TFS-06', title: 'Taksit oranı ve vade üst sınırı', processName: 'Ürün tasarımı ve sözleşme girişi', riskTitle: 'Vade ve ödeme planı sınırlarının aşılması', dayanak: null,
        description: 'En düşük taksitin en yüksek taksitin üçte birinden az olmadığı, vadenin konutta 120, taşıtta 60 ayı geçmediği sözleşme girişinde kontrol edilir.',
        type: 'Önleyici', method: 'Otomatik', frequency: 'Sürekli', component: 'Kontrol Faaliyetleri', likelihood: 3, impact: 4, keyControl: false, testAraligi: 12,
    },
    {
        kod: 'TFS-07', title: 'Müşteri kabulünde yaptırım taraması', processName: 'Müşteri kabulü', riskTitle: 'Yaptırım listesindeki kişiyle işlem yapılması', dayanak: '5549 sayılı Kanun',
        description: 'Yeni müşteri, sözleşme imzalanmadan önce yaptırım listelerinde taranır; eşleşme çözülmeden sözleşme açılamaz.',
        type: 'Önleyici', method: 'Otomatik', frequency: 'Sürekli', component: 'Kontrol Faaliyetleri', likelihood: 3, impact: 5, keyControl: true, testAraligi: 6,
    },
    {
        kod: 'TFS-08', title: 'Haftalık likidite ve öz kaynak oranının mizanla karşılaştırılması', processName: 'Yasal raporlama', riskTitle: 'Likidite yetersizliğinin geç fark edilmesi ya da yanlış bildirilmesi', dayanak: null,
        description: 'BDDK\'ya bildirilen haftalık likidite yeterlilik oranı ile öz kaynak oranı mizandan yeniden hesaplanır, bildirimin süresinde yapıldığı kontrol edilir.',
        type: 'Tespit Edici', method: 'Yarı Otomatik', frequency: 'Haftalık', component: 'İzleme Faaliyetleri', likelihood: 4, impact: 5, keyControl: true, testAraligi: 3,
    },
    {
        kod: 'TFS-09', title: 'Sözleşme devrinde ikinci onay', processName: 'Sözleşme devri', riskTitle: 'Tahsisat hakkının para karşılığı el değiştirmesi, çalışanın aracılık etmesi', dayanak: null,
        description: 'Tahsisatı yaklaşan ya da yeni açılmış sözleşmelerin devrinde tarafların kimliği, devir bedeli ve çalışanlarla ilişkisi ikinci bir yetkili tarafından incelenir.',
        type: 'Önleyici', method: 'Elle', frequency: 'Sürekli', component: 'Kontrol Faaliyetleri', likelihood: 4, impact: 4, keyControl: true, testAraligi: 6,
    },
    {
        kod: 'TFS-10', title: 'Onay, ödeme ve muhasebe yetkilerinin ayrılması', processName: 'Erişim ve yetki yönetimi', riskTitle: 'Aynı kişinin işlemi hem başlatıp hem sonuçlandırması', dayanak: null,
        description: 'Aynı kullanıcıda onay, ödeme ve muhasebe yetkilerinin birlikte bulunmadığı ve işlem kayıtlarının değiştirilmediği aylık olarak kontrol edilir.',
        type: 'Tespit Edici', method: 'Otomatik', frequency: 'Aylık', component: 'Kontrol Ortamı', likelihood: 4, impact: 5, keyControl: true, testAraligi: 6,
    },
    {
        kod: 'TFS-11', title: 'Tahsisat tarihi değişikliklerinin incelenmesi', processName: 'Sözleşme açılışı ve tahsisat planlama', riskTitle: 'Tahsisat sırasının tanıdık müşteri için öne alınması', dayanak: null,
        description: 'Tahsisat tarihi öne alınan sözleşmeler her hafta listelenir; değişikliği yapan kişi, gerekçe ve onay kontrol edilir.',
        type: 'Tespit Edici', method: 'Yarı Otomatik', frequency: 'Haftalık', component: 'Kontrol Faaliyetleri', likelihood: 4, impact: 5, keyControl: true, testAraligi: 6,
    },
    {
        kod: 'TFS-12', title: 'Organizasyon ücreti indirimlerinde yetki sınırı', processName: 'Ürün tasarımı ve sözleşme girişi', riskTitle: 'Onaysız indirimle gelir kaybı', dayanak: null,
        description: 'İndirim oranı kişinin yetkisine göre sistemde sınırlanır; sınırı aşan indirim ikinci bir yetkilinin onayına gider.',
        type: 'Önleyici', method: 'Otomatik', frequency: 'Sürekli', component: 'Kontrol Faaliyetleri', likelihood: 4, impact: 4, keyControl: true, testAraligi: 6,
    },
    {
        kod: 'TFS-13', title: 'Satıcının ve satın alınan malın doğrulanması', processName: 'Tahsisat ve teminat', riskTitle: 'Gerçek olmayan alım için finansman kullandırılması', dayanak: null,
        description: 'Ödemeden önce tapu ya da araç kaydındaki satıcı, hesabın sahibi ve değerleme raporundaki bedel karşılaştırılır.',
        type: 'Önleyici', method: 'Elle', frequency: 'Sürekli', component: 'Kontrol Faaliyetleri', likelihood: 3, impact: 5, keyControl: true, testAraligi: 6,
    },
    {
        kod: 'TFS-14', title: 'İadenin yalnızca sözleşme sahibinin hesabına ödenmesi', processName: 'Sözleşme cayma ve fesih', riskTitle: 'İadenin başkasının hesabına ödenmesi', dayanak: null,
        description: 'Cayma ve fesih iadesinde hesap sahibinin adı ve kimlik numarası, sözleşme sahibiyle eşleşmeden ödeme çıkmaz.',
        type: 'Önleyici', method: 'Otomatik', frequency: 'Sürekli', component: 'Kontrol Faaliyetleri', likelihood: 3, impact: 5, keyControl: true, testAraligi: 6,
    },
    {
        kod: 'TFS-15', title: 'Cayma ve fesih iadelerinin süresinde ödenmesi', processName: 'Sözleşme cayma ve fesih', riskTitle: 'İadenin geç ya da eksik ödenmesi', dayanak: '6361 sayılı Kanun, madde 39/A',
        description: 'Açık iade talepleri kalan süreleriyle izlenir; süresi yaklaşan talep için sorumluya uyarı gider.',
        type: 'Önleyici', method: 'Yarı Otomatik', frequency: 'Günlük', component: 'Kontrol Faaliyetleri', likelihood: 2, impact: 3, keyControl: false, testAraligi: 12,
    },
];

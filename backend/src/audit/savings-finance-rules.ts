export interface SavingsFinanceRule {
    id: string;
    code: string;
    title: string;
    category:
        | 'MUSTERI_SOZLESME_LIMIT'
        | 'TAHSISAT_VADE'
        | 'ORGANIZASYON_TAKSIT'
        | 'CAYMA_FESIH'
        | 'GRUP_CEKILIS'
        | 'TEMINAT_ODEME'
        | 'LIKIDITE_FINANSAL_RASYO';
    categoryLabel: string;
    sourceTables: Array<'SOZLESME' | 'TESLIMAT' | 'ODEME'>;
    riskLevel: 'Kritik' | 'Yüksek' | 'Orta' | 'Düşük';
    periodComparison: {
        previousPeriod: {
            periodLabel: string;
            thresholdSummary: string;
        };
        currentPeriod: {
            periodLabel: string;
            effectiveDate: string;
            thresholdSummary: string;
        };
    };
    variables: string[];
    formulaSummary: string;
    findingTemplate: {
        title: string;
        criteria: string;
        conditionTemplate: string;
        rootCause: string;
        effect: string;
        recommendation: string;
    };
}

export const SAVINGS_FINANCE_RULES: SavingsFinanceRule[] = [
    {
        id: 'KURAL_01_KISI_BASI_AKTIF_SOZLESME_ADET_SINIRI',
        code: 'TFS-KRL-01',
        title: 'Bir Kişi veya Risk Grubuna En Fazla 2 Aktif Sözleşme (1 Konut/İş Yeri + 1 Taşıt) Açılabilmesi Kuralı',
        category: 'MUSTERI_SOZLESME_LIMIT',
        categoryLabel: 'Müşteri, Sözleşme Tavanı ve Risk Grubu Sınırları',
        sourceTables: ['SOZLESME'],
        riskLevel: 'Kritik',
        periodComparison: {
            previousPeriod: {
                periodLabel: 'Önceki Dönem Uygulaması',
                thresholdSummary: 'Toplam finansman limiti dahilinde aynı müşteriye birden fazla konut veya taşıt sözleşmesi açılabilmesi.'
            },
            currentPeriod: {
                periodLabel: 'Yürürlükteki Güncel Sınırlama',
                effectiveDate: '2025 - 2026 Güncel Düzenleme',
                thresholdSummary: 'Bir gerçek/tüzel kişinin (veya risk grubunun) aynı anda sahip olabileceği aktif sözleşme sayısı en fazla 2 adettir: En fazla 1 adet taşıt + en fazla 1 adet konut veya çatılı iş yeri.'
            }
        },
        variables: [
            'Müşteri TCKN / VKN ve Risk Grubu Kodu',
            'Müşterinin Aktif Konut / Çatılı İş Yeri Sözleşmesi Sayısı (Azami 1)',
            'Müşterinin Aktif Taşıt Sözleşmesi Sayısı (Azami 1)',
            'Toplam Aktif Proje / Sözleşme Sayısı (Azami 2)'
        ],
        formulaSummary: '(Aktif Konut/İş Yeri Sözleşmesi > 1) VEYA (Aktif Taşıt Sözleşmesi > 1) VEYA (Toplam Aktif Sözleşme > 2) ise AYKIRI.',
        findingTemplate: {
            title: 'Aynı Müşteri veya Risk Grubuna Yasal Sınırı Aşan Sayıda (1 Konut + 1 Taşıt Üzerinde) Aktif Sözleşme Açılması',
            criteria: 'Tasarruf Finansman Sözleşme Sınırları Düzenlemesi uyarınca; bir kişinin veya risk grubunun aynı anda sahip olabileceği aktif sözleşme sayısı en fazla bir adet taşıt ve en fazla bir adet konut/çatılı iş yeri olmak üzere toplam iki (2) adetle sınırlandırılmıştır. Aynı kişi adına birden fazla araç veya birden fazla konut projesi açılamaz.',
            conditionTemplate: 'Sözleşme portföyü örnekleminde, aynı müşteri (TCKN/VKN) veya aynı risk grubu adına eşzamanlı olarak birden fazla aktif konut ya da birden fazla aktif taşıt sözleşmesi bulunduğu ve toplam 2 aktif sözleşme sınırının aşıldığı tespit edilmiştir.',
            rootCause: 'Yeni sözleşme giriş ekranında müşterinin mevcut aktif sözleşme adedinin varlık kırılımı (1 Konut/İş Yeri + 1 Taşıt) bazında sistem tarafından bloklanmaması.',
            effect: 'Kişi başı sözleşme adedi kısıtının ihlali ve limitleri aşmak amacıyla parçalı sözleşme üretilmesi riski.',
            recommendation: 'Sözleşme açılış ekranında TCKN/VKN ve risk grubu bazında aktif sözleşme kontrolü yapılarak 2. konut veya 2. taşıt sözleşmesinin oluşturulması sistem tarafından otomatik engellenmelidir.'
        }
    },
    {
        id: 'KURAL_02_AZAMI_SOZLESME_TUTAR_TAVANI',
        code: 'TFS-KRL-02',
        title: 'Azami Sözleşme Tutar Tavanları (Taşıt: 6.250.000 TL / Konut ve Çatılı İş Yeri: 62.500.000 TL Kuralı)',
        category: 'MUSTERI_SOZLESME_LIMIT',
        categoryLabel: 'Müşteri, Sözleşme Tavanı ve Risk Grubu Sınırları',
        sourceTables: ['SOZLESME'],
        riskLevel: 'Kritik',
        periodComparison: {
            previousPeriod: {
                periodLabel: 'Önceki Dönem Tavan Tutarları',
                thresholdSummary: 'ÜFE güncellemesi öncesi alt dönem konut ve taşıt azami sözleşme limitleri.'
            },
            currentPeriod: {
                periodLabel: 'Güncel Azami Sözleşme Limitleri (ÜFE Endeksli)',
                effectiveDate: '2025 - 2026 Güncel Düzenleme',
                thresholdSummary: 'Taşıt finansmanında azami sözleşme tutarı 6.250.000 TL; Konut ve çatılı iş yeri finansmanında azami sözleşme tutarı 62.500.000 TL’dir. Bir kişi/risk grubunun tüm aktif sözleşmelerinin toplamı da 62.500.000 TL’yi aşamaz.'
            }
        },
        variables: [
            'Finansman Konusu (Taşıt / Konut / Çatılı İş Yeri)',
            'Tekil Sözleşme Bedeli (TL)',
            'Taşıt Üst Sınırı (6.250.000 TL)',
            'Konut / Çatılı İş Yeri Üst Sınırı (62.500.000 TL)',
            'Kişi / Risk Grubu Kümülatif Aktif Sözleşme Tutarı (<= 62.500.000 TL)'
        ],
        formulaSummary: '(Taşıt Sözleşme Bedeli > 6.250.000 TL) VEYA (Konut/İş Yeri Sözleşme Bedeli > 62.500.000 TL) VEYA (Risk Grubu Toplam Tutar > 62.500.000 TL) ise AYKIRI.',
        findingTemplate: {
            title: 'Taşıt (6.250.000 TL) ve Konut/Çatılı İş Yeri (62.500.000 TL) Azami Sözleşme Tutar Sınırlarının Aşılması',
            criteria: 'Tasarruf Finansman Sözleşme Sınırları (m.21 ve Güncel Kurul Kararları) uyarınca; bir kişi veya risk grubu için taşıt finansmanında azami sözleşme tutarı 6.250.000 TL, konut veya çatılı iş yeri finansmanında azami sözleşme tutarı 62.500.000 TL olup, aynı kişi/risk grubunun tüm aktif sözleşmelerinin toplam tutarı da 62.500.000 TL’yi aşamaz.',
            conditionTemplate: 'İncelenen sözleşme örnekleminde, taşıt finansmanında 6.250.000 TL veya konut/çatılı iş yeri finansmanında 62.500.000 TL üst sınırını aşan ya da proje bedeli artış tadilleriyle bu tavanların üzerine çıkan sözleşmeler tespit edilmiştir.',
            rootCause: 'Sözleşme tutar artırımı (tadil) ve grup birleştirme işlemlerinde güncel yasal tavanların (6,25 Milyon TL / 62,5 Milyon TL) sistem tarafından kontrol edilmemesi.',
            effect: 'Azami sözleşme büyüklüğü sınırlarının ihlali ve fon havuzunda aşırı büyüklükte tekil teslimat yükümlülüğü oluşması.',
            recommendation: 'Yeni sözleşme ve tutar artırım ekranlarına Taşıt <= 6.250.000 TL ve Konut/İş Yeri (veya Risk Grubu Toplamı) <= 62.500.000 TL parametrik tavan kilidi konulmalıdır.'
        }
    },
    {
        id: 'KURAL_03_YUKSEK_TUTARLI_SOZLESME_ESIGI_VE_KOTA',
        code: 'TFS-KRL-03',
        title: 'Yüksek Tutarlı Sözleşme Eşikleri (Taşıt > 5 Milyon TL, Konut > 12,5 Milyon TL) ve Portföy Kotası (%5 / %15 → %10)',
        category: 'MUSTERI_SOZLESME_LIMIT',
        categoryLabel: 'Müşteri, Sözleşme Tavanı ve Risk Grubu Sınırları',
        sourceTables: ['SOZLESME'],
        riskLevel: 'Kritik',
        periodComparison: {
            previousPeriod: {
                periodLabel: 'Önceki Dönem Yüksek Tutarlı Eşikleri',
                thresholdSummary: 'Genel/Taşıt sözleşmelerinde 2.509.800 TL; Konut ve çatılı iş yeri sözleşmelerinde 6.274.500 TL üzeri sözleşmeler yüksek tutarlı sayılmaktaydı.'
            },
            currentPeriod: {
                periodLabel: '29.12.2023 & 2025-2026 Güncel Eşikler ve Kademeli Kota',
                effectiveDate: '29.12.2023 - 2026',
                thresholdSummary: 'Taşıtta 5.000.000 TL, Konut/İş yerinde 12.500.000 TL üzeri sözleşmeler "Yüksek Tutarlı Sözleşme"dir (her yıl ÜFE oranında güncellenir). Toplam portföy içindeki payı %5’i aşamaz (01.01.2025 sonrası kurulan şirketlerde 30.06.2027’ye kadar %15, 31.12.2027’ye kadar %10).'
            }
        },
        variables: [
            'Finansman Konusuna Göre Yüksek Tutar Eşiği (Taşıt: 5.000.000 TL / Konut: 12.500.000 TL)',
            'Eski Dönem Eşikleri (2.509.800 TL / 6.274.500 TL)',
            'Yüksek Tutarlı Sözleşmelerin Toplam Tutarı (TL)',
            'Toplam Sözleşme Portföyüne Oranı (%5 Genel Kota / %15-%10 Kademeli Geçiş)'
        ],
        formulaSummary: '(Taşıt > 5.000.000 TL veya Konut > 12.500.000 TL) olan Yüksek Tutarlı Sözleşmelerin Toplam Portföy Payı > %5 (Geçişte %15/%10) ise AYKIRI.',
        findingTemplate: {
            title: 'Yüksek Tutarlı Sözleşme (Taşıt > 5 Milyon TL, Konut > 12,5 Milyon TL) Portföy Kotasının (%5) Aşılması',
            criteria: 'Yönetmelik m.21 ve ilgili Kurul kararları uyarınca; taşıtta 5.000.000 TL (önceki dönemde 2.509.800 TL), konut ve çatılı iş yerinde 12.500.000 TL (önceki dönemde 6.274.500 TL) üzerindeki sözleşmeler "Yüksek Tutarlı Sözleşme" olarak sınıflandırılır ve bunların toplam sözleşme tutarına oranı %5’i (kademeli geçiş kapsamındaki yeni şirketlerde 30.06.2027’ye kadar %15, 31.12.2027’ye kadar %10’u) aşamaz.',
            conditionTemplate: 'Portföy ve sözleşme örnekleminde, 5.000.000 TL (taşıt) ve 12.500.000 TL (konut/iş yeri) eşiğini aşan yüksek tutarlı sözleşmelerin toplam portföy içindeki payının yasal kota sınırını aştığı ve çekilişli gruplarda likidite yoğunlaşması yarattığı tespit edilmiştir.',
            rootCause: 'Yüksek tutarlı sözleşme satışlarında anlık portföy kotası (%5 / %15) doluluk kontrolünün satış ekranlarına entegre edilmemiş olması.',
            effect: 'Yüksek tutarlı sözleşme yoğunlaşmasına bağlı tahsisat likidite şoku ve mevzuat oran ihlali.',
            recommendation: 'Taşıt > 5.000.000 TL ve Konut > 12.500.000 TL sözleşmeler sistemde otomatik olarak "Yüksek Tutarlı" etiketlenmeli ve portföy kotası dolduğunda yeni yüksek tutarlı sözleşme onayı durdurulmalıdır.'
        }
    },
    {
        id: 'KURAL_04_TUZEL_KISI_SINIRLAMALARI',
        code: 'TFS-KRL-04',
        title: 'Tüzel Kişi Müşteri Yasakları: Konut Sözleşmesi Yasağı, Çekilişli Plan Yasağı ve %5 Portföy Sınırı (30.05.2025)',
        category: 'MUSTERI_SOZLESME_LIMIT',
        categoryLabel: 'Müşteri, Sözleşme Tavanı ve Risk Grubu Sınırları',
        sourceTables: ['SOZLESME'],
        riskLevel: 'Kritik',
        periodComparison: {
            previousPeriod: {
                periodLabel: '30.05.2025 Öncesi Dönem',
                thresholdSummary: 'Tüzel kişi müşterilerle konut finansmanı ve çekilişli plan sözleşmesi yapılabilmesi.'
            },
            currentPeriod: {
                periodLabel: '30.05.2025 Sonrası Kesin Kısıt Dönemi (RG: 32915)',
                effectiveDate: '30.05.2025',
                thresholdSummary: '1) Tüzel kişilerle KONUT sözleşmesi düzenlenemez (sadece taşıt veya çatılı iş yeri). 2) Tüzel kişilere ÇEKİLİŞLİ sözleşme yapılamaz. 3) Tüzel kişi toplam sözleşme tutarı toplam portföyün %5’ini aşamaz.'
            }
        },
        variables: [
            'Müşteri Türü (Gerçek / Tüzel)',
            'Sözleşme İmza Tarihi (>= 30.05.2025)',
            'Finansman Konusu (Konut Yasak / Sadece Taşıt ve Çatılı İş Yeri)',
            'Plan Türü (Çekilişli Yasak / Sadece Müşteri Bazlı Plan)',
            'Tüzel Kişi Sözleşmelerinin Toplam Portföye Oranı (<= %5)'
        ],
        formulaSummary: '30.05.2025 sonrası Tüzel Kişi sözleşmesinde (Konu == Konut VEYA Plan == Çekilişli VEYA Tüzel Portföy Oranı > %5) ise AYKIRI.',
        findingTemplate: {
            title: 'Tüzel Kişi Müşterilerle Yasaklı Sözleşme (Konut veya Çekilişli Plan) Düzenlenmesi ve %5 Portföy Sınırı Uyumsuzluğu',
            criteria: '30.05.2025 tarihli ve 32915 sayılı Resmi Gazete’de yayımlanan Yönetmelik değişikliği (m.21) uyarınca; tüzel kişi müşterilerle konut finansmanına yönelik sözleşme düzenlenemez, tüzel kişilere çekilişli sözleşme yapılamaz ve tüzel kişilerle yapılan toplam sözleşme tutarı toplam portföyün %5’ini aşamaz.',
            conditionTemplate: '30.05.2025 tarihi sonrasında düzenlenen sözleşmelerden seçilen örneklemde, tüzel kişi müşterilere konut edinimi veya çekilişli grup kapsamında sözleşme açıldığı ve tüzel kişi portföy payının %5 sınırına yaklaştığı/aştığı tespit edilmiştir.',
            rootCause: 'Müşteri tipi "Tüzel Kişi" seçildiğinde "Konut" ve "Çekilişli Plan" seçeneklerinin sözleşme modülünde otomatik olarak kapatılmamış olması.',
            effect: '30.05.2025 tarihli yönetmelik yasağının doğrudan ihlali ve sözleşmelerin geçersizlik riski.',
            recommendation: 'Müşteri kartı "Tüzel" olan kayıtlarda "Konut" ve "Çekilişli" seçenekleri sistemde tamamen devre dışı bırakılmalı ve %5 tüzel portföy tavanı anlık kontrol edilmelidir.'
        }
    },
    {
        id: 'KURAL_05_RISK_GRUBU_SINIRLANDIRMA',
        code: 'TFS-KRL-05',
        title: 'Risk Grubu (Eş, Çocuk ve Ortaklıklar) Kümülatif Sınırlandırma Kuralı (Adet, 62,5 Milyon TL Tavan ve %150 Rasyo)',
        category: 'MUSTERI_SOZLESME_LIMIT',
        categoryLabel: 'Müşteri, Sözleşme Tavanı ve Risk Grubu Sınırları',
        sourceTables: ['SOZLESME'],
        riskLevel: 'Kritik',
        periodComparison: {
            previousPeriod: {
                periodLabel: '29.12.2023 Öncesi Dönem',
                thresholdSummary: 'Sınırların ağırlıklı olarak tekil müşteri (TCKN/VKN) bazında izlenmesi.'
            },
            currentPeriod: {
                periodLabel: '29.12.2023 & 30.05.2025 Risk Grubu Konsolidasyonu',
                effectiveDate: '29.12.2023 - 30.05.2025',
                thresholdSummary: 'Bir gerçek kişi ile eşi, çocukları ve kontrol ettikleri ortaklıklar tek bir "Risk Grubu" sayılır. En fazla 2 sözleşme (1 konut + 1 taşıt), 62.500.000 TL üst tavan ve %150 öz kaynak rasyosu risk grubunun tamamına birlikte uygulanır.'
            }
        },
        variables: [
            'Risk Grubu Üyeleri (Gerçek Kişi, Eşi, Çocukları, Ortaklıkları)',
            'Risk Grubu Toplam Aktif Sözleşme Sayısı (<= 2: 1 Konut + 1 Taşıt)',
            'Risk Grubu Kümülatif Sözleşme Tutarı (<= 62.500.000 TL)',
            'Risk Grubu Devir / İlişkili Taraf Soyadı ve Ortaklık Eşleşmesi'
        ],
        formulaSummary: 'Aynı Risk Grubundaki kişilerin toplam aktif sözleşmesi > 2 VEYA toplam tutarı > 62.500.000 TL VEYA grup içi muvazaalı devir varsa AYKIRI.',
        findingTemplate: {
            title: 'Risk Grubu (Eş, Çocuk ve Ortaklık) Bağlantılarının Birleştirilmemesi Nedeniyle Grup Finansman Sınırlarının Aşılması',
            criteria: 'Yönetmelik kapsamında gerçek kişi ile eşi, çocukları ve bunların kontrol ettiği tüzel kişiler tek bir "Risk Grubu" oluşturur. Sözleşme adedi (1 konut + 1 taşıt) ve azami finansman tutarı (62.500.000 TL / %150 rasyo) sınırlarında risk grubu tek bir müşteri gibi değerlendirilir.',
            conditionTemplate: 'Örneklem incelemesinde, aynı aile/ortaklık (risk grubu) içerisindeki bireyler ve şirketler adına ayrı ayrı sözleşmeler açılarak risk grubu bazındaki sözleşme adedi ve azami finansman limitlerinin aşıldığı tespit edilmiştir.',
            rootCause: 'Müşteri kabul (KYC) ve sözleşme açılış aşamasında MERNİS aile bağı ve ticaret sicil ortaklık yapısının "Risk Grubu Kodu" altında konsolide edilmemesi.',
            effect: 'Risk grubu yoğunlaşma sınırlarının delinmesi ve tek bir ekonomik gruba aşırı fon tahsisi yapılması.',
            recommendation: 'Müşteri tanımlama ekranında eş, çocuk ve ortaklık ilişkilerini tek bir "Risk Grubu ID" altında birleştiren otomatik kontrol mekanizması devreye alınmalıdır.'
        }
    },
    {
        id: 'KURAL_06_BIRIKIM_SURE_ORANI',
        code: 'TFS-KRL-06',
        title: 'Tahsisat Asgari Birikim, Süre ve Çekiliş Talihlisi Ayrımı Kuralı (%40 / %45 Kuralı — Madde 21)',
        category: 'TAHSISAT_VADE',
        categoryLabel: 'Tahsisat ve Vade Uyumu',
        sourceTables: ['SOZLESME', 'TESLIMAT'],
        riskLevel: 'Kritik',
        periodComparison: {
            previousPeriod: {
                periodLabel: '2021 – Mayıs 2025 Dönemi (Asli Hüküm m.21)',
                thresholdSummary: 'Müşteri bazlı sözleşmelerde ve çekilişte adı okunmayanlarda asgari %40 birikim ve %40 süre; çekilişte adı okunan (noter talihlisi) sözleşmelerde ise %40 birikim aranmaksızın 150/180 gün bekleme süresi.'
            },
            currentPeriod: {
                periodLabel: 'Mayıs 2025+ Güncel Uygulama Dönemi',
                effectiveDate: '30.05.2025',
                thresholdSummary: 'Müşteri bazlı ve çekilişte adı okunmayan erken teslim sözleşmelerinde asgari %45 tasarruf birikim oranı şartı (çekilişte adı okunan noter talihlilerinde %45 birikim şartı aranmaz, 180 gün ve 5 taksit şartı aranır).'
            }
        },
        variables: [
            'Sözleşme İmza Tarihi (07.04.2021-28.12.2023 / 29.12.2023-29.05.2025 / 30.05.2025+)',
            'Plan Türü ve Çekiliş Durumu (Çekilişte Adı Okundu mu? Noter Çekiliş No)',
            'Sözleşme Bedeli (TL) ve Tahsisat Anındaki Toplam Birikim (TL)',
            'Birikim Oranı (%) = Birikim / Sözleşme Bedeli',
            'Geçen Süre Oranı (%) = Geçen Ay / Toplam Vade'
        ],
        formulaSummary: 'Çekilişte adı okunmuşsa (Noter Talihlisi) %40/%45 birikim şartına bakılmaz (yalnızca 150/180 gün bekleme kontrol edilir); çekilişte adı okunmamışsa veya müşteri bazlıysa sözleşme açılış tarihine göre Birikim < %40/%45 veya Süre < %40 ise AYKIRI.',
        findingTemplate: {
            title: 'Tahsisat İşlemlerinde Sözleşme Açılış Tarihine ve Çekiliş Durumuna Göre Asgari Birikim/Süre Eşiğine (%40 / %45) Uyulmaması',
            criteria: 'Yönetmelik m.21 ve dönemsel uygulama esasları uyarınca; müşteri bazlı sözleşmeler ile çekilişli olup noter çekilişinde henüz adı çıkmamış sözleşmelerde tahsisat yapılabilmesi için sözleşme açılış tarihine göre asgari %40 (30.05.2025 sonrası dönemde %45) tasarruf birikim oranına ve öngörülen sözleşme süresinin asgari %40’ına ulaşılması zorunludur. Yalnızca çekilişli sözleşmelerde noter çekilişinde adı okunan (talihli) müşterilerde %40/%45 birikim şartı aranmaksızın dönemsel en erken teslim günü (150/180 gün) kontrol edilir.',
            conditionTemplate: 'İncelenen örneklemde, noter çekilişinde adı okunmadığı (veya müşteri bazlı plan olduğu) halde, sözleşme açılış tarihine göre tabi olduğu dönemsel birikim eşiği (%40 / %45) ve asgari süre şartı tamamlanmadan tahsisat onayı verilen sözleşmeler tespit edilmiştir.',
            rootCause: 'Core sistem tahsisat onay ekranında sözleşme açılış tarihi ile noter çekiliş talihlisi statüsünü birlikte sorgulayan dinamik dönem eşiği (%40 / %45) kontrolünün parametrik olarak kilitlenmemiş olması.',
            effect: 'Tasarruf fon havuzundan erken nakit çıkışına bağlı likidite baskısı oluşması ve yasal uyumsuzluk riski.',
            recommendation: 'Core sistemde sözleşme açılış tarihine ve çekilişte adının okunup okunmadığına göre %40/%45 birikim ve 150/180 gün eşiklerinin otomatik kontrol edilmesi, şartları sağlamayan dosyalarda tahsisat onayının bloklanması sağlanmalıdır.'
        }
    },
    {
        id: 'KURAL_07_EN_ERKEN_TESLIM_GUN',
        code: 'TFS-KRL-07',
        title: 'En Erken Teslimat Bekleme Süresi ve 5 Taksit Şartı İhlali (150 Gün / 180 Gün Kuralı)',
        category: 'TAHSISAT_VADE',
        categoryLabel: 'Tahsisat ve Vade Uyumu',
        sourceTables: ['SOZLESME', 'TESLIMAT'],
        riskLevel: 'Kritik',
        periodComparison: {
            previousPeriod: {
                periodLabel: 'Önceki Dönem / Çekilişli Grup Taban Süresi (m.21/3-4)',
                thresholdSummary: 'Sözleşme veya gruba giriş tarihinden itibaren en az 150 gün geçmesi ve en az 5 tasarruf taksitinin ödenmesi.'
            },
            currentPeriod: {
                periodLabel: 'Güncel Uygulama Dönemi (Müşteri Bazlı / Erken Teslim)',
                effectiveDate: '30.05.2025',
                thresholdSummary: 'Peşinat ödense veya kurada çıksa dahi sözleşme tarihinden itibaren en az 180 gün (6 ay) geçmesi ve en az 5 tasarruf ödemesi yapılması.'
            }
        },
        variables: [
            'Sözleşme Başlangıç / Gruba Giriş Tarihi',
            'Planlanan veya Gerçekleşen Teslim Tarihi',
            'Geçen Gün Sayısı (Teslim Tarihi - Başlangıç Tarihi)',
            'Fiilen Ödenen Tasarruf Taksiti Sayısı (>= 5)',
            'Peşinat Oranı (%)'
        ],
        formulaSummary: 'Geçen Gün < 150 (güncel dönemde < 180 gün) VEYA Ödenen Taksit Sayısı < 5 iken yapılan tüm tahsisatlar AYKIRI.',
        findingTemplate: {
            title: 'Asgari Bekleme Süresi (150 / 180 Gün) ve 5 Taksit Şartı Tamamlanmadan Tahsisat Yapılması',
            criteria: 'Yönetmelik m.21 ve güncel uygulama esasları uyarınca; peşinatlı sözleşmelerde veya çekilişli gruplarda kurada çıkılsa dahi, sözleşme/gruba giriş tarihinden itibaren dönemsel kurala göre en az 150 gün (güncel uygulamada 180 gün) geçmeden ve en az 5 tasarruf taksiti tahsil edilmeden tahsisat ödemesi yapılamaz.',
            conditionTemplate: 'Örneklem incelemesinde, yüksek peşinat yatırıldığı veya ara ödeme yapıldığı gerekçesiyle 150/180 günlük yasal taban bekleme süresi ve 5 taksit şartı dolmadan teslimat ödemesi gerçekleştirilen sözleşmeler tespit edilmiştir.',
            rootCause: 'Peşinat ve ara ödemelerin vade öne çekme hesaplamasında 150/180 günlük mutlak taban süreyi delen manuel tarih revizyonlarına izin verilmesi.',
            effect: 'Yasal bekleme süresinin ihlali ve fon havuzunun erken nakit çıkışına maruz kalması.',
            recommendation: 'Teslimat modülünde sözleşme başlangıç tarihinden itibaren 150/180 gün ve 5 fiili taksit kontrolünün zorunlu sistem kuralı haline getirilmesi gerekmektedir.'
        }
    },
    {
        id: 'KURAL_08_AZAMI_VADE_SINIRI',
        code: 'TFS-KRL-08',
        title: 'Finansman Konusuna Göre Azami Vade Aşımı (Konut ve Çatılı İş Yeri: 120 Ay / Taşıt: 60 Ay — Madde 22)',
        category: 'TAHSISAT_VADE',
        categoryLabel: 'Tahsisat ve Vade Uyumu',
        sourceTables: ['SOZLESME'],
        riskLevel: 'Yüksek',
        periodComparison: {
            previousPeriod: {
                periodLabel: '2021 Öncesi Geçiş Dönemi',
                thresholdSummary: 'Sözleşme türüne göre serbest vade yapıları.'
            },
            currentPeriod: {
                periodLabel: 'Yürürlükteki Yasal Sınır (m.22)',
                effectiveDate: '07.04.2021 - 30.05.2025',
                thresholdSummary: 'Konut ve çatılı iş yeri finansmanında azami 120 ay; taşıt finansmanında azami 60 ay finansman vadesi. Konut, çatılı iş yeri ve taşıt dışında finansman sağlanamaz.'
            }
        },
        variables: [
            'Finansman Konusu (Yalnızca Konut / Çatılı İş Yeri / Taşıt)',
            'Finansman Dönemi Vadesi (Ay)',
            'Taksit Erteleme / Yapılandırma Ek Süresi (Ay)'
        ],
        formulaSummary: '(Konut/Çatılı İş Yeri VE Vade > 120 Ay) VEYA (Taşıt VE Vade > 60 Ay) VEYA (Konu != Konut/İş Yeri/Taşıt) ise AYKIRI.',
        findingTemplate: {
            title: 'Konut/Çatılı İş Yeri (120 Ay) ve Taşıt (60 Ay) Azami Vade Sınırlarının Aşılması',
            criteria: 'Yönetmelik m.22 uyarınca; kullandırılacak finansman döneminin azami vadesi konut ve çatılı iş yeri edinimlerinde 120 ayı, taşıt edinimlerinde ise 60 ayı aşamaz.',
            conditionTemplate: 'İncelenen sözleşme örnekleminde, ilk tesis aşamasında veya sonradan yapılan taksit erteleme/vade uzatımı işlemleri sonucunda konut sözleşmelerinde 120 ay, taşıt sözleşmelerinde 60 ay azami vade sınırının aşıldığı görülmüştür.',
            rootCause: 'Sözleşme tadil ve taksit dondurma ekranlarında toplam vadenin yasal tavan (120/60 ay) ile karşılaştırılmaması.',
            effect: 'Yasal vade sınırlarına aykırı sözleşme üretilmesi ve fon geri dönüş hızının yavaşlaması.',
            recommendation: 'İlk sözleşme girişi ve tüm vade uzatımı/dondurma işlemlerinde Konut/İş Yeri <= 120 ay ve Taşıt <= 60 ay üst sınır kontrolü sistem tarafından zorunlu tutulmalıdır.'
        }
    },
    {
        id: 'KURAL_09_ORGANIZASYON_UCRETI_TAKSIT',
        code: 'TFS-KRL-09',
        title: 'Organizasyon Ücreti %50 Peşinat Zorunluluğu, En Fazla 4 Taksit Sınırı ve Ek Ücret Yasağı',
        category: 'ORGANIZASYON_TAKSIT',
        categoryLabel: 'Organizasyon Ücreti ve Taksit Yapısı',
        sourceTables: ['SOZLESME', 'ODEME'],
        riskLevel: 'Yüksek',
        periodComparison: {
            previousPeriod: {
                periodLabel: 'Önceki Dönem Uygulaması',
                thresholdSummary: 'Organizasyon ücretinin tasarruf dönemine yayılarak 6-12+ taksitte tahsil edilebilmesi.'
            },
            currentPeriod: {
                periodLabel: 'Güncel Dönem Sınırlaması',
                effectiveDate: '30.05.2025',
                thresholdSummary: 'Organizasyon ücretinin en az %50’sinin ilk taksitle peşin alınması, kalan kısmının ikinci taksitle başlayarak en fazla 4 eşit taksitte tahsil edilmesi; kredi kartına ek taksit ve dosya/istihbarat masrafı yasağı.'
            }
        },
        variables: [
            'Toplam Organizasyon Ücreti (TL ve %)',
            'İlk Taksitle Tahsil Edilen Peşin Oran (>= %50)',
            'Kalan Organizasyon Ücreti Taksit Sayısı (<= 4)',
            'Kredi Kartı İlave Taksitlendirme ve Ek Dosya/Ekspertiz Ücreti Kontrolü'
        ],
        formulaSummary: 'İlk Tahsilat Oranı < %50 VEYA Kalan Taksit Sayısı > 4 VEYA Ek Dosya/İstihbarat Masrafı > 0 ise AYKIRI.',
        findingTemplate: {
            title: 'Organizasyon Ücretinde %50 Peşinat ve Azami 4 Taksit Sınırına Uyulmaması',
            criteria: 'Tasarruf Finansman Ücret ve Tahsilat Esasları uyarınca; organizasyon ücretinin en az %50’sinin ilk tasarruf dönemi taksitiyle birlikte peşin tahsil edilmesi, kalan kısmının ise ikinci taksitten başlayarak ardışık ve eşit şekilde en fazla 4 taksitte tahsil edilmesi zorunludur; kredi kartına ek taksit yapılamaz ve başka ad altında ek ücret alınamaz.',
            conditionTemplate: 'Tahsilat ve sözleşme örnekleminde; organizasyon ücretinin %50 peşinat şartı sağlanmadan 4 taksitten daha uzun vadeye yayıldığı veya kampanya adı altında sonraki aylara ötelendiği tespit edilmiştir.',
            rootCause: 'Satış ekranlarında kampanya tanımlamaları sırasında organizasyon ücreti ödeme planının manuel olarak 4 taksit üzerine çıkarılabilmesi.',
            effect: 'Yasal tahsilat sınırlarına uyumsuzluk ve erken fesih/iptal durumlarında tahsil edilemeyen organizasyon ücreti kaybı.',
            recommendation: 'Ödeme planı oluşturma modülünde organizasyon ücreti peşinatının asgari %50 ve kalan taksit sayısının azami 4 olması sistem kuralı olarak sabitlenmelidir.'
        }
    },
    {
        id: 'KURAL_10_TAKSIT_DENGESI_1_3',
        code: 'TFS-KRL-10',
        title: 'Ödeme Planı Taksit Dengesi (En Düşük / En Yüksek Taksit 1/3 Kuralı) ve Çekilişli Taksit Tabanı (30.05.2025)',
        category: 'ORGANIZASYON_TAKSIT',
        categoryLabel: 'Organizasyon Ücreti ve Taksit Yapısı',
        sourceTables: ['SOZLESME', 'ODEME'],
        riskLevel: 'Yüksek',
        periodComparison: {
            previousPeriod: {
                periodLabel: 'Önceki Dönem (Kademeli / Balon Ödeme Planları)',
                thresholdSummary: 'Çok düşük başlangıç taksiti ile başlayıp teslimat sonrası fahiş artan taksit planları.'
            },
            currentPeriod: {
                periodLabel: '30.05.2025 ve Güncel Uygulama Dönemi',
                effectiveDate: '30.05.2025',
                thresholdSummary: 'Peşinat hariç en düşük taksit tutarı en yüksek taksitin 1/3’ünden (%33,3) az olamaz; çekilişli sözleşmelerde tahsisat tarihine kadar ödenecek taksitler (Toplam Tutar / Vade) tutarının altında olamaz.'
            }
        },
        variables: [
            'Peşinat Hariç En Düşük Taksit Tutarı (TL)',
            'En Yüksek Taksit Tutarı (TL)',
            'Min / Max Taksit Oranı (>= %33,3)',
            'Çekilişli Sözleşmede Tahsisat Öncesi Taksit vs (Toplam Tutar / Vade)'
        ],
        formulaSummary: '(En Düşük Taksit < En Yüksek Taksit / 3) VEYA (Çekilişli Sözleşmede Tahsisat Öncesi Taksit < Toplam Tutar / Vade) ise AYKIRI.',
        findingTemplate: {
            title: 'Ödeme Planlarında 1/3 Taksit Dengesi ve Çekilişli Sözleşme Asgari Taksit Kuralına Aykırılık',
            criteria: '30.05.2025 tarihli düzenleme ve Ödeme Planı Esasları uyarınca; peşinat hariç ödeme planındaki en düşük taksit tutarı en yüksek taksit tutarının üçte birinden (1/3) az olamaz ve çekilişli sözleşmelerde tahsisat tarihine kadar ödenecek taksitler toplam tutarın vadeye bölünmesiyle bulunan tutarın altında belirlenemez.',
            conditionTemplate: 'İncelenen sözleşme ödeme planlarında, müşteri kazanımı amacıyla ilk aylardaki taksitlerin en yüksek taksitin 1/3’ünün altında belirlendiği ve çekilişli gruplarda tahsisat öncesi taksitlerin ortalama taksit tutarının altında kaldığı tespit edilmiştir.',
            rootCause: 'Ödeme planı simülasyon aracında 1/3 taksit dengesi ve (Toplam Tutar / Vade) taban kontrolünün aktif olmaması.',
            effect: 'Teslimat sonrasında aşırı artan taksitler nedeniyle temerrüt oranının yükselmesi ve fon havuzu nakit akış dengesinin bozulması.',
            recommendation: 'Teklif ve sözleşme ekranlarında (Min Taksit / Max Taksit >= 1/3) ve çekilişli gruplarda (Taksit >= Toplam Tutar / Vade) doğrulaması zorunlu kılınmalıdır.'
        }
    },
    {
        id: 'KURAL_11_CEKILISLI_GRUP_DOLULUK',
        code: 'TFS-KRL-11',
        title: 'Çekilişli Gruplarda %40 Asgari Doluluk Şartı, Öz Kaynak Tamamlaması ve Aylık Çoklu Tahsisat Kısıtı (Madde 16 & 21)',
        category: 'GRUP_CEKILIS',
        categoryLabel: 'Çekilişli Grup ve Havuz Kuralları',
        sourceTables: ['SOZLESME', 'TESLIMAT'],
        riskLevel: 'Kritik',
        periodComparison: {
            previousPeriod: {
                periodLabel: '2021 – 2025 Dönemi',
                thresholdSummary: 'Grubun toplam tasarruf ay sayısının asgari %40’ı kadar müşteri olmadan grup başlatılamaz; altına düşerse şirket öz kaynakla tamamlar.'
            },
            currentPeriod: {
                periodLabel: '30.05.2025 Güncellemesi (RG: 32915)',
                effectiveDate: '30.05.2025',
                thresholdSummary: '%40 asgari müşteri doluluk şartına ek olarak, bir çekiliş grubunda bir ay içinde birden fazla müşteriye tahsisat yapılması kısıtlanmıştır.'
            }
        },
        variables: [
            'Grup Tasarruf Ay Sayısı (Örn: 60 Ay)',
            'Gruptaki Aktif Sözleşmeli Müşteri Sayısı',
            'Grup Doluluk Oranı (%) = Müşteri Sayısı / Tasarruf Ay Sayısı (>= %40)',
            'Eksik Kontenjanın Şirket Öz Kaynağı İle Tamamlanma Durumu',
            'Aynı Grupta Bir Ay İçinde Yapılan Tahsisat Sayısı (<= 1)'
        ],
        formulaSummary: 'Grup Doluluk Oranı < %40 (Öz Kaynak tamamlaması yok) VEYA Aynı Grupta Aylık Tahsisat > 1 ise AYKIRI.',
        findingTemplate: {
            title: 'Çekilişli Gruplarda %40 Asgari Doluluk Oranı Sağlanmadan Tasarruf Döneminin Başlatılması veya Aylık Çoklu Tahsisat Kısıtının Aşılması',
            criteria: 'Yönetmelik m.16 ve m.21 (30.05.2025 değişikliği) uyarınca; grubun toplam tasarruf ay sayısının asgari %40’ı kadar müşteri bulunmadan tasarruf dönemi başlatılamaz, cayma/fesih nedeniyle bu oranın altına düşüldüğünde şirket eksik kısmı öz kaynaklarıyla tamamlar ve bir çekiliş grubunda bir ay içinde birden fazla müşteriye tahsisat yapılması kısıtlanmıştır.',
            conditionTemplate: 'İncelenen çekilişli grup örnekleminde, asgari %40 müşteri doluluk oranına ulaşılmadan tahsilat ve noter çekiliş sürecinin başlatıldığı veya fesihler sonrası %40 altına düşen gruplarda öz kaynak tamamlaması yapılmadığı tespit edilmiştir.',
            rootCause: 'Grup açılış ve noter çekiliş listesi oluşturma aşamasında %40 doluluk ve aylık tahsisat adedi kontrolünün sistem tarafından otomatik denetlenmemesi.',
            effect: 'Grup içi fon birikiminin aylık tahsisat tutarını karşılayamaması ve çekilişli grup sürdürülebilirliğinin bozulması.',
            recommendation: 'Grup doluluk oranı %40’ın altında olan çekilişli gruplarda sistemin otomatik uyarı üretmesi ve öz kaynak tamamlaması yapılmadan çekiliş listesini onaylamaması sağlanmalıdır.'
        }
    },
    {
        id: 'KURAL_12_TASARRUF_DONEMI_TEMINAT_YASAGI',
        code: 'TFS-KRL-12',
        title: 'Tasarruf Döneminde Müşteriden Teminat (İpotek / Rehin / Senet) Alınması Yasağı ve Teslimat Teminat Kontrolü',
        category: 'TEMINAT_ODEME',
        categoryLabel: 'Teminat, Ödeme ve Satıcı Doğrulama Kuralları',
        sourceTables: ['SOZLESME', 'TESLIMAT'],
        riskLevel: 'Kritik',
        periodComparison: {
            previousPeriod: {
                periodLabel: '2021 Öncesi Uygulamalar',
                thresholdSummary: 'Tasarruf döneminde taksitler için senet/teminat alınabilmesi.'
            },
            currentPeriod: {
                periodLabel: 'Yürürlükteki Kesin Yasak',
                effectiveDate: '07.04.2021 - 30.05.2025',
                thresholdSummary: 'Tasarruf döneminde (tahsisat/teslimat gerçekleşmeden önce) müşteriden ipotek, rehin veya senet gibi hiçbir teminat alınamaz. Teslimat aşamasında ise satıcıya ödeme yapılmadan önce şirket lehine ipotek/rehin tesisi zorunludur.'
            }
        },
        variables: [
            'Sözleşme Dönemi (Tasarruf Dönemi / Finansman Dönemi)',
            'Tasarruf Döneminde Alınan Senet / İpotek / Kefalet Kaydı (Kesin Yasak)',
            'Teslimat (Finansman) Döneminde Tesis Edilen İpotek / Araç Rehni Durumu',
            'Ekspertiz Değeri vs Teslimat Tutarı'
        ],
        formulaSummary: '(Dönem == Tasarruf Dönemi ve Teminat/Senet Alınmış) VEYA (Dönem == Teslimat ve İpotek/Rehin Tesis Edilmeden Ödeme Çıkışı) ise AYKIRI.',
        findingTemplate: {
            title: 'Tasarruf Döneminde Müşteriden Teminat/Senet Alınması Yasağına veya Teslimat Aşamasında Rehin/İpotek Tesisi Şartına Uyulmaması',
            criteria: 'Tasarruf Finansman Yönetmeliği uyarınca; henüz tahsisat gerçekleşip teslimat yapılmadığı tasarruf döneminde müşteriden ipotek, rehin veya senet gibi hiçbir teminat alınamaz. Finansman (teslimat) aşamasında ise konut/taşıt üzerine rehin/ipotek tesis edilmeden ödeme çıkışı yapılamaz.',
            conditionTemplate: 'Dosya incelemelerinde, henüz tasarruf döneminde olan müşterilerden senet/teminat belgesi alındığı veya teslimat aşamasında araç rehni/konut ipoteği sistemsel olarak doğrulanmadan ödeme talimatı verildiği tespit edilmiştir.',
            rootCause: 'Sözleşme aşaması (Tasarruf Dönemi vs. Finansman Dönemi) ile teminat modülü kurallarının birbirine bağlanmamış olması.',
            effect: 'Tasarruf döneminde teminat alma yasağının ihlali veya teslimat sonrasında teminatsız alacak riski oluşması.',
            recommendation: 'Tasarruf dönemindeki sözleşmeler için teminat/senet giriş ekranları kapatılmalı; teslimat ödemelerinde ise tapu ipotek / EGM araç rehin teyidi olmadan EFT çıkışı engellenmelidir.'
        }
    },
    {
        id: 'KURAL_13_CAYMA_14_GUN_VE_FESIH_6_AY_IADE',
        code: 'TFS-KRL-13',
        title: '14 Günlük Cayma Hakkı (Organizasyon Ücreti Dahil Kesintisiz İade) ve 6 Ay (180 Gün) Fesih Birikim İadesi (Madde 17)',
        category: 'CAYMA_FESIH',
        categoryLabel: 'Cayma, Fesih ve İade Süreçleri',
        sourceTables: ['SOZLESME', 'ODEME'],
        riskLevel: 'Yüksek',
        periodComparison: {
            previousPeriod: {
                periodLabel: '6361 Sayılı Kanun m.39/A ve Yönetmelik m.17',
                thresholdSummary: '14 gün içinde caymada organizasyon ücreti dahil tam iade; fesihte birikimlerin Kurulca belirlenen sürede iadesi.'
            },
            currentPeriod: {
                periodLabel: 'Güncel Dönem İade Kuralları (Defaten ve Müşteri Hesabına Ödeme)',
                effectiveDate: '07.04.2021 - 30.05.2025',
                thresholdSummary: '1) İmza tarihinden itibaren 14 gün içinde caymada organizasyon ücreti dahil tüm ödemeler 14 gün içinde kesintisiz iade edilir. 2) Fesihte tasarruf birikimi azami 6 ay (180 gün) içinde müşterinin kendi hesabına defaten ödenir.'
            }
        },
        variables: [
            'Sözleşme İmza Tarihi ve Ayrılma Türü (CAYMA <= 14 Gün / FESIH > 14 Gün)',
            'Talep Tarihi ile Fiili İade Tarihi Arasındaki Gün Sayısı (Cayma <= 14 Gün, Fesih <= 180 Gün)',
            'Caymada Organizasyon Ücreti Kesintisi (0 TL Olmalı)',
            'Fesihte İadenin Defaten (Tek Seferde) ve Müşteri IBAN’ına Yapılma Durumu'
        ],
        formulaSummary: '(Cayma İade Süresi > 14 Gün VEYA Caymada Kesinti > 0) VEYA (Fesih İade Süresi > 180 Gün VEYA Parçalı İade) ise AYKIRI.',
        findingTemplate: {
            title: '14 Günlük Cayma (Kesintisiz İade) ve 6 Aylık (180 Gün) Fesih Tasarruf İadesi Süre ve Esaslarına Uyulmaması',
            criteria: '6361 sayılı Kanun m.39/A ve Yönetmelik m.17 uyarınca; sözleşme imza tarihini takip eden 14 gün içinde cayma hakkını kullanan müşterilere organizasyon ücreti dahil tüm ödemeler 14 gün içinde kesintisiz iade edilmeli, fesih taleplerinde ise tasarruf birikimleri azami 6 ay (180 gün) içinde müşterinin kendi hesabına defaten ödenmelidir.',
            conditionTemplate: 'İptal ve fesih örnekleminde, 14 günlük cayma bildirimlerinde iade süresinin 14 günü aştığı veya organizasyon ücreti kesintisi yapıldığı; fesih dosyalarında ise 180 günlük azami iade süresinin geçirildiği tespit edilmiştir.',
            rootCause: 'Şubelerden alınan cayma/fesih taleplerinin merkeze geç iletilmesi ve iade kuyruğunda otomatik SLA takibinin bulunmaması.',
            effect: 'Müşteri şikayetleri, temerrüt faizi yükü ve tüketici hakları ihlali yaptırımı.',
            recommendation: 'İlk 14 gün içindeki talepler otomatik olarak "Kesintisiz Cayma İadesi (14 Gün SLA)", sonraki talepler "Fesih İadesi (180 Gün SLA - Defaten Ödeme)" olarak sistemde kilitlenmelidir.'
        }
    },
    {
        id: 'KURAL_14_TAHSISAT_10_IS_GUNU_VE_KONU_DEGISIKLIGI',
        code: 'TFS-KRL-14',
        title: 'Tahsisat Ödemesi (En Geç 10 İş Günü — 30.05.2025) ve Sözleşme Konusu Değişikliği Hakkı (1 Defa / 15 İş Günü — 29.12.2023)',
        category: 'TAHSISAT_VADE',
        categoryLabel: 'Tahsisat ve Vade Uyumu',
        sourceTables: ['TESLIMAT', 'SOZLESME'],
        riskLevel: 'Kritik',
        periodComparison: {
            previousPeriod: {
                periodLabel: '29.12.2023 Değişikliği (RG: 32414)',
                thresholdSummary: 'Müşteriye tasarruf dönemi bitimine kadar sözleşme konusunu (konut/taşıt) 1 defaya mahsus değiştirme hakkı tanınmış ve talebin en geç 15 iş günü içinde yerine getirilmesi zorunlu kılınmıştır.'
            },
            currentPeriod: {
                periodLabel: '30.05.2025 Değişikliği (RG: 32915)',
                effectiveDate: '30.05.2025',
                thresholdSummary: 'Tahsisat ödemelerinin sözleşmedeki/hak edişteki tarihten itibaren en geç 10 iş günü içinde tamamlanması zorunludur.'
            }
        },
        variables: [
            'Sözleşmedeki / Hak Edişteki Planlanan Teslim Tarihi',
            'Fiili Ödeme (Teslimat) Tarihi ve Geçen İş Günü (<= 10 İş Günü)',
            'Sözleşme Konusu Değişiklik Sayısı (En Fazla 1 Defa)',
            'Konu Değişikliği Talebi Sonuçlandırma Süresi (<= 15 İş Günü)'
        ],
        formulaSummary: 'Tahsisat Ödeme Süresi > 10 İş Günü VEYA Konu Değişikliği Sayısı > 1 VEYA Konu Değişikliği Süresi > 15 İş Günü ise AYKIRI.',
        findingTemplate: {
            title: 'Tahsisat Ödemelerinin 10 İş Günü Sınırını Aşması ve Sözleşme Konusu Değişikliği (1 Defa / 15 İş Günü) Süreç Uyumsuzluğu',
            criteria: '29.12.2023 ve 30.05.2025 tarihli Yönetmelik değişiklikleri uyarınca; tahsisat ödemelerinin sözleşmedeki tarihten itibaren en geç 10 iş günü içinde tamamlanması, sözleşme konusu değişiklik taleplerinin ise tasarruf dönemi bitimine kadar en fazla 1 defaya mahsus olmak üzere en geç 15 iş günü içinde sonuçlandırılması zorunludur.',
            conditionTemplate: 'Teslimat dosyaları örnekleminde, hak ediş tarihinden itibaren 10 iş günü içinde ödemesi tamamlanmayan dosyalar ile birden fazla kez sözleşme konusu değiştirilen veya 15 iş günü sınırını aşan talepler tespit edilmiştir.',
            rootCause: 'Ekspertiz/ipotek süreçleri ile hazine ödeme onayları arasında 10 iş günü SLA takibinin bulunmaması.',
            effect: 'Yasal ödeme süresi (10 iş günü) ihlali ve müşteri mağduriyeti.',
            recommendation: 'Tahsisat hak ediş tarihinden itibaren 10 iş günü ve konu değişikliği taleplerinde 15 iş günü SLA sayaçları iş akışı motoruna tanımlanmalıdır.'
        }
    },
    {
        id: 'KURAL_15_SOZLESMESIZ_TAHSILAT_PROMOSYON_ACENTE_YASAGI',
        code: 'TFS-KRL-15',
        title: 'Sözleşmesiz Tahsilat Yasağı, Promosyon/Hediye Yasağı, Acente Yasağı ve Satıcı IBAN Zorunluluğu (30.05.2025)',
        category: 'TEMINAT_ODEME',
        categoryLabel: 'Teminat, Ödeme ve Satıcı Doğrulama Kuralları',
        sourceTables: ['ODEME', 'TESLIMAT'],
        riskLevel: 'Kritik',
        periodComparison: {
            previousPeriod: {
                periodLabel: 'Önceki Dönem Uygulamaları',
                thresholdSummary: 'Ön kayıt/kapora tahsilatları ve müşteri kazanım promosyonları.'
            },
            currentPeriod: {
                periodLabel: '30.05.2025 Kesin Yasak Dönemi (RG: 32915)',
                effectiveDate: '30.05.2025',
                thresholdSummary: '1) Resmi sözleşme imzalanmadan hiçbir ad altında tahsilat yapılamaz. 2) Müşteri kazanımı için hediye, promosyon, hediye çeki verilemez. 3) Şube dışında acente/temsilcilik açılamaz. 4) Tahsisat yalnızca mal/hizmet satıcısı üçüncü kişi IBAN’ına ödenir.'
            }
        },
        variables: [
            'İlk Tahsilat Tarihi vs Sözleşme İmza Tarihi',
            'Alacaklı Türü (Satıcı / Müşteri / İlişkili Taraf)',
            'IBAN Sahipliği ve Tapu/Noter Satıcı Eşleşmesi',
            'Promosyon / Hediye Çeki / Acente Komisyonu Çıkışı'
        ],
        formulaSummary: '(Tahsilat Tarihi < Sözleşme İmza Tarihi) VEYA (Tahsisat Çıkışında Alacaklı == Müşteri) VEYA (Promosyon/Hediye Ödemesi Var) ise AYKIRI.',
        findingTemplate: {
            title: 'Sözleşme İmzalanmadan Tahsilat Kabul Edilmesi, Promosyon Verilmesi veya Tahsisatın Satıcı Dışındaki Hesaba Ödenmesi',
            criteria: '30.05.2025 tarihli Yönetmelik değişikliği uyarınca; resmi sözleşme imzalanmaksızın hiçbir ad altında ödeme kabul edilemez, yeni müşteri kazanımı için promosyon/hediye sağlanamaz, acente kullanılamaz ve tahsisat ödemeleri doğrudan mal veya hizmet satıcısının banka hesabına yapılmalıdır.',
            conditionTemplate: 'Ödeme hareketleri örnekleminde, sözleşme imza tarihinden önce "ön kayıt/kapora" açıklamasıyla tahsilat yapılan kayıtlar ve satıcı IBAN doğrulaması tamamlanmadan ödeme emri oluşturulan işlemler tespit edilmiştir.',
            rootCause: 'Sanal POS ve banka entegrasyonunda aktif/imzalı sözleşme numarası olmadan tahsilat kabul edilmesi.',
            effect: 'Sözleşmesiz tahsilat ve promosyon yasağının ihlali ile fiktif alım-satım yoluyla nakit çekimi riski.',
            recommendation: 'İmzalı sözleşme statüsü "AKTİF" olmadan tahsilat ekranları kapatılmalı ve teslimat ödemelerinde yalnızca tapu/noter satıcısının doğrulanmış IBAN’ına EFT çıkışına izin verilmelidir.'
        }
    },
    {
        id: 'KURAL_16_LIKIDITE_YETERLILIK_ORANI_TEBLIGI',
        code: 'TFS-KRL-16',
        title: 'Likidite Yeterlilik Oranı (LYO >= %100, %120 ve 6 Hafta %200 Eşiği, 90 Gün Geciken Alacak Dışlama — 01.01.2026 Tebliği)',
        category: 'LIKIDITE_FINANSAL_RASYO',
        categoryLabel: 'Likidite ve Koruyucu Finansal Rasyo Kuralları',
        sourceTables: ['ODEME', 'TESLIMAT'],
        riskLevel: 'Kritik',
        periodComparison: {
            previousPeriod: {
                periodLabel: '2026 Öncesi Genel Likidite İzlemesi',
                thresholdSummary: '30 günlük teslimat yükümlülüğü ve genel nakit akış izlemesi.'
            },
            currentPeriod: {
                periodLabel: '01.01.2026 Likidite Yeterlilik Oranı (LYO) Tebliği',
                effectiveDate: '01.01.2026',
                thresholdSummary: '1) 30 günlük (Nakit Girişi / Nakit Çıkışı) haftalık basit ortalaması >= %100 olmalı. 2) %120 altına düşüş veya üst üste 6 hafta %200 altı ivedilikle raporlanır. 3) %100 altı uyumsuzluk 2 haftada giderilmeli ve yılda 6 defayı aşmamalı. 4) 90 günden fazla geciken tasarruf ödemeleri nakit girişine dahil edilmez.'
            }
        },
        variables: [
            '30 Günlük Beklenen Nakit Girişi (90+ Gün Geciken Alacaklar Hariç)',
            '30 Günlük Beklenen Nakit Çıkışı (Tahsisat + Cayma/Fesih İadeleri + Davranışsal Ek İadeler)',
            'Haftalık Ortalama LYO (%) = Nakit Girişi / Nakit Çıkışı (>= %100)',
            'Erken Uyarı ve Bildirim Eşikleri (%120 Altı ve 6 Hafta Üst Üste %200 Altı)',
            'Yıllık Uyumsuzluk Sayısı (<= 6 Defa) ve Giderme Süresi (<= 2 Hafta)'
        ],
        formulaSummary: '(Haftalık LYO < %100) VEYA (LYO < %120 Bildirimsiz) VEYA (90+ Gün Geciken Alacak Nakit Girişine Dahil Edilmiş) ise AYKIRI.',
        findingTemplate: {
            title: 'Likidite Yeterlilik Oranı (LYO) Hesaplamasında 90+ Gün Geciken Alacakların Dışlanmaması ve %100 / %120 Eşik Uyumsuzluğu',
            criteria: '01.01.2026 yürürlük tarihli Likidite Yeterlilik Oranının Hesaplanmasına İlişkin Tebliğ uyarınca; 30 günlük nakit giriş/çıkış oranının haftalık ortalaması %100’den az olamaz, 90 günden fazla geciken alacaklar nakit girişine dahil edilemez, %120 altı veya 6 hafta üst üste %200 altı durumlar ivedilikle raporlanır ve %100 altı uyumsuzluk en geç 2 hafta içinde giderilir.',
            conditionTemplate: 'Likidite ve tahsilat hareketleri incelemesinde, 90 günden fazla gecikmiş sözleşme taksitlerinin 30 günlük beklenen nakit girişi projeksiyonuna dahil edildiği ve haftalık LYO’nun %120 erken uyarı eşiği altına gerilediği dönemler tespit edilmiştir.',
            rootCause: 'LYO hesaplama motorunda 90+ gün gecikmeli alacak filtresinin ve davranışsal fesih iade katsayısının tam otomatik çalışmaması.',
            effect: 'Likidite yeterlilik oranının olduğundan yüksek raporlanması ve tahsisat/iade ödemelerinde nakit sıkışıklığı riski.',
            recommendation: 'Hazine LYO raporlama modülünde 90+ gün gecikmeli alacaklar otomatik dışlanmalı, %120 ve %200 (6 hafta) eşikleri için otomatik alarm üretilmelidir.'
        }
    },
    {
        id: 'KURAL_17_KORUYUCU_FINANSAL_RASYOLAR_VE_SUBE_OZKAYNAK',
        code: 'TFS-KRL-17',
        title: 'Koruyucu Hükümler: %3 Standart Oran, %200 Finansman Sınırı, %30 Dış Borçlanma, Şube Başına 10M TL Öz Kaynak, %25 Gayrimenkul ve Binde 5 İhtiyat (m.6, 19-25)',
        category: 'LIKIDITE_FINANSAL_RASYO',
        categoryLabel: 'Likidite ve Koruyucu Finansal Rasyo Kuralları',
        sourceTables: ['SOZLESME', 'ODEME'],
        riskLevel: 'Kritik',
        periodComparison: {
            previousPeriod: {
                periodLabel: '2021 – Mayıs 2025 Dönemi',
                thresholdSummary: 'Şube başına 1.000.000 TL öz kaynak; Standart Oran >= %3; Toplam Finansman <= %200.'
            },
            currentPeriod: {
                periodLabel: '30.05.2025 Değişikliği ve Koruyucu Hükümler (m.6, m.19-25)',
                effectiveDate: '30.05.2025',
                thresholdSummary: '1) Standart Oran (Öz Kaynak/Aktif ve Öz Kaynak/Sözleşme) >= %3 (altında yeni sözleşme yasağı), 2) Toplam Finansman <= (Fon Havuzu + Öz Kaynak) x %200, 3) Banka/Dış Borçlanma <= Öz Kaynak x %30, 4) Şube Başına Öz Kaynak >= 10.000.000 TL (yeniden değerleme hariç), 5) Org. ücreti binde 5 (%0,5) öz kaynak izlemesi, 6) Gayrimenkul <= Öz Kaynak x %25, 7) Yıllık Bağış <= Öz Kaynak x binde 4 (%0,4), 8) En az 3 GMY zorunluluğu.'
            }
        },
        variables: [
            'Standart Oran: Öz Kaynak / Toplam Aktifler (>= %3) ve Öz Kaynak / Toplam Sözleşme (>= %3)',
            'Toplam Finansman / (Fon Havuzu + Öz Kaynak) Oranı (<= %200)',
            'Banka ve Dış Kaynaklı Mali Yükümlülük / Öz Kaynak Oranı (<= %30)',
            'Net Öz Kaynak (Gayrimenkul Yeniden Değerleme Hariç) / Şube Sayısı (>= 10.000.000 TL)',
            'Organizasyon Ücreti Binde 5 (%0,5) Karşılığı, Gayrimenkul (<= %25) ve Bağış (<= Binde 4)'
        ],
        formulaSummary: '(Standart Oran < %3) VEYA (Finansman > %200) VEYA (Dış Borçlanma > %30) VEYA (Şube Başına Öz Kaynak < 10M TL) VEYA (Gayrimenkul > %25) ise AYKIRI.',
        findingTemplate: {
            title: 'Koruyucu Finansal Rasyolarda (%3 Standart Oran, %30 Dış Borçlanma, Şube Başına 10 Milyon TL Öz Kaynak, Binde 5 İhtiyat) Uyumsuzluk',
            criteria: 'Yönetmelik m.6 ve m.19–25 (30.05.2025 değişikliği) uyarınca; öz kaynak standart oranı asgari %3 olmalı, dış borçlanma öz kaynağın %30’unu ve toplam finansman (Fon Havuzu + Öz Kaynak) toplamının %200’ünü aşmamalı, yeniden değerleme farkları hariç şube başına en az 10.000.000 TL öz kaynak bulundurulmalı, organizasyon ücretlerinin binde 5’i öz kaynak hesaplarında izlenmeli, ana faaliyet dışı gayrimenkuller öz kaynağın %25’ini ve yıllık bağışlar binde 4’ünü geçmemelidir.',
            conditionTemplate: 'Finansal rasyo ve fon havuzu kontrollerinde; gayrimenkul yeniden değerleme farkları arındırıldığında şube başına 10.000.000 TL öz kaynak ve %30 dış borçlanma sınırlarında daralma olduğu ve binde 5 organizasyon ücreti karşılığı mutabakatlarında gecikmeler yaşandığı tespit edilmiştir.',
            rootCause: 'Şube genişleme ve büyüme projeksiyonlarında yeniden değerleme farkları hariç net öz kaynak stres testinin otomatik çalıştırılmaması.',
            effect: 'Standart oran (%3) altına düşülmesi halinde yeni sözleşme yapma yasağı ve şube açılış izinlerinin durdurulması riski.',
            recommendation: 'Hazine ve İç Kontrol ekranlarında m.6 ve m.19–25 kapsamındaki tüm koruyucu rasyolar (%3, %200, %30, Şube x 10M TL, %25 Gayrimenkul, Binde 5 İhtiyat, Binde 4 Bağış) günlük otomatik izlemeye alınmalıdır.'
        }
    }
];

export interface ContractPeriodParameters {
    periodCode: 'DONEM_1_2021_2023' | 'DONEM_2_2023_2025' | 'DONEM_3_2025_GUNCEL';
    periodLabel: string;
    minSavingsRatePct: number;
    minDeliveryDays: number;
    minPaidInstallments: number;
    maxHousingAmount: number;
    maxVehicleAmount: number;
    maxRiskGroupAmount: number | null;
    enforceContractCountLimit: boolean;
    highValueHousingThreshold: number | null;
    highValueVehicleThreshold: number | null;
    forbidCorporateHousingAndLottery: boolean;
    maxPayoutBusinessDays: number;
}

/**
 * Sözleşmenin açılış (imza) tarihine göre tabi olduğu dönemsel kural eşiklerini otomatik çözümler.
 * - 1. Dönem: 07.04.2021 – 28.12.2023 (%40 birikim, 150 gün, adet/tüzel kısıtı yok)
 * - 2. Dönem: 29.12.2023 – 29.05.2025 (%40 birikim, 150 gün, 1 Konut + 1 Taşıt sınırı, 12,5M/2,5M tavan, yüksek tutarlı %5 kota)
 * - 3. Dönem: 30.05.2025 ve sonrası (%45 birikim, 180 gün, 1 Konut + 1 Taşıt, 62,5M/6,25M tavan, tüzel konut/çekiliş yasağı, 10 iş günü ödeme)
 */
export function resolveContractPeriodParameters(
    contractDateInput: Date | string,
    periodMode: 'AUTO' | 'PRE_2023' | 'PRE_2025' | 'POST_2025' = 'AUTO'
): ContractPeriodParameters {
    let dt: Date;
    if (typeof contractDateInput === 'string') {
        const trMatch = contractDateInput.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
        if (trMatch) {
            dt = new Date(`${trMatch[3]}-${trMatch[2].padStart(2, '0')}-${trMatch[1].padStart(2, '0')}T00:00:00.000Z`);
        } else {
            dt = new Date(contractDateInput);
        }
    } else {
        dt = contractDateInput;
    }

    // Sözleşme tarihi geçersizse en sıkı (güncel) dönem uygulanır.
    const gecerliTarih = !isNaN(dt.getTime());
    const isPeriod3 =
        periodMode === 'POST_2025' ||
        (periodMode === 'AUTO' && (!gecerliTarih || dt >= new Date('2025-05-30T00:00:00.000Z')));

    const isPeriod2 =
        periodMode === 'PRE_2025' ||
        (periodMode === 'AUTO' && !isPeriod3 && dt >= new Date('2023-12-29T00:00:00.000Z'));

    if (isPeriod3) {
        return {
            periodCode: 'DONEM_3_2025_GUNCEL',
            periodLabel: '3. Dönem (30.05.2025+ Güncel): %45 Birikim / 180 Gün / 62,5M-6,25M Tavan / Tüzel Yasağı',
            minSavingsRatePct: 45,
            minDeliveryDays: 180,
            minPaidInstallments: 5,
            maxHousingAmount: 62500000,
            maxVehicleAmount: 6250000,
            maxRiskGroupAmount: 62500000,
            enforceContractCountLimit: true,
            highValueHousingThreshold: 12500000,
            highValueVehicleThreshold: 5000000,
            forbidCorporateHousingAndLottery: true,
            maxPayoutBusinessDays: 10
        };
    }

    if (isPeriod2) {
        return {
            periodCode: 'DONEM_2_2023_2025',
            periodLabel: '2. Dönem (29.12.2023 – 29.05.2025): %40 Birikim / 150 Gün / 1 Konut+1 Taşıt / 12,5M-2,5M Tavan',
            minSavingsRatePct: 40,
            minDeliveryDays: 150,
            minPaidInstallments: 5,
            maxHousingAmount: 12549000,
            maxVehicleAmount: 2509800,
            maxRiskGroupAmount: 12549000,
            enforceContractCountLimit: true,
            highValueHousingThreshold: 6274500,
            highValueVehicleThreshold: 2509800,
            forbidCorporateHousingAndLottery: false,
            maxPayoutBusinessDays: 15
        };
    }

    return {
        periodCode: 'DONEM_1_2021_2023',
        periodLabel: '1. Dönem (07.04.2021 – 28.12.2023): %40 Birikim / 150 Gün / Kuruluş Tavanı',
        minSavingsRatePct: 40,
        minDeliveryDays: 150,
        minPaidInstallments: 5,
        maxHousingAmount: 4000000,
        maxVehicleAmount: 1200000,
        maxRiskGroupAmount: null,
        enforceContractCountLimit: false,
        highValueHousingThreshold: null,
        highValueVehicleThreshold: null,
        forbidCorporateHousingAndLottery: false,
        maxPayoutBusinessDays: 15
    };
}

/** Tasarruf finansman mevzuatı kuralları. Sayısal denetimi `sampling/rules/kural-motoru.ts` yapar; buradaki metinler ekranda, belgede ve bulgu şablonunda kullanılır. */
export interface SavingsFinanceRule {
    id: string;
    code: string;
    /** Yazılmamışsa mevzuat kuralıdır; RISK, suistimal ve gelir kaybı kuralıdır */
    tur?: 'RISK';
    title: string;
    konu: string;
    sourceTables: Array<'SOZLESME' | 'TESLIMAT' | 'ODEME'>;
    riskLevel: 'Kritik' | 'Yüksek' | 'Orta' | 'Düşük';
    /** Mevzuattaki şart; bulgunun kriterine yazılır */
    kural: string;
    /** Daha önce açılan sözleşmelere uygulanan şart */
    onceki: string | null;
    /** Kaydın hangi durumda aykırı sayıldığı */
    aykirilik: string;
    /** Bulgu taslağı. Tespit ve kök neden bilerek yoktur: müfettiş incelemeden yazılamaz. */
    bulgu: { baslik: string; etki: string; oneri: string };
}

export const SAVINGS_FINANCE_RULES: SavingsFinanceRule[] = [
    {
        id: 'KURAL_01_KISI_BASI_AKTIF_SOZLESME_ADET_SINIRI', code: 'TFS-KRL-01', title: 'Müşteri başına en çok 1 konut ya da iş yeri ve 1 taşıt sözleşmesi', konu: 'Müşteri ve Sözleşme Sınırları', sourceTables: ['SOZLESME'], riskLevel: 'Kritik',
        kural: 'Bir kişi ya da risk grubu aynı anda en çok iki aktif sözleşme yapabilir: biri konut ya da çatılı iş yeri, biri taşıt.',
        onceki: null,
        aykirilik: 'Aynı kişi ya da risk grubunda birden çok konut ya da iş yeri, birden çok taşıt sözleşmesi aktifse.',
        bulgu: {
            baslik: 'Aynı müşteri ya da risk grubunda sınırdan fazla aktif sözleşme',
            etki: 'Sözleşme sayısı sınırı aşılır; tutar sınırı da sözleşmeler bölünerek aşılabilir.',
            oneri: 'Sözleşme açılırken müşterinin ve risk grubunun aktif sözleşmelerini konusuna göre sayan bir kontrol kurulsun; sınırı aşan sözleşme açılamasın.',
        },
    },
    {
        id: 'KURAL_02_AZAMI_SOZLESME_TUTAR_TAVANI', code: 'TFS-KRL-02', title: 'Sözleşme tutarının üst sınırı', konu: 'Müşteri ve Sözleşme Sınırları', sourceTables: ['SOZLESME'], riskLevel: 'Kritik',
        kural: 'Yönetmelik m.21 ve Kurul kararlarına göre taşıt sözleşmesi en çok 6.250.000 TL, konut ya da çatılı iş yeri sözleşmesi en çok 62.500.000 TL olabilir. Bir kişinin ya da risk grubunun aktif sözleşmelerinin toplamı da 62.500.000 TL’yi geçemez.',
        onceki: '29.12.2023 – 29.05.2025 arasında açılan sözleşmelerde sınır taşıtta 2.509.800 TL, konut ve çatılı iş yerinde 12.549.000 TL olarak uygulanır.',
        aykirilik: 'Sözleşme tutarı, sözleşmenin açıldığı dönemin sınırını geçiyorsa.',
        bulgu: {
            baslik: 'Sözleşme tutarının üst sınırı aşması',
            etki: 'Büyük tutarlı sözleşme, fon havuzunda tek müşteriye ayrılan payı artırır.',
            oneri: 'Yeni sözleşme ve tutar artırımı ekranlarında üst sınır kontrol edilsin; sınırlar güncellendiğinde ekrandan değiştirilebilsin.',
        },
    },
    {
        id: 'KURAL_03_YUKSEK_TUTARLI_SOZLESME_ESIGI_VE_KOTA', code: 'TFS-KRL-03', title: 'Yüksek tutarlı sözleşmelerin portföydeki payı', konu: 'Müşteri ve Sözleşme Sınırları', sourceTables: ['SOZLESME'], riskLevel: 'Kritik',
        kural: 'Yönetmelik m.21 ve Kurul kararlarına göre 5.000.000 TL’yi geçen taşıt, 12.500.000 TL’yi geçen konut ve çatılı iş yeri sözleşmeleri yüksek tutarlı sayılır. Bunların toplam sözleşme tutarındaki payı %5’i geçemez. 01.01.2025’ten sonra kurulan şirketlerde sınır 30.06.2027’ye kadar %15, 31.12.2027’ye kadar %10’dur.',
        onceki: 'Önceki dönemde eşik taşıtta 2.509.800 TL, konut ve çatılı iş yerinde 6.274.500 TL idi.',
        aykirilik: 'Yüksek tutarlı sözleşmelerin portföydeki payı %5’i geçiyorsa. Yeni kurulan şirkete tanınan oranları ayrıca değerlendirin.',
        bulgu: {
            baslik: 'Yüksek tutarlı sözleşmelerin portföydeki payının sınırı aşması',
            etki: 'Tahsisatlar az sayıda büyük sözleşmede toplanır, likidite ihtiyacı artar.',
            oneri: 'Yüksek tutarlı sözleşmelerin payı günlük izlensin; pay sınıra ulaştığında yeni yüksek tutarlı sözleşme onaya gitsin.',
        },
    },
    {
        id: 'KURAL_04_TUZEL_KISI_SINIRLAMALARI', code: 'TFS-KRL-04', title: 'Tüzel kişi müşterilere ilişkin sınırlar', konu: 'Müşteri ve Sözleşme Sınırları', sourceTables: ['SOZLESME'], riskLevel: 'Kritik',
        kural: '30.05.2025 tarihli ve 32915 sayılı Resmî Gazete’de yayımlanan değişikliğe (Yönetmelik m.21) göre tüzel kişilerle konut sözleşmesi ve çekilişli sözleşme yapılamaz. Tüzel kişi sözleşmelerinin toplam portföydeki payı %5’i geçemez.',
        onceki: '30.05.2025’ten önce tüzel kişilerle konut sözleşmesi ve çekilişli sözleşme yapılabiliyordu.',
        aykirilik: '30.05.2025 ve sonrasında açılan tüzel kişi sözleşmesinin konusu konutsa, planı çekilişliyse ya da tüzel kişilerin portföydeki payı %5’i geçiyorsa.',
        bulgu: {
            baslik: 'Tüzel kişilerle izin verilmeyen sözleşme yapılması ya da portföy payının aşılması',
            etki: 'Yasaklanan sözleşme türü nedeniyle idari yaptırım ve sözleşmenin geçerliliğine ilişkin uyuşmazlık doğabilir.',
            oneri: 'Müşteri tüzel kişiyse konut ve çekilişli plan seçenekleri kapatılsın; tüzel kişilerin portföydeki payı izlensin.',
        },
    },
    {
        id: 'KURAL_05_RISK_GRUBU_SINIRLANDIRMA', code: 'TFS-KRL-05', title: 'Risk grubunun toplam sözleşme tutarı', konu: 'Müşteri ve Sözleşme Sınırları', sourceTables: ['SOZLESME'], riskLevel: 'Kritik',
        kural: 'Yönetmeliğe göre bir gerçek kişi, eşi, çocukları ve bunların kontrol ettiği şirketler tek risk grubu sayılır. Sözleşme sayısı sınırı, 62.500.000 TL tutar sınırı ve öz kaynağa göre %150 sınırı grubun tamamına birlikte uygulanır.',
        onceki: '29.12.2023’ten önce sınırlar ağırlıkla tek müşteri üzerinden izleniyordu.',
        aykirilik: 'Aynı risk grubunun aktif sözleşmelerinin toplamı, dönemin sınırını geçiyorsa. Risk grubu kodu olmayan müşteride karar verilemez.',
        bulgu: {
            baslik: 'Risk grubunun toplam sözleşme tutarının sınırı aşması',
            etki: 'Aynı aileye ya da ortaklığa, tek müşteriye verilebilecekten fazla kaynak ayrılır.',
            oneri: 'Müşteri kaydında eş, çocuk ve ortaklık bağları risk grubu koduyla tutulsun; sınırlar grubun toplamı üzerinden kontrol edilsin.',
        },
    },
    {
        id: 'KURAL_06_BIRIKIM_SURE_ORANI', code: 'TFS-KRL-06', title: 'Tahsisat için gereken birikim ve süre', konu: 'Tahsisat ve Vade', sourceTables: ['SOZLESME', 'TESLIMAT'], riskLevel: 'Kritik',
        kural: 'Yönetmelik m.21’e göre müşteri bazlı sözleşmelerde ve çekilişte adı okunmayan müşterilerde tahsisat için sözleşme tutarının en az %45’i birikmiş ve sözleşme süresinin en az %40’ı geçmiş olmalı. Çekilişte adı okunan müşteride bu oranlar aranmaz; en erken teslim süresi uygulanır.',
        onceki: '30.05.2025’ten önce açılan sözleşmelerde birikim oranı %40 olarak uygulanır.',
        aykirilik: 'Çekilişte adı okunmadığı ya da planı müşteri bazlı olduğu halde, birikim ya da süre oranı tamamlanmadan teslimat yapılmışsa.',
        bulgu: {
            baslik: 'Birikim ve süre şartı tamamlanmadan tahsisat yapılması',
            etki: 'Fon havuzundan erken para çıkar, sırası gelen müşterilerin tahsisatı gecikebilir.',
            oneri: 'Tahsisat onayında birikim ve süre oranı, sözleşme tarihine ve çekiliş sonucuna göre kontrol edilsin; şartı sağlamayan dosya onaylanamasın.',
        },
    },
    {
        id: 'KURAL_07_EN_ERKEN_TESLIM_GUN', code: 'TFS-KRL-07', title: 'En erken teslim süresi ve en az 5 taksit', konu: 'Tahsisat ve Vade', sourceTables: ['SOZLESME', 'TESLIMAT'], riskLevel: 'Kritik',
        kural: 'Yönetmelik m.21’e göre peşinat ödense ya da çekilişte ad çıksa da sözleşme tarihinden itibaren en az 180 gün geçmeden ve en az 5 tasarruf taksiti ödenmeden tahsisat yapılamaz.',
        onceki: '30.05.2025’ten önce açılan sözleşmelerde süre 150 gün olarak uygulanır.',
        aykirilik: 'Teslimat, dönemin en erken teslim gününden önce ya da 5’ten az taksit ödenmişken yapılmışsa.',
        bulgu: {
            baslik: 'Bekleme süresi ya da 5 taksit şartı dolmadan teslimat yapılması',
            etki: 'Fon havuzundan erken para çıkar, bekleme süresine uyan müşterilere eşit davranılmamış olur.',
            oneri: 'Teslimat ödemesinden önce geçen gün ve ödenen taksit sayısı kontrol edilsin; tarih elle öne çekilemesin.',
        },
    },
    {
        id: 'KURAL_08_AZAMI_VADE_SINIRI', code: 'TFS-KRL-08', title: 'Finansman vadesinin üst sınırı', konu: 'Tahsisat ve Vade', sourceTables: ['SOZLESME'], riskLevel: 'Yüksek',
        kural: 'Yönetmelik m.22’ye göre finansman döneminin vadesi konut ve çatılı iş yerinde 120 ayı, taşıtta 60 ayı geçemez. Bunların dışında bir konu finanse edilemez.',
        onceki: null,
        aykirilik: 'Vade konut ya da çatılı iş yerinde 120 ayı, taşıtta 60 ayı geçiyorsa ya da konu bunlardan biri değilse.',
        bulgu: {
            baslik: 'Finansman vadesinin üst sınırı aşması',
            etki: 'Alacağın geri dönüşü uzar, tahsilat riski artar.',
            oneri: 'Yeni sözleşmede ve taksit ertelemede toplam vade üst sınırla karşılaştırılsın.',
        },
    },
    {
        id: 'KURAL_09_ORGANIZASYON_UCRETI_TAKSIT', code: 'TFS-KRL-09', title: 'Organizasyon ücretinin tahsili', konu: 'Organizasyon Ücreti ve Taksit', sourceTables: ['SOZLESME', 'ODEME'], riskLevel: 'Yüksek',
        kural: '30.05.2025’ten beri organizasyon ücretinin en az %50’si ilk taksitle birlikte alınır; kalanı ikinci taksitle başlayarak en çok 4 eşit taksitte tahsil edilir. Kredi kartına ek taksit yapılamaz, başka ad altında ücret alınamaz.',
        onceki: 'Önceki dönemde ücret daha çok taksite bölünebiliyordu.',
        aykirilik: 'İlk tahsilat ücretin %50’sinden azsa ya da kalan tutar 4’ten fazla taksitte alınmışsa. Ek ücret ve kart taksitini belgelerden kontrol edin.',
        bulgu: {
            baslik: 'Organizasyon ücretinin peşin ve taksit sınırına uyulmadan tahsil edilmesi',
            etki: 'Sözleşme erken biterse ücretin kalan kısmı tahsil edilemeyebilir.',
            oneri: 'Ödeme planı, ilk tahsilat en az %50 ve kalan en çok 4 taksit olacak şekilde sınırlansın; kampanya tanımı bu sınırı değiştiremesin.',
        },
    },
    {
        id: 'KURAL_10_TAKSIT_DENGESI_1_3', code: 'TFS-KRL-10', title: 'Taksitler arasındaki denge', konu: 'Organizasyon Ücreti ve Taksit', sourceTables: ['SOZLESME', 'ODEME'], riskLevel: 'Yüksek',
        kural: '30.05.2025’ten beri peşinat dışında en düşük taksit, en yüksek taksitin üçte birinden az olamaz. Çekilişli sözleşmede tahsisata kadar ödenen taksit, toplam tutarın vadeye bölünmesiyle bulunan tutardan az olamaz.',
        onceki: 'Önceki dönemde bu oranlar aranmıyordu.',
        aykirilik: 'En düşük taksit en yüksek taksitin üçte birinden azsa ya da çekilişli sözleşmede tahsisat öncesi taksit ortalamanın altındaysa.',
        bulgu: {
            baslik: 'Ödeme planında taksit dengesine uyulmaması',
            etki: 'Teslimattan sonra taksit yükselir, müşterinin ödeme güçlüğü ve gecikme riski artar.',
            oneri: 'Teklif ve sözleşme ekranlarında taksit oranı kontrol edilsin; dengeyi bozan plan kaydedilemesin.',
        },
    },
    {
        id: 'KURAL_11_CEKILISLI_GRUP_DOLULUK', code: 'TFS-KRL-11', title: 'Çekilişli gruplarda doluluk ve aylık tahsisat', konu: 'Çekilişli Gruplar', sourceTables: ['SOZLESME', 'TESLIMAT'], riskLevel: 'Kritik',
        kural: 'Yönetmelik m.16’ya göre çekilişli grupta, tasarruf ay sayısının en az %40’ı kadar müşteri olmadan tasarruf dönemi başlatılamaz. Cayma ve fesihle bu oranın altına inilirse eksik kısmı şirket öz kaynağıyla tamamlar. 30.05.2025’ten beri bir grupta aynı ay içinde birden çok müşteriye tahsisat yapılamaz (m.21).',
        onceki: '30.05.2025’ten önce aylık tahsisat sayısı sınırlı değildi.',
        aykirilik: 'Grubun doluluğu %40’ın altındaysa ya da aynı ay içinde birden çok tahsisat yapılmışsa. Eksik kısmın öz kaynakla tamamlanıp tamamlanmadığını kayıtlardan kontrol edin.',
        bulgu: {
            baslik: 'Çekilişli grupta doluluk ya da aylık tahsisat sınırına uyulmaması',
            etki: 'Grubun birikimi aylık tahsisatı karşılamayabilir.',
            oneri: 'Grup açılırken ve her çekilişten önce doluluk ve aylık tahsisat sayısı kontrol edilsin; eksik kısım tamamlanmadan çekiliş yapılamasın.',
        },
    },
    {
        id: 'KURAL_12_TASARRUF_DONEMI_TEMINAT_YASAGI', code: 'TFS-KRL-12', title: 'Tasarruf döneminde teminat alınmaması', konu: 'Teminat ve Ödeme', sourceTables: ['SOZLESME', 'TESLIMAT'], riskLevel: 'Kritik',
        kural: 'Tasarruf döneminde müşteriden ipotek, rehin ya da senet gibi bir teminat alınamaz. Teslimatta ise satıcıya ödeme yapılmadan önce şirket lehine ipotek ya da rehin kurulur.',
        onceki: null,
        aykirilik: 'Teminat tahsisat hak edilmeden önce alınmışsa ya da teslimat ödemesinden sonra kurulmuşsa.',
        bulgu: {
            baslik: 'Tasarruf döneminde teminat alınması ya da teslimat ödemesinin teminattan önce yapılması',
            etki: 'Müşteriden yasak olan teminat alınır ya da şirketin alacağı teminatsız kalır.',
            oneri: 'Tasarruf döneminde teminat girişi kapatılsın; ipotek ya da rehin kaydı görülmeden teslimat ödemesi yapılamasın.',
        },
    },
    {
        id: 'KURAL_13_CAYMA_14_GUN_VE_FESIH_6_AY_IADE', code: 'TFS-KRL-13', title: 'Cayma ve fesihte iade', konu: 'Cayma ve Fesih', sourceTables: ['SOZLESME', 'ODEME'], riskLevel: 'Yüksek',
        kural: '6361 sayılı Kanun m.39/A ve Yönetmelik m.17’ye göre sözleşmeden ilk 14 gün içinde cayan müşteriye, organizasyon ücreti dahil ödediği tutarın tamamı 14 gün içinde kesintisiz iade edilir. Fesihte birikim, en geç 6 ay (180 gün) içinde müşterinin kendi hesabına tek seferde ödenir.',
        onceki: null,
        aykirilik: 'Caymada iade 14 günü geçmiş ya da kesinti yapılmışsa; fesihte iade 180 günü geçmiş ya da parça parça ödenmişse.',
        bulgu: {
            baslik: 'Cayma ya da fesih iadesinin süresinde ve tam ödenmemesi',
            etki: 'Müşteri şikâyeti, faiz ve idari yaptırım doğabilir.',
            oneri: 'Cayma ve fesih talepleri alındığı gün kaydedilsin; iade süresi izlensin ve süre dolmadan sorumluya uyarı gitsin.',
        },
    },
    {
        id: 'KURAL_14_TAHSISAT_10_IS_GUNU_VE_KONU_DEGISIKLIGI', code: 'TFS-KRL-14', title: 'Tahsisat ödeme süresi ve konu değişikliği', konu: 'Tahsisat ve Vade', sourceTables: ['TESLIMAT', 'SOZLESME'], riskLevel: 'Kritik',
        kural: 'Yönetmeliğe göre tahsisat, hak ediş tarihinden itibaren en geç 10 iş günü içinde ödenir. Müşteri tasarruf dönemi bitene kadar sözleşmenin konusunu bir kez değiştirebilir; talep en geç 15 iş günü içinde yerine getirilir.',
        onceki: '30.05.2025’ten önce açılan sözleşmelerde tahsisat ödeme süresi 15 iş günü olarak uygulanır.',
        aykirilik: 'Tahsisat süresinden sonra ödenmişse ya da sözleşmenin konusu birden çok kez değiştirilmişse. Konu değişikliği talebinin kaç günde sonuçlandığını dosyadan kontrol edin.',
        bulgu: {
            baslik: 'Tahsisatın süresinde ödenmemesi ya da konu değişikliği kuralına uyulmaması',
            etki: 'Müşteri mağdur olur, şirket gecikmeden sorumlu tutulabilir.',
            oneri: 'Hak edişten ödemeye kadar geçen iş günü izlensin; süre dolmadan sorumluya uyarı gitsin.',
        },
    },
    {
        id: 'KURAL_15_SOZLESMESIZ_TAHSILAT_PROMOSYON_ACENTE_YASAGI', code: 'TFS-KRL-15', title: 'Sözleşmeden önce tahsilat ve satıcıya ödeme', konu: 'Teminat ve Ödeme', sourceTables: ['ODEME', 'TESLIMAT'], riskLevel: 'Kritik',
        kural: '30.05.2025 tarihli değişikliğe göre sözleşme imzalanmadan hiçbir ad altında para alınamaz. Müşteri kazanmak için hediye ya da promosyon verilemez, acente kullanılamaz. Tahsisat yalnızca malı satan üçüncü kişinin hesabına ödenir.',
        onceki: null,
        aykirilik: 'Sözleşme tarihinden önce tahsilat yapılmış ya da tahsisat müşterinin kendisine ödenmişse. Hediye, promosyon ve acente kullanımını belgelerden kontrol edin.',
        bulgu: {
            baslik: 'Sözleşmeden önce tahsilat yapılması ya da tahsisatın satıcı dışında birine ödenmesi',
            etki: 'Kaynak gerçek bir alım yapılmadan nakde çevrilebilir; idari yaptırım doğabilir.',
            oneri: 'İmzalı sözleşme olmadan tahsilat alınamasın; tahsisat yalnızca tapu ya da noter kaydındaki satıcının doğrulanmış hesabına ödensin.',
        },
    },
    {
        id: 'KURAL_16_LIKIDITE_YETERLILIK_ORANI_TEBLIGI', code: 'TFS-KRL-16', title: 'Likidite yeterlilik oranı', konu: 'Likidite ve Finansal Oranlar', sourceTables: ['ODEME', 'TESLIMAT'], riskLevel: 'Kritik',
        kural: '01.01.2026’da yürürlüğe giren Tebliğ’e göre 30 günlük nakit girişinin nakit çıkışına oranının haftalık ortalaması %100’ün altına inemez. Oranın %120’nin altına inmesi ya da 6 hafta üst üste %200’ün altında kalması gecikmeden raporlanır. %100’ün altındaki durum en geç 2 haftada giderilir ve yılda 6 kez aşılamaz. 90 günden fazla geciken tasarruf ödemeleri nakit girişine katılmaz.',
        onceki: null,
        aykirilik: 'Haftalık oran %100’ün altındaysa, %120’nin altına inmesi raporlanmamışsa ya da 90 günden fazla geciken alacak nakit girişine katılmışsa.',
        bulgu: {
            baslik: 'Likidite yeterlilik oranının hesabında ya da raporlanmasında aykırılık',
            etki: 'Oran olduğundan yüksek görünür, tahsisat ve iadelerde nakit sıkışıklığı geç fark edilir.',
            oneri: 'Geciken alacaklar hesaptan otomatik çıkarılsın; %120 ve %200 eşikleri için sorumlulara uyarı gitsin.',
        },
    },
    {
        id: 'KURAL_17_KORUYUCU_FINANSAL_RASYOLAR_VE_SUBE_OZKAYNAK', code: 'TFS-KRL-17', title: 'Öz kaynak, borçlanma ve şube oranları', konu: 'Likidite ve Finansal Oranlar', sourceTables: ['SOZLESME', 'ODEME'], riskLevel: 'Kritik',
        kural: 'Yönetmelik m.6 ve m.19-25’e göre: öz kaynağın toplam aktife ve toplam sözleşme tutarına oranı en az %3’tür, altındaysa yeni sözleşme yapılamaz. Toplam finansman, fon havuzu ile öz kaynak toplamının %200’ünü; banka ve dış borçlanma öz kaynağın %30’unu; ana faaliyet dışı gayrimenkuller öz kaynağın %25’ini; yıllık bağış öz kaynağın binde 4’ünü geçemez. Şube başına, yeniden değerleme farkı hariç en az 10.000.000 TL öz kaynak bulunur. Organizasyon ücretinin binde 5’i öz kaynakta izlenir. En az 3 genel müdür yardımcısı görev yapar.',
        onceki: '30.05.2025’ten önce şube başına öz kaynak 1.000.000 TL idi.',
        aykirilik: 'Oranlardan biri sınırın dışındaysa.',
        bulgu: {
            baslik: 'Öz kaynak, borçlanma ya da şube oranlarında sınırın aşılması',
            etki: 'Yeni sözleşme yapma yasağı ve şube açma izninin durması gündeme gelebilir.',
            oneri: 'Oranlar düzenli hesaplansın; sınıra yaklaşıldığında yönetime uyarı gitsin.',
        },
    },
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
 * Sözleşmenin açılış (imza) tarihine göre tabi olduğu kural döneminin sınırlarını verir.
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
            periodLabel: '30.05.2025 ve sonrası',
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
            periodLabel: '29.12.2023 – 29.05.2025',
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
        periodLabel: '07.04.2021 – 28.12.2023',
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

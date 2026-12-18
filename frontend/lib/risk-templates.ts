'use client';

/**
 * TFŞ (Tasarruf Finansman Şirketi) Mevzuatına Uygun İndirilebilir Excel Veri Şablonları
 */
import { autoSizeWorksheetColumns } from './export-utils';

export async function downloadWeeklyLyoTemplate() {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();

    const today = new Date();
    const todayIso = today.toISOString().split('T')[0];
    const sampleRows = [4, 3, 2, 1, 0].map((offset, idx) => {
        const d = new Date(today);
        d.setDate(today.getDate() - offset);
        const iso = d.toISOString().split('T')[0];
        return {
            'Tarih': iso,
            'Nakit (TL)': 42000000 + idx * 1000000,
            'Likit Varlık (TL)': 38000000 + idx * 500000,
            '30 Günlük Teslimat Yükümlülüğü (TL)': 24000000 + idx * 500000,
            'Kısa Vadeli Yükümlülük (TL)': 9000000,
        };
    });

    const wsData = XLSX.utils.json_to_sheet(sampleRows);
    autoSizeWorksheetColumns(wsData, sampleRows);
    XLSX.utils.book_append_sheet(wb, wsData, 'Likidite Pozisyonu');

    const guideRows = [
        {
            'Sütun Adı': 'Tarih',
            'Açıklama (TFŞ Mevzuatı)': 'Pozisyon tarihi (YYYY-AA-GG formatında her iş/takvim günü için ayrı satır)',
            'LYO Formülündeki Yeri': 'Dönem Anahtarı (Son 7 günün basit aritmetik ortalaması alınır)',
        },
        {
            'Sütun Adı': 'Nakit (TL)',
            'Açıklama (TFŞ Mevzuatı)': 'Kasa mevcudu ve katılım bankalarındaki serbest nakit değerler (TL)',
            'LYO Formülündeki Yeri': 'Nakit Girişleri (Pay)',
        },
        {
            'Sütun Adı': 'Likit Varlık (TL)',
            'Açıklama (TFŞ Mevzuatı)': 'Likit varlıklar ile 30 gün içinde beklenen taksit ve organizasyon ücreti tahsilatları (TL)',
            'LYO Formülündeki Yeri': 'Nakit Girişleri (Pay)',
        },
        {
            'Sütun Adı': '30 Günlük Teslimat Yükümlülüğü (TL)',
            'Açıklama (TFŞ Mevzuatı)': 'Önümüzdeki 30 gün içinde yapılacak planlanan tahsisat / teslimat ödemeleri toplamı (TL)',
            'LYO Formülündeki Yeri': 'Nakit Çıkışları (Payda)',
        },
        {
            'Sütun Adı': 'Kısa Vadeli Yükümlülük (TL)',
            'Açıklama (TFŞ Mevzuatı)': '30 günlük ayrılma / sözleşme iptal iadeleri, dış yükümlülük ve diğer kısa vadeli çıkışlar (TL)',
            'LYO Formülündeki Yeri': 'Nakit Çıkışları (Payda)',
        },
        {
            'Sütun Adı': 'BDDK Eşikleri (RG 33091)',
            'Açıklama (TFŞ Mevzuatı)': 'Asgari Limit: %100 | İvedi Bildirim Eşiği: %120 altı | Erken Uyarı (6 Hafta): %200 altı',
            'LYO Formülündeki Yeri': 'LYO = (Nakit + Likit Varlık) / (30 Günlük Teslimat Yükümlülüğü + Kısa Vadeli Yükümlülük) x 100',
        },
    ];
    const wsGuide = XLSX.utils.json_to_sheet(guideRows);
    wsGuide['!cols'] = [{ wch: 36 }, { wch: 68 }, { wch: 68 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Kullanım Rehberi');

    XLSX.writeFile(wb, `TFŞ Haftalık LYO Şablonu - ${todayIso}.xlsx`);
}

export async function downloadContractPortfolioTemplate() {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const todayIso = new Date().toISOString().split('T')[0];

    const sampleRows = [
        {
            'Sözleşme No': 'SZ-2026-0001',
            'Ad Soyad / Ünvan': 'Ahmet Demir',
            'TC Kimlik / VKN': '10000000001',
            'Segment': 'Bireysel',
            'Bölge': 'Marmara',
            'Şube': 'Kadıköy Şube',
            'Sözleşme Tutarı (TL)': 2500000,
            'Vade (Ay)': 120,
            'Gecikme Günü': 0,
            'Başlangıç Tarihi': '2026-01-15',
            'Teslimat Ayı': 55,
            'İptal / Cayma Durumu': 'Hayır',
        },
        {
            'Sözleşme No': 'SZ-2026-0002',
            'Ad Soyad / Ünvan': 'Ayşe Yılmaz',
            'TC Kimlik / VKN': '10000000002',
            'Segment': 'Bireysel',
            'Bölge': 'İç Anadolu',
            'Şube': 'Çankaya Şube',
            'Sözleşme Tutarı (TL)': 1800000,
            'Vade (Ay)': 90,
            'Gecikme Günü': 18,
            'Başlangıç Tarihi': '2026-02-10',
            'Teslimat Ayı': 45,
            'İptal / Cayma Durumu': 'Hayır',
        },
        {
            'Sözleşme No': 'SZ-2026-0003',
            'Ad Soyad / Ünvan': 'Marmara Yapı Ltd. Şti.',
            'TC Kimlik / VKN': '10000000003',
            'Segment': 'Tüzel',
            'Bölge': 'Marmara',
            'Şube': 'Ümraniye Şube',
            'Sözleşme Tutarı (TL)': 6000000,
            'Vade (Ay)': 60,
            'Gecikme Günü': 95,
            'Başlangıç Tarihi': '2025-11-01',
            'Teslimat Ayı': 30,
            'İptal / Cayma Durumu': 'Hayır',
        },
    ];

    const wsData = XLSX.utils.json_to_sheet(sampleRows);
    autoSizeWorksheetColumns(wsData, sampleRows);
    XLSX.utils.book_append_sheet(wb, wsData, 'Sözleşme Portföyü');

    const guideRows = [
        {
            'Sütun Adı': 'Sözleşme No',
            'Zorunluluk': 'Zorunlu',
            'Açıklama (TFŞ Mevzuatı)': 'Benzersiz tasarruf finansman sözleşme numarası',
        },
        {
            'Sütun Adı': 'Ad Soyad / Ünvan',
            'Zorunluluk': 'Zorunlu',
            'Açıklama (TFŞ Mevzuatı)': 'Tasarruf sahibi gerçek kişi ad soyad veya tüzel kişi ünvanı',
        },
        {
            'Sütun Adı': 'Sözleşme Tutarı (TL)',
            'Zorunluluk': 'Zorunlu',
            'Açıklama (TFŞ Mevzuatı)': 'Sözleşme kapsamındaki toplam finansman + tasarruf hedef tutarı (TL; organizasyon ücreti hariç ana sözleşme büyüklüğü)',
        },
        {
            'Sütun Adı': 'Vade (Ay)',
            'Zorunluluk': 'Zorunlu',
            'Açıklama (TFŞ Mevzuatı)': 'Toplam tasarruf ve finansman dönem vadesi (Ay)',
        },
        {
            'Sütun Adı': 'Gecikme Günü',
            'Zorunluluk': 'Zorunlu',
            'Açıklama (TFŞ Mevzuatı)': 'Taksit / finansman geri ödeme gecikme gün sayısı (90+ gün TFRS 9 NPL hesabında kullanılır)',
        },
        {
            'Sütun Adı': 'Teslimat Ayı',
            'Zorunluluk': 'Önerilen',
            'Açıklama (TFŞ Mevzuatı)': 'Tahsisat / teslimat vadesi (BDDK kuralı: en az 6 ay ve toplam vadenin asgari %45\'i)',
        },
        {
            'Sütun Adı': 'İptal / Cayma Durumu',
            'Zorunluluk': 'Önerilen',
            'Açıklama (TFŞ Mevzuatı)': '6361 SK m.39/A cayma veya fesih durumu (Evet / Hayır)',
        },
    ];
    const wsGuide = XLSX.utils.json_to_sheet(guideRows);
    wsGuide['!cols'] = [{ wch: 24 }, { wch: 14 }, { wch: 80 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Kullanım Rehberi');

    XLSX.writeFile(wb, `TFŞ Sözleşme Portföy Şablonu - ${todayIso}.xlsx`);
}

export async function downloadBalanceSheetTemplate() {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const todayIso = new Date().toISOString().split('T')[0];

    const sampleRows = [
        {
            'Dönem Tarihi': todayIso,
            'Ödenmiş Sermaye (TL)': 250000000,
            'Yedek Akçeler (TL)': 35000000,
            'Geçmiş Yıl Kâr / Zararı (TL)': 18000000,
            'Dönem Net Kâr / Zararı (TL)': 12000000,
            'Sermaye Benzeri Krediler (TL)': 0,
            'İndirim Kalemleri (TL)': 5000000,
            'Tasarruf Fon Havuzu (TL)': 1850000000,
            'Dış Mali Yükümlülük (TL)': 45000000,
        },
    ];

    const wsData = XLSX.utils.json_to_sheet(sampleRows);
    autoSizeWorksheetColumns(wsData, sampleRows);
    XLSX.utils.book_append_sheet(wb, wsData, 'TFŞ Bilanço ve Özkaynak');

    const guideRows = [
        {
            'Sütun Adı': 'Dönem Tarihi',
            'Açıklama (TFŞ Mevzuatı)': 'Bilanço veya ara dönem tarihi (YYYY-AA-GG)',
        },
        {
            'Sütun Adı': 'Ödenmiş Sermaye (TL)',
            'Açıklama (TFŞ Mevzuatı)': '6361 SK uyarınca asgari 100M TL üzerinde fiilen ödenmiş sermaye (TL)',
        },
        {
            'Sütun Adı': 'Yedek Akçeler (TL)',
            'Açıklama (TFŞ Mevzuatı)': 'Kanuni ve ihtiyat yedek akçeler toplamı (TL)',
        },
        {
            'Sütun Adı': 'Geçmiş Yıl Kâr / Zararı (TL)',
            'Açıklama (TFŞ Mevzuatı)': 'Geçmiş yıllar kâr/zarar bakiyesi (zarar varsa eksi işaretli giriniz)',
        },
        {
            'Sütun Adı': 'Dönem Net Kâr / Zararı (TL)',
            'Açıklama (TFŞ Mevzuatı)': 'Cari dönem net kârı/zararı (organizasyon ücreti gelirleri ve işletme giderleri sonrası)',
        },
        {
            'Sütun Adı': 'Sermaye Benzeri Krediler (TL) / İndirim Kalemleri (TL)',
            'Açıklama (TFŞ Mevzuatı)': 'BDDK sermaye tanımına giren katkı kalemleri ve özkaynaktan indirilen değerler',
        },
        {
            'Sütun Adı': 'Tasarruf Fon Havuzu (TL)',
            'Açıklama (TFŞ Mevzuatı)': 'TFŞ Yönetmeliği Md. 20 kapsamında ayrıştırılmış net tasarruf fon havuzu bakiyesi (%200 Finansman Limiti paydası)',
        },
        {
            'Sütun Adı': 'Dış Mali Yükümlülük (TL)',
            'Açıklama (TFŞ Mevzuatı)': 'TFŞ Yönetmeliği Md. 6 (30.05.2025) kapsamındaki dış banka/finansman yükümlülüğü (%30 sınırı)',
        },
    ];
    const wsGuide = XLSX.utils.json_to_sheet(guideRows);
    wsGuide['!cols'] = [{ wch: 46 }, { wch: 82 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Kullanım Rehberi');

    XLSX.writeFile(wb, `TFŞ Bilanço ve Özkaynak Şablonu - ${todayIso}.xlsx`);
}

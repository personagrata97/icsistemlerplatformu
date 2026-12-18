export const CONTROL_COSO_META_CODE = 'CONTROL_COSO_KCI_METADATA';

export const COSO_COMPONENTS = [
    'Kontrol Ortamı',
    'Risk Değerlendirmesi',
    'Kontrol Faaliyetleri',
    'Bilgi ve İletişim',
    'İzleme Faaliyetleri',
] as const;

export type CosoComponent = (typeof COSO_COMPONENTS)[number];

export interface CosoPrincipleDef {
    id: number;
    component: CosoComponent;
    title: string;
}

export const COSO_PRINCIPLES: CosoPrincipleDef[] = [
    { id: 1, component: 'Kontrol Ortamı', title: 'İlke 1: Dürüstlük ve etik değerlere bağlılık' },
    { id: 2, component: 'Kontrol Ortamı', title: 'İlke 2: Yönetim kurulu gözetim sorumluluğu' },
    { id: 3, component: 'Kontrol Ortamı', title: 'İlke 3: Yapı, yetki ve sorumlulukların oluşturulması' },
    { id: 4, component: 'Kontrol Ortamı', title: 'İlke 4: Yetkinliğe bağlılık' },
    { id: 5, component: 'Kontrol Ortamı', title: 'İlke 5: Hesap verebilirliğin sağlanması' },
    { id: 6, component: 'Risk Değerlendirmesi', title: 'İlke 6: Uygun amaçların belirlenmesi' },
    { id: 7, component: 'Risk Değerlendirmesi', title: 'İlke 7: Risklerin tanımlanması ve analizi' },
    { id: 8, component: 'Risk Değerlendirmesi', title: 'İlke 8: Hile ve suistimal riskinin değerlendirilmesi' },
    { id: 9, component: 'Risk Değerlendirmesi', title: 'İlke 9: Önemli değişikliklerin belirlenmesi ve analizi' },
    { id: 10, component: 'Kontrol Faaliyetleri', title: 'İlke 10: Kontrol faaliyetlerinin seçimi ve geliştirilmesi' },
    { id: 11, component: 'Kontrol Faaliyetleri', title: 'İlke 11: Teknoloji genel kontrollerinin seçimi ve geliştirilmesi' },
    { id: 12, component: 'Kontrol Faaliyetleri', title: 'İlke 12: Politika ve prosedürlerle yaygınlaştırma' },
    { id: 13, component: 'Bilgi ve İletişim', title: 'İlke 13: İlgili ve kaliteli bilginin kullanılması' },
    { id: 14, component: 'Bilgi ve İletişim', title: 'İlke 14: Kurum içi iletişim' },
    { id: 15, component: 'Bilgi ve İletişim', title: 'İlke 15: Kurum dışı iletişim (BDDK/MASAK)' },
    { id: 16, component: 'İzleme Faaliyetleri', title: 'İlke 16: Sürekli ve münferit değerlendirmeler' },
    { id: 17, component: 'İzleme Faaliyetleri', title: 'İlke 17: Eksikliklerin değerlendirilmesi ve raporlanması' },
];

export interface ControlCosoKciMeta {
    cosoComponent: CosoComponent;
    cosoPrinciple: number;
    kciName: string;
    kciThreshold: number;
    kciActual: number;
    kciUnit: string;
    inherentLikelihood: number;
    inherentImpact: number;
    residualLikelihood: number;
    residualImpact: number;
    updatedAt?: string;
    updatedBy?: string;
}

export interface TfsControlSeedItem {
    code: string;
    title: string;
    description: string;
    processName: string;
    riskTitle: string;
    type: string;
    method: string;
    frequency: string;
    owner: string;
    department: string;
    meta: ControlCosoKciMeta;
}

export const TFS_6361_CONTROL_LIBRARY: TfsControlSeedItem[] = [
    {
        code: 'KNT-TFS-001',
        title: '14 Gün Cayma Hakkı ve Organizasyon Ücreti İade Kontrolü',
        description: '6361 SK m.39/A uyarınca sözleşme imzasından itibaren 14 gün içinde cayma halinde organizasyon ücreti dahil tüm ödemelerin eksiksiz iadesinin kontrolü',
        processName: 'Sözleşme Cayma & İade Süreci',
        riskTitle: 'Mevzuat İhlali ve Müşteri Mağduriyeti Riski',
        type: 'Önleyici',
        method: 'Yarı Otomatik',
        frequency: 'Günlük',
        owner: 'Operasyon Kontrol Birimi',
        department: 'Operasyon Müdürlüğü',
        meta: {
            cosoComponent: 'Kontrol Faaliyetleri',
            cosoPrinciple: 12,
            kciName: 'Süresinde İade Edilmeyen Cayma Oranı',
            kciThreshold: 0,
            kciActual: 0,
            kciUnit: '%',
            inherentLikelihood: 4,
            inherentImpact: 4,
            residualLikelihood: 2,
            residualImpact: 2,
        },
    },
    {
        code: 'KNT-TFS-002',
        title: 'Madde 20 Tasarruf Fon Havuzu & Şirket İşletme Hesabı Ayrımı',
        description: 'TFŞ Yönetmeliği m.20 uyarınca tasarruf sahiplerinin birikimlerinin şirket özvarlıklarından ve organizasyon ücreti gelirlerinden günlük banka mutabakatı ile ayrıştırılması',
        processName: 'Fon Havuzu & Hazine Muhasebesi',
        riskTitle: 'Fon Havuzu Karışma ve Likidite Riski',
        type: 'Tespit Edici',
        method: 'Otomatik',
        frequency: 'Günlük',
        owner: 'Hazine ve Muhasebe Birimi',
        department: 'Mali İşler Müdürlüğü',
        meta: {
            cosoComponent: 'Kontrol Faaliyetleri',
            cosoPrinciple: 10,
            kciName: 'Mutabakatsız Fon Havuzu Fark Tutarı',
            kciThreshold: 0,
            kciActual: 0,
            kciUnit: 'TL',
            inherentLikelihood: 4,
            inherentImpact: 5,
            residualLikelihood: 1,
            residualImpact: 3,
        },
    },
    {
        code: 'KNT-TFS-003',
        title: 'Tahsisat Öncesi Teminat, İpotek ve Rehin Tamlığı Kontrolü',
        description: 'Finansman teslimatı öncesinde tapu ipoteği, araç rehni veya kefalet evraklarının hukuken tescil edildiğinin çift onaylı doğrulaması',
        processName: 'Tahsisat & Teminat Yönetimi',
        riskTitle: 'Teminatsız Finansman ve Alacak Riski',
        type: 'Önleyici',
        method: 'Elle',
        frequency: 'Sürekli',
        owner: 'Tahsisat Kontrol Ekibi',
        department: 'Tahsisat ve Teminat Müdürlüğü',
        meta: {
            cosoComponent: 'Kontrol Faaliyetleri',
            cosoPrinciple: 10,
            kciName: 'Eksik Teminatlı Tahsisat Dosyası Sayısı',
            kciThreshold: 0,
            kciActual: 0,
            kciUnit: 'Adet',
            inherentLikelihood: 4,
            inherentImpact: 5,
            residualLikelihood: 1,
            residualImpact: 2,
        },
    },
    {
        code: 'KNT-TFS-004',
        title: 'Noter Huzurunda Çekiliş ve %40 Grup Doluluk Kontrolü',
        description: 'TFŞ Yönetmeliği m.21 kapsamında çekilişli tasarruf gruplarında asgari %40 doluluk şartı ve noter çekiliş tutanağı kontrolü',
        processName: 'Çekilişli Grup Organizasyonu',
        riskTitle: 'Grup Sürdürülebilirliği ve İtibar Riski',
        type: 'Önleyici',
        method: 'Otomatik',
        frequency: 'Aylık',
        owner: 'Grup Planlama Sorumlusu',
        department: 'Ürün ve Grup Yönetimi',
        meta: {
            cosoComponent: 'Risk Değerlendirmesi',
            cosoPrinciple: 6,
            kciName: '%40 Altı Dolulukta Çekilişli Grup Sayısı',
            kciThreshold: 0,
            kciActual: 0,
            kciUnit: 'Adet',
            inherentLikelihood: 3,
            inherentImpact: 4,
            residualLikelihood: 1,
            residualImpact: 2,
        },
    },
    {
        code: 'KNT-TFS-005',
        title: '%45 Erken Teslimat Oranı ve 6 Ay Bekleme Süresi Kontrolü',
        description: 'Temmuz 2026 BDDK düzenlemeleri gereği serbest çalışma gruplarında tahsisat vadesinin 6 aydan az ve toplam vadenin %45’inden önce olmaması kontrolü',
        processName: 'Sözleşme Açılış & Tahsisat Planlama',
        riskTitle: 'BDDK Ürün Kısıtı İhlal Riski',
        type: 'Önleyici',
        method: 'Otomatik',
        frequency: 'Sürekli',
        owner: 'Bilgi Sistemleri Kontrol',
        department: 'Operasyon Müdürlüğü',
        meta: {
            cosoComponent: 'Kontrol Faaliyetleri',
            cosoPrinciple: 11,
            kciName: '%45 Altı Planlı Teslimat Sözleşme Sayısı',
            kciThreshold: 0,
            kciActual: 0,
            kciUnit: 'Adet',
            inherentLikelihood: 3,
            inherentImpact: 4,
            residualLikelihood: 1,
            residualImpact: 2,
        },
    },
    {
        code: 'KNT-TFS-006',
        title: 'Taksit 1/3 Oranı ve Azami Vade (120/60 Ay) Kısıt Kontrolü',
        description: 'En düşük taksitin en yüksek taksitin 1/3’ünden az olmaması ve konut 120 ay / taşıt 60 ay azami vade sınırlarının sistemde zorunlu kılınması',
        processName: 'Ürün Tasarımı & Sözleşme Girişi',
        riskTitle: 'BDDK Vade ve Ödeme Planı İhlal Riski',
        type: 'Önleyici',
        method: 'Otomatik',
        frequency: 'Sürekli',
        owner: 'Ürün Uyum Birimi',
        department: 'Operasyon Müdürlüğü',
        meta: {
            cosoComponent: 'Kontrol Faaliyetleri',
            cosoPrinciple: 11,
            kciName: 'Vade/Taksit Sınırı Aşan Sözleşme Sayısı',
            kciThreshold: 0,
            kciActual: 0,
            kciUnit: 'Adet',
            inherentLikelihood: 3,
            inherentImpact: 4,
            residualLikelihood: 1,
            residualImpact: 1,
        },
    },
    {
        code: 'KNT-TFS-007',
        title: '5549 SK KYC, Yaptırım Tarama ve 3. Şahıs IBAN Kontrolü',
        description: 'Müşteri kabulünde MASAK/OFAC yaptırım taraması ve fesih/cayma iadelerinde yalnızca sözleşme sahibine ait doğrulanmış IBAN kontrolü',
        processName: 'MASAK Uyum & Ödeme Çıkışı',
        riskTitle: 'Suç Gelirlerinin Aklanması ve Yaptırım İhlali Riski',
        type: 'Önleyici',
        method: 'Otomatik',
        frequency: 'Sürekli',
        owner: 'Uyum Birimi',
        department: 'İç Kontrol ve Uyum Müdürlüğü',
        meta: {
            cosoComponent: 'Bilgi ve İletişim',
            cosoPrinciple: 15,
            kciName: 'Doğrulanmamış 3. Şahıs IBAN Ödeme Sayısı',
            kciThreshold: 0,
            kciActual: 0,
            kciUnit: 'Adet',
            inherentLikelihood: 5,
            inherentImpact: 5,
            residualLikelihood: 2,
            residualImpact: 2,
        },
    },
    {
        code: 'KNT-TFS-008',
        title: 'RG 33091 Haftalık LYO ve %3 Öz Kaynak Mutabakat Kontrolü',
        description: 'Haftalık LYO (%100 asgari / %120 bildirim / %200 6-hafta uyarı) ve Öz Kaynak (%3) oranlarının mizan ile çapraz doğrulaması',
        processName: 'BDDK Yasal Raporlama & Risk İzleme',
        riskTitle: 'Likidite Yetersizliği ve Yasal Bildirim Gecikmesi',
        type: 'Tespit Edici',
        method: 'Yarı Otomatik',
        frequency: 'Haftalık',
        owner: 'Risk ve Uyum Kontrol Ekibi',
        department: 'Risk Yönetimi Müdürlüğü',
        meta: {
            cosoComponent: 'İzleme Faaliyetleri',
            cosoPrinciple: 16,
            kciName: 'Haftalık LYO Sapma / Bildirim Gecikmesi',
            kciThreshold: 0,
            kciActual: 0,
            kciUnit: 'Gün',
            inherentLikelihood: 4,
            inherentImpact: 5,
            residualLikelihood: 2,
            residualImpact: 2,
        },
    },
    {
        code: 'KNT-TFS-009',
        title: 'Sözleşme Devri ve Hızlı Fesih İşlemlerinde 4-Göz Onayı',
        description: 'İlk 60-90 gün içinde talep edilen yüksek tutarlı sözleşme devri ve fesih işlemlerinde ikinci yetkili onayı ve EDD sorgulaması',
        processName: 'Sözleşme Devir & Fesih Yönetimi',
        riskTitle: 'Muvazaalı Devir ve İç Suistimal Riski',
        type: 'Önleyici',
        method: 'Elle',
        frequency: 'Sürekli',
        owner: 'Operasyon Yöneticisi',
        department: 'İç Kontrol ve Uyum Müdürlüğü',
        meta: {
            cosoComponent: 'Risk Değerlendirmesi',
            cosoPrinciple: 8,
            kciName: '4-Göz Onaysız Devir İşlem Sayısı',
            kciThreshold: 0,
            kciActual: 0,
            kciUnit: 'Adet',
            inherentLikelihood: 4,
            inherentImpact: 4,
            residualLikelihood: 2,
            residualImpact: 2,
        },
    },
    {
        code: 'KNT-TFS-010',
        title: 'Kritik İşlemlerde Yetki Ayrılığı (SoD) ve WORM Denetim İzi',
        description: 'Onay/ödeme/muhasebe yetkilerinin ayrıştırılması ve kriptografik hash zincirli (WORM) log bütünlüğünün periyodik doğrulaması',
        processName: 'Bilgi Güvenliği & Erişim Yönetimi',
        riskTitle: 'Yetkisiz Erişim ve Kayıt Manipülasyonu Riski',
        type: 'Tespit Edici',
        method: 'Otomatik',
        frequency: 'Aylık',
        owner: 'Bilgi Güvenliği ve BT Kontrol',
        department: 'Bilgi Teknolojileri Müdürlüğü',
        meta: {
            cosoComponent: 'Kontrol Ortamı',
            cosoPrinciple: 5,
            kciName: 'SoD İhlali / WORM Zincir Hatası',
            kciThreshold: 0,
            kciActual: 0,
            kciUnit: 'Adet',
            inherentLikelihood: 4,
            inherentImpact: 5,
            residualLikelihood: 1,
            residualImpact: 2,
        },
    },
];

export function extractTestType(testMethod?: string | null): 'ToD' | 'ToE' {
    if (!testMethod) return 'ToE';
    return testMethod.trim().startsWith('[ToD]') ? 'ToD' : 'ToE';
}

export function formatTestMethodWithType(method: string, testType?: 'ToD' | 'ToE'): string {
    const clean = String(method || 'Örneklem').replace(/^\[(ToD|ToE)\]\s*/i, '').trim();
    const prefix = testType === 'ToD' ? '[ToD]' : '[ToE]';
    return `${prefix} ${clean}`;
}

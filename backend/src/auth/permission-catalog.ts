/**
 * Yetkilerin ve hazır rollerin tek kaynağı. Uçlar, servisler, menü ve Ayarlar ekranı bu listeyi kullanır.
 * Yeni yetki buraya eklenir; açılışta veritabanına yazılır ve onu içeren hazır rollere verilir.
 */
export const YETKI_KATALOGU = {
    AUDIT: {
        ad: 'Teftiş Kurulu',
        yetkiler: {
            VIEW: 'Denetim ve bulguları görüntüleme',
            CONFIDENTIAL_VIEW: 'Gizli denetim ve bulguları görüntüleme',
            EXECUTIVE_VIEW: 'Yönetici panelini görüntüleme',
            CREATE: 'Denetim, bulgu ve çalışma kâğıdı oluşturma',
            EDIT: 'Denetim, bulgu ve çalışma kâğıdını düzenleme',
            DELETE: 'Silme talebi oluşturma',
            DELETE_APPROVE: 'Silme taleplerini onaylama ve silinen kayıtları yönetme',
            EXPORT: 'Denetim raporu ve belgelerini indirme',
            PERIOD_REPORT: 'Bütün denetimleri kapsayan dönem raporlarını hazırlama ve indirme',
            UNIVERSE_MANAGE: 'Denetim evrenini yönetme',
            PLAN_MANAGE: 'Denetim planını hazırlama',
            PLAN_APPROVE: 'Denetim planını ve süre uzatmalarını onaylama',
            PROGRAM_SUPERVISE: 'Çalışma programına gözetim onayı verme',
            PROGRAM_APPROVE: 'Çalışma programını onaylama',
            FINDING_SUPERVISE: 'Bulguya ve çalışma kâğıdına gözetim onayı verme',
            FINDING_APPROVE: 'Bulguyu onaylama ve birimin itirazına karar verme',
            AUDIT_APPROVE: 'Denetimi onaylama, kapatma ve yeniden açma',
            QUALITY_MANAGE: 'Kalite güvence kayıtlarını yönetme',
            STAFF_MANAGE: 'Denetim ekibini ve efor kayıtlarını yönetme',
            INDEPENDENCE_REVIEW: 'Bağımsızlık beyanlarını inceleme',
            GOVERNANCE_EDIT: 'Denetim kurallarında taslak hazırlama',
            GOVERNANCE_PUBLISH: 'Denetim kurallarını yayımlama',
            ROLE_APPROVE: 'Teftiş Kurulu yetkisi veren değişiklikleri onaylama',
            LOG_VIEW: 'Teftiş Kurulu işlem kayıtlarını görüntüleme',
            PII_VIEW: 'Teftiş Kurulu kayıtlarında kişisel verilerin tamamını görme',
            UNIT_RESPOND: 'Birimine tebliğ edilen bulguya yanıt verme',
        },
    },
    CONTROL: {
        ad: 'İç Kontrol ve Uyum',
        yetkiler: {
            VIEW: 'İç kontrol kayıtlarını görüntüleme',
            CREATE: 'Kontrol ve eksiklik oluşturma',
            EDIT: 'İç kontrol kayıtlarını düzenleme',
            DELETE: 'Kullanılmamış kontrolü silme',
            TEST_EXECUTE: 'Kontrol testi yürütme',
            TEST_APPROVE: 'Kontrol testini onaylama',
            DEFICIENCY_DECIDE: 'Eksikliği birime gönderme, karar verme ve kapatma',
            ASSESSMENT_REVIEW: 'Birim öz değerlendirmesini başlatma ve onaylama',
            STAFF_MANAGE: 'İç kontrol ekibini yönetme',
            ROLE_APPROVE: 'İç Kontrol ve Uyum yetkisi veren değişiklikleri onaylama',
            LOG_VIEW: 'İç kontrol işlem kayıtlarını görüntüleme',
            PII_VIEW: 'İç kontrol kayıtlarında kişisel verilerin tamamını görme',
            UNIT_RESPOND: 'Birimine bildirilen eksikliğe yanıt verme',
        },
    },
    RISK: {
        ad: 'Risk Yönetimi',
        yetkiler: {
            VIEW: 'Risk kayıtlarını görüntüleme',
            DATA_UPLOAD: 'Risk verisi yükleme ve girme',
            CALCULATE: 'Risk hesaplamasını çalıştırma',
            EDIT: 'Uyarı ve aksiyonları düzenleme',
            DELETE: 'Girilen risk verisini silme',
            EXPORT: 'Risk raporlarını dışa aktarma',
            LIMIT_EDIT: 'Limit ve eşikleri değiştirme',
            ALERT_CLOSE: 'Kanıtı onaylama ve uyarıyı kapatma',
            ACCEPTANCE_REVIEW: 'Risk kabulü talebine görüş verme',
            STAFF_MANAGE: 'Risk yönetimi ekibini yönetme',
            ROLE_APPROVE: 'Risk Yönetimi yetkisi veren değişiklikleri onaylama',
            LOG_VIEW: 'Risk işlem kayıtlarını görüntüleme',
            PII_VIEW: 'Risk kayıtlarında kişisel verilerin tamamını görme',
            UNIT_RESPOND: 'Birimine bildirilen uyarıya yanıt verme',
        },
    },
    SANCTION: {
        ad: 'MASAK Uyum',
        yetkiler: {
            VIEW: 'Tarama ve uyum kayıtlarını görüntüleme',
            SCREEN: 'Tarama ve müşteri risk değerlendirmesi başlatma',
            MATCH_DECIDE: 'Yaptırım eşleşmesini ve müşteriyi inceleme',
            MATCH_APPROVE: 'Eşleşme ve müşteri incelemesi sonucunu onaylama',
            CASE_WORK: 'Şüpheli işlemi inceleme, karar önerme ve bildirim dosyasını hazırlama',
            CASE_DECIDE: 'Şüpheli işlem hakkında karar verme ve bildirimi kaydetme',
            LIST_UPDATE: 'Yaptırım listelerini güncelleme',
            PARAM_EDIT: 'Tarama kurallarını değiştirme',
            ROLE_APPROVE: 'MASAK Uyum yetkisi veren değişiklikleri onaylama',
            LOG_VIEW: 'Uyum işlem kayıtlarını görüntüleme',
            PII_VIEW: 'Müşteri kimlik bilgilerinin tamamını görme',
        },
    },
    ETHICS: {
        ad: 'Etik Hat',
        yetkiler: {
            VIEW_ASSIGNED: 'Kendisine atanan etik bildirimleri görme',
            VIEW_ALL: 'Bütün etik bildirimleri görme',
            ASSIGN: 'Etik bildirimi inceleyiciye atama',
            INVESTIGATE: 'Etik bildirimi inceleme, not ve mesaj yazma',
            CLOSE: 'Etik bildirimi sonuçlandırma',
            ROLE_APPROVE: 'Etik Hat yetkisi veren değişiklikleri onaylama',
        },
    },
    DOCUMENT: {
        ad: 'Bilgi Bankası',
        yetkiler: {
            VIEW: 'Bilgi bankasını görüntüleme',
            MANAGE: 'Belge ekleme ve güncelleme',
            DELETE: 'Belge silme',
        },
    },
    ADMIN: {
        ad: 'Sistem Yönetimi',
        yetkiler: {
            USER_MANAGE: 'Kullanıcı ekleme, düzenleme ve rol verme',
            ROLE_MANAGE: 'Rolleri ve yetkilerini yönetme',
            ROLE_APPROVE: 'Sistem yönetimi yetkisi veren değişiklikleri onaylama',
            ORG_MANAGE: 'Organizasyon yapısını ve ünvanları yönetme',
            PARAM_EDIT: 'Kurum bilgilerini ve sistem parametrelerini düzenleme',
            LOG_VIEW: 'Sistem yönetimi işlem kayıtlarını görüntüleme',
        },
    },
} as const;

export type YetkiModulu = keyof typeof YETKI_KATALOGU;
export type YetkiKodu = { [M in YetkiModulu]: `${M}:${Extract<keyof (typeof YETKI_KATALOGU)[M]['yetkiler'], string>}` }[YetkiModulu];
export type YetkiKapsami = 'OWN' | 'DEPARTMENT' | 'ALL';
/** Kapsamı daraltılabilen yetkiler. Öteki yetkiler ya vardır ya yoktur; birime yanıt verme her zaman kişinin kendi birimiyle sınırlıdır. */
export const KAPSAMLI_YETKILER: YetkiKodu[] = ['AUDIT:VIEW'];

export interface YetkiTanimi { kod: YetkiKodu; modul: YetkiModulu; islem: string; modulAdi: string; ad: string }

export const YETKILER: YetkiTanimi[] = (Object.keys(YETKI_KATALOGU) as YetkiModulu[]).flatMap(modul =>
    Object.entries(YETKI_KATALOGU[modul].yetkiler).map(([islem, ad]) => ({
        kod: `${modul}:${islem}` as YetkiKodu, modul, islem, modulAdi: YETKI_KATALOGU[modul].ad, ad,
    })),
);

const adlar = new Map(YETKILER.map(y => [y.kod, y.ad]));
export const yetkiAdi = (kod: YetkiKodu): string => adlar.get(kod) ?? kod;

const modulun = (modul: YetkiModulu, haric: string[] = ['UNIT_RESPOND']) =>
    YETKILER.filter(y => y.modul === modul && !haric.includes(y.islem)).map(y => y.kod);

export interface RolTanimi {
    kod: string;
    ad: string;
    aciklama: string;
    kapsam: YetkiKapsami;
    yetkiler: YetkiKodu[];
    /** Önceki sürümlerde bu rolün yerini tutan kodlar */
    eskiKodlar: string[];
}

export const ROL = {
    SISTEM_YONETICISI: 'SISTEM_YONETICISI',
    TEFTIS_MUDURU: 'TEFTIS_KURULU_MUDURU',
    GOZETIM: 'GOZETIM_SORUMLUSU',
    MUFETTIS: 'MUFETTIS',
    BIRIM: 'BIRIM_KULLANICISI',
    IC_KONTROL_YONETICISI: 'IC_KONTROL_YONETICISI',
    IC_KONTROL_UZMANI: 'IC_KONTROL_UZMANI',
    RISK_YONETICISI: 'RISK_YONETICISI',
    RISK_UZMANI: 'RISK_UZMANI',
    RISK_IZLEYICI: 'RISK_IZLEYICI',
    UYUM_GOREVLISI: 'UYUM_GOREVLISI',
    UYUM_UZMANI: 'UYUM_UZMANI',
    ETIK_KURULU: 'ETIK_KURULU',
} as const;

export const HAZIR_ROLLER: RolTanimi[] = [
    {
        kod: ROL.SISTEM_YONETICISI, ad: 'Sistem Yöneticisi', kapsam: 'ALL', eskiKodlar: ['ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN'],
        aciklama: 'Kullanıcı, rol, organizasyon ve sistem ayarlarını yönetir. İç sistemler kayıtlarını göremez.',
        yetkiler: modulun('ADMIN'),
    },
    {
        kod: ROL.TEFTIS_MUDURU, ad: 'Teftiş Kurulu Müdürü', kapsam: 'ALL', eskiKodlar: ['AUDIT_ADMIN', 'AUDIT_MANAGER', 'KURUL_BASKANI', 'TEFTIS_KURULU_BASKANI'],
        aciklama: 'Teftiş Kurulu ve Etik Hat modüllerinin bütün işlemlerini yapar.',
        yetkiler: [...modulun('AUDIT'), ...modulun('ETHICS'), ...modulun('DOCUMENT')],
    },
    {
        kod: ROL.GOZETIM, ad: 'Gözetim Sorumlusu', kapsam: 'ALL', eskiKodlar: ['AUDIT_SUPERVISOR'],
        aciklama: 'Denetim planını hazırlar ve denetimleri yürütür. Bulgulara, çalışma programlarına ve çalışma kâğıtlarına gözetim onayı verir.',
        yetkiler: [
            'AUDIT:VIEW', 'AUDIT:CREATE', 'AUDIT:EDIT', 'AUDIT:DELETE', 'AUDIT:EXPORT', 'AUDIT:PERIOD_REPORT', 'AUDIT:PLAN_MANAGE', 'AUDIT:PROGRAM_SUPERVISE', 'AUDIT:FINDING_SUPERVISE', 'AUDIT:PII_VIEW',
            'ETHICS:VIEW_ASSIGNED', 'ETHICS:INVESTIGATE', 'DOCUMENT:VIEW', 'DOCUMENT:MANAGE',
        ],
    },
    {
        kod: ROL.MUFETTIS, ad: 'Müfettiş', kapsam: 'OWN', eskiKodlar: ['AUDIT_INSPECTOR', 'AUDITOR'],
        aciklama: 'Görevli olduğu denetimlerde çalışır, bulgu ve çalışma kâğıdı hazırlar.',
        yetkiler: ['AUDIT:VIEW', 'AUDIT:CREATE', 'AUDIT:EDIT', 'AUDIT:DELETE', 'AUDIT:EXPORT', 'AUDIT:PII_VIEW', 'ETHICS:VIEW_ASSIGNED', 'ETHICS:INVESTIGATE', 'DOCUMENT:VIEW', 'DOCUMENT:MANAGE'],
    },
    {
        kod: ROL.BIRIM, ad: 'Birim Kullanıcısı', kapsam: 'DEPARTMENT', eskiKodlar: ['AUDIT_UNIT', 'AUDIT_VIEWER', 'AUDITEE', 'UNIT_USER', 'UNIT_MANAGER'],
        aciklama: 'Yalnızca Birim Portalını kullanır. Birimine iletilen kayıtlara yanıt verir.',
        yetkiler: ['AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND'],
    },
    {
        kod: ROL.IC_KONTROL_YONETICISI, ad: 'İç Kontrol Yöneticisi', kapsam: 'ALL', eskiKodlar: ['COMPLIANCE_ADMIN', 'CONTROL_ADMIN', 'CONTROL_MANAGER', 'KONTROL_YONETICISI'],
        aciklama: 'İç Kontrol ve Uyum modülünün bütün işlemlerini yapar.',
        yetkiler: [...modulun('CONTROL'), ...modulun('DOCUMENT')],
    },
    {
        kod: ROL.IC_KONTROL_UZMANI, ad: 'İç Kontrol Uzmanı', kapsam: 'ALL', eskiKodlar: ['CONTROL_OFFICER', 'KONTROL_UZMANI'],
        aciklama: 'Kontrolleri tanımlar, test eder ve eksiklikleri izler.',
        yetkiler: ['CONTROL:VIEW', 'CONTROL:CREATE', 'CONTROL:EDIT', 'CONTROL:TEST_EXECUTE', 'CONTROL:PII_VIEW', 'DOCUMENT:VIEW', 'DOCUMENT:MANAGE'],
    },
    {
        kod: ROL.RISK_YONETICISI, ad: 'Risk Yönetimi Yöneticisi', kapsam: 'ALL', eskiKodlar: ['RISK_ADMIN', 'RISK_MANAGER'],
        aciklama: 'Risk Yönetimi modülünün bütün işlemlerini yapar.',
        yetkiler: [...modulun('RISK'), ...modulun('DOCUMENT')],
    },
    {
        kod: ROL.RISK_UZMANI, ad: 'Risk Uzmanı', kapsam: 'ALL', eskiKodlar: ['RISK_ANALYST'],
        aciklama: 'Risk verisini yükler, hesaplamaları çalıştırır, uyarıları izler.',
        yetkiler: ['RISK:VIEW', 'RISK:DATA_UPLOAD', 'RISK:CALCULATE', 'RISK:EDIT', 'RISK:EXPORT', 'RISK:PII_VIEW', 'DOCUMENT:VIEW', 'DOCUMENT:MANAGE'],
    },
    {
        kod: ROL.RISK_IZLEYICI, ad: 'Risk İzleyici', kapsam: 'ALL', eskiKodlar: ['RISK_VIEWER'],
        aciklama: 'Risk göstergelerini ve raporlarını yalnızca görüntüler.',
        yetkiler: ['RISK:VIEW', 'DOCUMENT:VIEW'],
    },
    {
        kod: ROL.UYUM_GOREVLISI, ad: 'Uyum Görevlisi', kapsam: 'ALL', eskiKodlar: ['SANCTION_ADMIN', 'COMPLIANCE_ADMIN', 'UYUM_YONETICISI', 'COMPLIANCE_MANAGER', 'MASAK_OFFICER'],
        aciklama: 'MASAK Uyum modülünün bütün işlemlerini yapar.',
        yetkiler: [...modulun('SANCTION'), ...modulun('DOCUMENT')],
    },
    {
        kod: ROL.UYUM_UZMANI, ad: 'Uyum Uzmanı', kapsam: 'ALL', eskiKodlar: ['SANCTION_OFFICER', 'SANCTION_ANALYST', 'COMPLIANCE_OFFICER'],
        aciklama: 'Tarama yapar, eşleşmeleri ve şüpheli işlemleri inceler, listeleri günceller.',
        yetkiler: ['SANCTION:VIEW', 'SANCTION:SCREEN', 'SANCTION:MATCH_DECIDE', 'SANCTION:CASE_WORK', 'SANCTION:LIST_UPDATE', 'SANCTION:PII_VIEW', 'DOCUMENT:VIEW', 'DOCUMENT:MANAGE'],
    },
    {
        kod: ROL.ETIK_KURULU, ad: 'Etik Kurulu Üyesi', kapsam: 'ALL', eskiKodlar: ['ETIK_DANISMANI', 'ETHICS_ADMIN', 'ETHICS_OFFICER', 'ETHICS_ADVISOR'],
        aciklama: 'Etik bildirimlerin tamamını görür, atar ve sonuçlandırır.',
        yetkiler: modulun('ETHICS'),
    },
];

/** Önceki sürümün kaba yetkilerinin özel rollerdeki karşılığı. Burada olmayan eski yetki kaldırılır. */
export const ESKI_YETKI_KARSILIGI: Record<string, YetkiKodu[]> = {
    'AUDIT:APPROVE': ['AUDIT:PLAN_APPROVE', 'AUDIT:PROGRAM_APPROVE', 'AUDIT:FINDING_SUPERVISE', 'AUDIT:FINDING_APPROVE', 'AUDIT:AUDIT_APPROVE', 'AUDIT:INDEPENDENCE_REVIEW'],
    'AUDIT:MANAGE': ['AUDIT:UNIVERSE_MANAGE', 'AUDIT:PLAN_MANAGE', 'AUDIT:QUALITY_MANAGE', 'AUDIT:STAFF_MANAGE'],
    'CONTROL:APPROVE': ['CONTROL:TEST_APPROVE', 'CONTROL:DEFICIENCY_DECIDE', 'CONTROL:ASSESSMENT_REVIEW'],
    'CONTROL:MANAGE': ['CONTROL:STAFF_MANAGE'],
    'RISK:CREATE': ['RISK:DATA_UPLOAD', 'RISK:CALCULATE'],
    'RISK:APPROVE': ['RISK:ALERT_CLOSE'],
    'RISK:MANAGE': ['RISK:LIMIT_EDIT', 'RISK:STAFF_MANAGE'],
    'SANCTION:CREATE': ['SANCTION:SCREEN'],
    'SANCTION:EDIT': ['SANCTION:MATCH_DECIDE', 'SANCTION:LIST_UPDATE'],
    'SANCTION:APPROVE': ['SANCTION:MATCH_APPROVE'],
    'SANCTION:MANAGE': ['SANCTION:PARAM_EDIT'],
    'COMPLIANCE:VIEW': ['CONTROL:VIEW', 'SANCTION:VIEW'],
    'COMPLIANCE:CREATE': ['CONTROL:CREATE', 'SANCTION:SCREEN'],
    'COMPLIANCE:EDIT': ['CONTROL:EDIT', 'SANCTION:MATCH_DECIDE'],
    'COMPLIANCE:APPROVE': ['CONTROL:DEFICIENCY_DECIDE', 'SANCTION:MATCH_APPROVE'],
    'ADMIN:VIEW': ['ADMIN:LOG_VIEW'],
    'ADMIN:EDIT': ['ADMIN:USER_MANAGE', 'ADMIN:ROLE_MANAGE', 'ADMIN:ORG_MANAGE', 'ADMIN:PARAM_EDIT'],
};

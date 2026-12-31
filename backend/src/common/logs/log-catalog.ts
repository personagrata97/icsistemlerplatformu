import type { Prisma } from '@prisma/client';
import { YetkiKodu } from '../../auth/permission-catalog';

/**
 * İşlem kayıtlarının tek sözlüğü: hangi kayıt türü hangi modülün, ekranda adı ne, işlem kodu ne demek.
 * Yeni bir tablo ya da kayıt türü eklendiğinde buraya da yazılır; eksik kalırsa log-catalog.spec.ts hata verir.
 */
export const KAYIT_MODULLERI = ['audit', 'control', 'risk', 'sanction', 'settings'] as const;
export type KayitModulu = (typeof KAYIT_MODULLERI)[number];
/** Modülün işlem kayıtlarında, yalnızca o kaydı görebilen kullanıcıya gösterilen türler */
export type GizliTur = 'ethics' | 'masak';
const GIZLININ_MODULU: Record<GizliTur, KayitModulu> = { ethics: 'audit', masak: 'sanction' };
type Sahip = KayitModulu | GizliTur;

export const MODUL_YETKISI: Record<KayitModulu, YetkiKodu> = {
    audit: 'AUDIT:LOG_VIEW',
    control: 'CONTROL:LOG_VIEW',
    risk: 'RISK:LOG_VIEW',
    sanction: 'SANCTION:LOG_VIEW',
    settings: 'ADMIN:LOG_VIEW',
};

const h = (ad: string, ...moduller: Sahip[]) => ({ ad, moduller });
export const BIRIM_ORTAK_MODULLERI: KayitModulu[] = ['audit', 'control', 'risk', 'sanction'];
/** Bütün modüllerin kullandığı tür: her kayıt yalnızca ait olduğu modülde görünür (kaydinModulleri). */
const ortak = (ad: string) => ({ ad, moduller: BIRIM_ORTAK_MODULLERI as Sahip[], ortak: true });

export const KAYIT_TURLERI: Record<string, { ad: string; moduller: Sahip[]; ortak?: boolean }> = {
    // Teftiş
    Audit: h('Denetim', 'audit'),
    AuditPlan: h('Denetim planı', 'audit'),
    AuditPlanItem: h('Plandaki denetim', 'audit'),
    AuditableUnit: h('Denetlenen birim', 'audit'),
    Process: h('Süreç', 'audit'),
    Risk: h('Süreç riski', 'audit'),
    Control: h('Süreç kontrolü', 'audit'),
    AuditTeamMember: h('Denetim ekibi', 'audit'),
    AuditProgram: h('Çalışma programı', 'audit'),
    AuditTest: h('Test adımı', 'audit'),
    AuditSample: h('Örneklem', 'audit'),
    AuditMeeting: h('Denetim toplantısı', 'audit'),
    AuditCommunication: h('Yazı', 'audit'),
    DenetimEpostasi: h('Denetime eklenen e-posta', 'audit'),
    BelgeTalebi: h('Belge talebi', 'audit'),
    DenetimKlasoru: h('Klasör bağlantısı', 'audit'),
    AuditExtensionRequest: h('Denetim süre uzatma talebi', 'audit'),
    AuditWorkpaper: h('Çalışma kâğıdı', 'audit'),
    WorkpaperTemplate: h('Çalışma kâğıdı şablonu', 'audit'),
    ReviewNote: h('Gözden geçirme notu', 'audit'),
    Evidence: h('Denetim kanıtı', 'audit'),
    Finding: h('Bulgu', 'audit'),
    FindingAction: h('Bulgu aksiyonu', 'audit'),
    BulguAdayiKarari: h('Bulgu adayı', 'audit'),
    FindingObjection: h('Bulgu itirazı', 'audit'),
    ExtensionRequest: h('Bulgu süre uzatma talebi', 'audit'),
    AuditConciliation: h('Bulgu mutabakatı', 'audit'),
    ConciliationMessage: h('Mutabakat mesajı', 'audit'),
    QualityReview: h('Kalite gözden geçirmesi', 'audit'),
    QualityReviewItem: h('Kalite gözden geçirme maddesi', 'audit'),
    QualityChecklist: h('Kalite kontrol listesi', 'audit'),
    QualityMetric: h('Kalite göstergesi', 'audit'),
    QualityAssessment: h('Kalite değerlendirmesi', 'audit'),
    QualityAction: h('Kalite aksiyonu', 'audit'),
    IndependenceDeclaration: h('Bağımsızlık beyanı', 'audit'),
    AuditTimesheet: ortak('Efor kaydı'),
    Report: h('Rapor', 'audit'),
    GeneratedReport: h('Rapor', 'audit'),
    Staff: ortak('Personel'),
    CompanyDocument: h('Kurum içi mevzuat', 'audit'),
    DocumentReference: h('Bulgu dayanağı', 'audit'),
    // Personel kayıtları kişinin ekibinin modülünde görünür
    UserLeave: ortak('Personel izni'),
    UserTraining: ortak('Personel eğitimi'),
    TrainingBatch: ortak('Toplu eğitim kaydı'),
    UserPromotion: ortak('Personel terfisi'),
    UserExperience: ortak('Personel deneyimi'),
    UserEducation: ortak('Personel öğrenimi'),
    UserCertificate: ortak('Personel sertifikası'),
    // Belge, bilgi bankasındaki bölümünün modülünde görünür
    AiDocument: ortak('Bilgi bankası belgesi'),
    // İç kontrol
    ControlItem: h('Kontrol', 'control'),
    ControlTest: h('Kontrol testi', 'control'),
    ControlDeficiency: h('Kontrol eksikliği', 'control'),
    ControlAction: h('Kontrol aksiyonu', 'control'),
    ControlAssessment: h('Birim öz değerlendirmesi', 'control'),
    ControlAssessmentItem: h('Öz değerlendirme satırı', 'control'),
    ControlActionEvidence: h('Kontrol kanıtı', 'control'),
    ControlSelfAssessment: h('Birim öz değerlendirmesi', 'control'),
    ControlStaff: h('İç kontrol personeli', 'control'),
    ControlTrash: h('İç kontrol silinen kayıtları', 'control'),
    // Risk yönetimi
    RiskKpi: h('Risk göstergesi', 'risk'),
    RiskLimit: h('Risk limiti', 'risk'),
    Uyari: h('Risk uyarısı', 'risk'),
    RiskKabulu: h('Risk kabulü', 'risk'),
    RiskAction: h('Risk aksiyonu', 'risk'),
    // Eski kayıtlar için; belgeler artık ortak kanıt tablosunda
    RiskActionEvidence: h('Risk aksiyonu kanıtı', 'risk'),
    LikiditePozisyonu: h('Likidite pozisyonu', 'risk'),
    YetkinlikPuani: ortak('Yetkinlik puanı'),
    RiskBilanco: h('Bilanço', 'risk'),
    BalanceSheet: h('Bilanço', 'risk'), // eski kayıtlar için
    Senaryo: h('Risk senaryosu', 'risk'),
    RiskStaff: h('Risk personeli', 'risk'),
    RiskTrash: h('Risk silinen kayıtları', 'risk'), // eski kayıtlar için
    DataImport: h('Veri yükleme', 'risk'),
    // MASAK uyum
    SanctionList: h('Yaptırım listesi', 'sanction'),
    SanctionEntity: h('Yaptırım listesi kaydı', 'sanction'),
    SanctionMatch: h('Yaptırım eşleşmesi', 'sanction'),
    UyumNotu: h('Uyum notu', 'sanction'),
    SanctionScan: h('Yaptırım taraması', 'sanction'),
    SanctionParameter: h('Tarama parametresi', 'sanction'),
    // Şüpheli işlem kayıtları yalnızca vakaları görebilen kullanıcıya gösterilir
    MasakVaka: h('Şüpheli işlem', 'masak'),
    MasakUyari: h('Şüpheli işlem uyarısı', 'masak'),
    MasakNot: h('Şüpheli işlem notu', 'masak'),
    SuspiciousTransaction: h('Şüpheli işlem', 'masak'), // eski kayıtlar için
    MusteriIncelemesi: h('Müşteri incelemesi', 'sanction'),
    EnhancedDueDiligence: h('Müşteri incelemesi', 'sanction'), // eski kayıtlar için
    ReputationSignal: h('Müşteri incelemesi', 'sanction'), // eski kayıtlar için
    // Etik hat: yalnızca bütün etik bildirimlerini görebilen kullanıcıya gösterilir
    ETHICS: h('Etik bildirim', 'ethics'),
    EthicsReport: h('Etik bildirim', 'ethics'),
    EthicsEvidence: h('Etik bildirim eki', 'ethics'),
    EthicsMessage: h('Etik bildirim mesajı', 'ethics'),
    EthicsInvestigationNote: h('Etik inceleme notu', 'ethics'),
    // Ayarlar
    User: h('Kullanıcı hesabı', 'settings'),
    Role: h('Rol', 'settings'),
    UserRole: h('Kullanıcı rolü', 'settings'),
    Permission: h('Yetki', 'settings'),
    RolePermission: h('Rol yetkisi', 'settings'),
    Auth: h('Oturum', 'settings'),
    Aktarim: h('Excel aktarımı', 'settings'),
    AktarimAudit: h('Excel aktarımı', 'audit'),
    AktarimControl: h('Excel aktarımı', 'control'),
    AktarimRisk: h('Excel aktarımı', 'risk'),
    AktarimSanction: h('Excel aktarımı', 'sanction'),
    OrgUnit: h('Organizasyon birimi', 'settings'),
    JobTitle: h('Ünvan', 'settings'),
    ListeSecenegi: h('Liste seçeneği', 'settings'),
    MetinSablonu: h('E-posta ve yazı metni', 'settings'),
    GidenEposta: h('E-posta gönderimi', 'settings'),
    Holiday: h('Resmî tatil', 'settings'),
    NumaraDuzeni: h('Numara düzeni', 'settings'),
    GovernanceConfigVersion: h('Kurum ve denetim ayarları', 'settings', 'audit'),
    IsAkisiAudit: h('İş akışı', 'audit'),
    IsAkisiControl: h('İş akışı', 'control'),
    IsAkisiRisk: h('İş akışı', 'risk'),
    IsAkisiSanction: h('İş akışı', 'sanction'),
    DataRetentionPolicy: h('Veri saklama politikası', 'settings'),
    DataSubjectRequest: h('Kişisel veri başvurusu', 'settings'),
    System: h('Sistem', 'settings'),
};

/**
 * Satır satır kaydı tutulmayan tablolar: kendisi zaten geçmiş kaydı olanlar, hesap sonuçları ve toplu yüklenen kaynak veriler.
 * Kanıt her modülde ortaktır; ekleme, karar ve silme işlemleri bağlı olduğu kaydın geçmişine yazılır (KanitService).
 */
export const KAYDI_TUTULMAYANLAR = new Set([
    'AuditLog', 'LogCheck', 'Notification', 'UserSession', 'EthicsIpLog',
    'DocumentHistory', 'AuditWorkpaperHistory',
    // Talebin her adımı, ilgilendirdiği kullanıcının ya da rolün geçmişine yazılır (YetkiTalebiService).
    'YetkiTalebi',
    'DocumentChunk', 'GunlukRiskOzet',
    'SignedDocument', 'DocumentSignature', // imza işlemleri belgenin ait olduğu kaydın geçmişine yazılır (ImzaService)
    'EtikGizlenen', // kimin göremediği kendisine görünmesin diye bildirimin geçmişine adsız yazılır (EthicsService)
    'KutlamaKaydi', 'NumaraSayaci', 'MusteriRiski',
    'ReviewNote', // not, revizyon isteyen işlemin kendi kaydında yazılıdır
    'GovernanceConfigVersion', // hangi ayarın neyden neye değiştiğini GovernanceConfigService yazar
    'MetinSablonu', // değişen metni EpostaService yazar
    'GidenEposta', 'BulguHatirlatmasi', // gönderilenler ekranında ve ilgili kaydın geçmişinde görünür
    'IsAkisiSurumu', 'EkOnay', 'BekleyenIs', // kural değişikliğini IsAkisiService, verilen onayı EkOnayService yazar
    'SutunSecimi', // elle yapılan sütun seçimi yüklemenin kaydına yazılır (VeriYuklemeService)
    'UserLeave', // izin türü sağlık bilgisi olabilir; IzinService yalnızca kişiyi ve tarihi yazar
    'Musteri', 'Sozlesme', 'SozlesmeDevri', 'OdemeHareketi', 'Teslimat',
    // Kayıt incelemeleri örneklemin geçmişine toplu yazılır
    'OrneklemIncelemesi',
    'SanctionScreening', 'SanctionScanResult', 'SanctionEntity', 'SanctionListUpdate', 'Evidence',
]);

/** İçeriği işlem kaydına yazılmayan tablolar; yalnızca hangi alanların değiştiği yazılır. */
export const icerigiGizli = (model: string) => model.startsWith('Ethics') || model.startsWith('Masak') || model === 'IndependenceDeclaration';

export const kayitTuruAdi = (tur?: string | null) => KAYIT_TURLERI[tur || '']?.ad || 'Sistem';

export const ortakTur = (tur?: string | null) => !!KAYIT_TURLERI[tur || '']?.ortak;

/** Verilen modülün ekranında gösterilecek kayıt türleri. */
export const moduldekiTurler = (modul: KayitModulu, gizliler: GizliTur[] = []) =>
    Object.keys(KAYIT_TURLERI).filter(t => {
        const sahipler = KAYIT_TURLERI[t].moduller;
        return sahipler.includes(modul) || gizliler.some(g => GIZLININ_MODULU[g] === modul && sahipler.includes(g));
    });

/** Modülün işlem kayıtlarının koşulu. Hiçbir ekibe bağlanamayan ve sözlükte olmayan kayıtlar kaybolmasın diye Ayarlar'da görünür. */
export const modulKayitlari = (modul: KayitModulu, gizliler: GizliTur[] = []): Prisma.AuditLogWhereInput => {
    const turler = moduldekiTurler(modul, gizliler), ortaklar = Object.keys(KAYIT_TURLERI).filter(ortakTur);
    return {
        OR: [
            { targetType: { in: turler.filter(t => !ortakTur(t)) } },
            ...(modul === 'settings' ? [{ targetType: { in: ortaklar }, moduller: null }, { targetType: { notIn: Object.keys(KAYIT_TURLERI) } }] : [{ targetType: { in: ortaklar }, moduller: { contains: modul } }]),
        ],
    };
};

export const ISLEM_TURLERI = {
    create: 'Ekleme',
    update: 'Güncelleme',
    delete: 'Silme',
    status: 'Onay ve durum',
    view: 'Görüntüleme',
    login: 'Oturum',
    security: 'Güvenlik',
} as const;
export type IslemTuru = keyof typeof ISLEM_TURLERI;

export const ISLEM_ADLARI: Record<string, string> = {
    'YENİ KAYIT': 'Eklendi',
    'GÜNCELLEME': 'Güncellendi',
    'SİLME': 'Silindi',
    'TOPLU KAYIT': 'Toplu eklendi',
    'TOPLU GÜNCELLEME': 'Toplu güncellendi',
    'TOPLU SİLME': 'Toplu silindi',
    'KAYIT/GÜNCELLEME': 'Kaydedildi',
    VIEW: 'Görüntülendi',
    YETKISIZ_ERISIM: 'Yetkisiz erişim denemesi',
    ISTEK_SINIRI_ASILDI: 'İstek sınırı aşıldı',
    EXCEL_AKTARILDI: 'Excel\'e aktarıldı',
    HESAP_KİLİTLENDİ: 'Hesap kilitlendi',
    GIRIS_BASARISIZ: 'Başarısız giriş',
    // Yetki
    ROL_OLUSTURULDU: 'Rol oluşturuldu',
    ROL_SILINDI: 'Rol silindi',
    ROL_GERI_YUKLENDI: 'Rol geri yüklendi',
    ROL_YETKILERI_GUNCELLENDI: 'Rol yetkileri güncellendi',
    KULLANICI_ROLLERINI_GUNCELLE: 'Kullanıcının rolleri güncellendi',
    YETKI_KATALOGU_ESITLENDI: 'Yetki kataloğu eşitlendi',
    AYRICALIKLI_ERISIM_BYPASS: 'Yönetici erişimi',
    WORM_ZINCIR_ONARIMI: 'Kayıt zinciri onarımı',
    // Teftiş
    RAPOR_İNDİRİLDİ: 'Rapor indirildi',
    RAPOR_HAZIRLANDI: 'Rapor hazırlandı',
    ÇALIŞMA_KAĞIDI_İNDİRİLDİ: 'Çalışma kâğıdı indirildi',
    BELGE_İNDİRİLDİ: 'Belge indirildi',
    BELGE_GÖRÜNTÜLENDİ: 'Belge görüntülendi',
    TARİHİ_GEÇMİŞ_GÜNCELLEME: 'Bulgunun termini geçti',
    ESKALASYON: 'Üst yönetime bildirildi',
    KALITE_KONTROL_LISTESI_YUKLENDI: 'Kalite kontrol listesi yüklendi',
    BULGU_SURE_UZATMA_TALEBI_OLUSTURULDU: 'Bulgu için süre uzatma istendi',
    BULGU_GOZETIM_ONAYINA_GONDERILDI: 'Bulgu gözetim onayına gönderildi',
    BULGU_GOZETIM_ONAYLADI: 'Gözetim sorumlusu bulguyu onayladı',
    BULGU_GOZETIM_IADE_ETTI: 'Gözetim sorumlusu bulguyu iade etti',
    BULGU_MUDUR_ONAYLADI: 'Müdür bulguyu onayladı',
    BULGU_MUDUR_IADE_ETTI: 'Müdür bulguyu iade etti',
    UC_HAT_SINYALI_BULGUYA_AKTARILDI: 'Diğer modülden gelen kayıt bulguya aktarıldı',
    PERSONEL_EGITIMI_EKLENDI: 'Personel eğitimi eklendi',
    PERSONEL_EGITIMI_GUNCELLESTI: 'Personel eğitimi güncellendi',
    PERSONEL_EGITIMI_SILINDI: 'Personel eğitimi silindi',
    PERSONEL_IZNI_EKLENDI: 'Personel izni eklendi',
    PERSONEL_IZNI_GUNCELLESTI: 'Personel izni güncellendi',
    PERSONEL_IZNI_SILINDI: 'Personel izni silindi',
    // Etik hat
    ETHICS_SUBMITTED: 'Bildirim alındı',
    ETHICS_EMAIL_RECEIVED: 'E-posta ile bildirim alındı',
    ETHICS_VIEWED: 'Bildirim görüntülendi',
    ETHICS_QUERY: 'Bildirim takip koduyla sorgulandı',
    ETHICS_CONFLICT_DECLARED: 'Çıkar çatışması beyan edildi',
    ETHICS_NOTE_ADDED: 'İnceleme notu eklendi',
    ETHICS_CLOSED: 'Bildirim kapatıldı',
    STATUS_CHANGE: 'Durum değiştirildi',
    ASSIGNMENT: 'Görevlendirme yapıldı',
    MESSAGE_SENT: 'Mesaj gönderildi',
    EVIDENCE_UPLOADED: 'Dosya eklendi',
    // Kişisel veriler
    KVKK_POLITIKA_OLUSTURULDU: 'Saklama politikası oluşturuldu',
    KVKK_POLITIKA_GUNCELLENDI: 'Saklama politikası güncellendi',
    KVKK_SURE_DOLDU: 'Saklama süresi doldu',
    KVKK_BASVURU_ALINDI: 'Kişisel veri başvurusu alındı',
    KVKK_BASVURU_GUNCELLENDI: 'Kişisel veri başvurusu güncellendi',
    KVKK_SURE_ASIMI: 'Kişisel veri başvurusunun süresi geçti',
    // İç kontrol
    KONTROL_TANIMI_OLUSTURULDU: 'Kontrol tanımlandı',
    KONTROL_COSO_KCI_GUNCELLENDI: 'Kontrol göstergeleri güncellendi',
    TFS_KONTROL_KUTUPHANESI_YUKLENDI: 'Hazır kontrol kütüphanesi yüklendi',
    KONTROL_TESTI_KAYDEDILDI: 'Kontrol testi kaydedildi',
    TEST_KANITI_YUKLENDI: 'Kanıt yüklendi',
    TEST_KANITI_DEGERLENDIRILDI: 'Kanıt değerlendirildi',
    OTOMATIK_KONTROL_EKSIKLIGI_OLUSTURULDU: 'Test sonucundan eksiklik açıldı',
    KONTROL_EKSIKLIGI_GUNCELLESTI: 'Eksiklik güncellendi',
    KONTROL_EKSIKLIGI_OTOMATIK_GECIKMIS: 'Eksikliğin termini geçti',
    KONTROL_EKSIKLIGI_MUTABAKATA_GONDERILDI: 'Eksiklik mutabakata gönderildi',
    KONTROL_EKSIKLIGI_RESMEN_TEBLIG_EDILDI: 'Eksiklik tebliğ edildi',
    MUTABAKAT_BIRIM_YANITI_GIRILDI: 'Birim yanıtı girildi',
    MUTABAKAT_KARARI_VERILDI: 'Mutabakat kararı verildi',
    BIRIM_AKSIYON_PLANI_GIRILDI: 'Birim aksiyon planı girildi',
    BIRIM_OZ_DEGERLENDIRMESI_GIRILDI: 'Birim öz değerlendirmesi girildi',
    OZ_DEGERLENDIRME_DOGRULANDI: 'Öz değerlendirme doğrulandı',
    KONTROL_PERSONELI_EKLENDI: 'İç kontrol personeli eklendi',
    KONTROL_PERSONELI_GUNCELLENDI: 'İç kontrol personeli güncellendi',
    KONTROL_EGITIM_EKLENDI: 'Eğitim eklendi',
    KONTROL_KAYIT_GERI_YUKLENDI: 'Kayıt geri yüklendi',
    KONTROL_KAYIT_KALICI_SILINDI: 'Kayıt kalıcı olarak silindi',
    KONTROL_COP_KUTUSU_BOSALTILDI: 'Silinen kayıtlar temizlendi',
    // Risk yönetimi
    RISK_ERKEN_UYARI: 'Erken uyarı üretildi',
    RISK_ALERT_ASSIGNED: 'Uyarı birime atandı',
    RISK_ALERT_UNIT_RESPONSE: 'Birim uyarıya yanıt verdi',
    RISK_ALERT_CLOSED: 'Uyarı kapatıldı',
    RISK_ACTION_CREATED: 'Aksiyon oluşturuldu',
    RISK_ACTION_STATUS_UPDATED: 'Aksiyon durumu güncellendi',
    RISK_ACTION_EVIDENCE_UPLOADED: 'Aksiyon kanıtı yüklendi',
    RISK_ACTION_EVIDENCE_APPROVED: 'Aksiyon kanıtı onaylandı',
    RISK_LIMIT_GUNCELLENDI: 'Risk limiti güncellendi',
    RISK_LIKIDITE_POZISYONU_KAYDEDILDI: 'Likidite pozisyonu kaydedildi',
    RISK_LIKIDITE_POZISYONU_SILINDI: 'Likidite pozisyonu silindi',
    RISK_BILANCO_OZKAYNAK_KAYDEDILDI: 'Bilanço ve öz kaynak kaydedildi',
    RISK_PERSONELI_EKLENDI: 'Risk personeli eklendi',
    RISK_PERSONELI_GUNCELLENDI: 'Risk personeli güncellendi',
    RISK_KAYIT_GERI_YUKLENDI: 'Kayıt geri yüklendi',
    RISK_KAYIT_KALICI_SILINDI: 'Kayıt kalıcı olarak silindi',
    RISK_COP_KUTUSU_BOSALTILDI: 'Silinen kayıtlar temizlendi',
    // MASAK uyum
    MASAK_SIB_DURUM_GUNCELLENDI: 'Şüpheli işlem durumu güncellendi',
    EDD_KARAR_OLUSTURULDU: 'Müşteri incelemesi kararı kaydedildi',
    EDD_UST_ONAY_ONAYLANDI: 'Müşteri incelemesi üst yönetimce onaylandı',
    EDD_UST_ONAY_REDDEDILDI: 'Müşteri incelemesi üst yönetimce reddedildi',
};

/** Sözlükte olmayan adlar da aynı biçimde yazılır: alt çizgi yok, yalnız ilk harf ve kısaltmalar büyük. */
export const islemAdi = (islem?: string | null) => {
    if (!islem) return '-';
    if (ISLEM_ADLARI[islem]) return ISLEM_ADLARI[islem];
    const kod = /_/.test(islem) || islem === islem.toLocaleUpperCase('tr-TR');
    const ad = islem.replace(/_/g, ' ').split(' ').map(k => (!kod && k.length > 1 && k === k.toLocaleUpperCase('tr-TR') ? k : k.toLocaleLowerCase('tr-TR'))).join(' ');
    return ad.charAt(0).toLocaleUpperCase('tr-TR') + ad.slice(1);
};

const sade = (s: string) => s.toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ş/g, 'S').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/Â/g, 'A')
    .replace(/_/g, ' ');

/** Kötüye kullanım işareti olabilecek olaylar; ekranda ayrıca süzülür. */
const GUVENLIK = new Set(['GIRIS_BASARISIZ', 'HESAP_KİLİTLENDİ', 'YETKISIZ_ERISIM', 'ISTEK_SINIRI_ASILDI']);

/** İşlemin türü adından bulunur; ekranda süzme ve sayım bu türe göre yapılır. */
export function islemTuru(islem?: string | null, kayitTuru?: string | null): IslemTuru {
    if (GUVENLIK.has(islem || '')) return 'security';
    if (kayitTuru === 'Auth') return 'login';
    const ad = sade(`${islem || ''} ${ISLEM_ADLARI[islem || ''] || ''}`);
    if (/GERI YUKLEN|GERI ALIN/.test(ad)) return 'update';
    if (/VIEW|GORUNTULEN|INDIRILDI|SORGU/.test(ad)) return 'view';
    if (/TALEBI|TALEP|ONAY|IADE|RED|KAPAT|KARAR|DURUM|STATU|TEBLIG|GONDERIL|SUNULDU|KILITLEN|TERMINI GECTI|KONTROL EDILDI|KABUL|DOGRULANDI|TAKIBE|DOGRULAMAYA|REVIZYON/.test(ad)) return 'status';
    if (/SILME|SILIN|SILDI|BOSALTIL/.test(ad)) return 'delete';
    if (/YENI KAYIT|TOPLU KAYIT|OLUSTUR|EKLEN|YUKLEN|YUKLEDI|ALINDI|URETIL|TANIMLANDI|ACILDI/.test(ad)) return 'create';
    return 'update';
}

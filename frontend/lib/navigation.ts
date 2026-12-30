import {
    Activity, AlertCircle, AlertOctagon, AlertTriangle, Award, Bell, BookOpen, Briefcase, Building2, Hash,
    Calendar, CalendarDays, CheckSquare, ClipboardCheck, Clock, FileBarChart, FileCheck, FileSearch,
    FileText, Gavel, Globe, History, Inbox, Landmark, Layers, LayoutDashboard, Lightbulb,
    List, Mail, ListChecks, Network, ScanLine, Search, Send, Settings, Shield, ShieldAlert, ShieldCheck, Siren, SlidersHorizontal, Target,
    ShieldQuestion, Trash2, UserCircle, UserCog, Users, Workflow, LucideIcon,
} from 'lucide-react';
import type { YetkiKodu } from './permission-codes';

/**
 * Bütün modüllerin menüsü ve sayfalar arası sekmeleri burada tanımlanır.
 * Sayfa yetkisi de buradan okunur: ModuleShell, açılan sayfayı sayfaYetkisi() ile denetler.
 * Düzen: Genel → modülün kendi çalışma sırası → raporlama. Aynı iş her modülde aynı adı ve simgeyi taşır.
 */
export type ModulKodu = 'audit' | 'control' | 'risk' | 'sanction' | 'settings' | 'portal';

/** Sayfanın adı, simgesi ve açıklaması; menü, üst çubuk, sekmeler, geri bağlantısı ve tarayıcı sekmesi buradan okur. */
export interface SayfaTanimi {
    ad: string;
    simge: LucideIcon;
    /** Üst çubukta adın altında yazar; en çok 60 karakter. Kayıt sayfalarında yerini kaydın numarası ve adı alır. */
    aciklama: string;
    /** Sayılanlardan biri yeterlidir; verilmezse modülün yetkisi aranır */
    yetki?: YetkiKodu[];
}
export interface MenuOgesi extends SayfaTanimi {
    href: string;
    /** Menüde bu öğeyi seçili gösteren diğer yollar */
    altYollar?: string[];
}
export interface MenuGrubu { ad: string; ogeler: MenuOgesi[] }
export interface ModulTanimi {
    ad: string;
    /** Modül seçme ekranındaki kartta yazar */
    aciklama?: string;
    simge: LucideIcon;
    /** Modülün sayfalarında, ayrıca yetki belirtilmedikçe aranan yetki */
    yetki: YetkiKodu[];
    menu: MenuGrubu[];
    /** Menüde olmayan sayfalar. Kayıt sayfasında kayıt numarasının yeri köşeli ayraçla yazılır. */
    digerSayfalar: Record<string, SayfaTanimi>;
}

const DENETIM_EKIBI: YetkiKodu[] = ['AUDIT:STAFF_MANAGE', 'AUDIT:FINDING_SUPERVISE'];
/** Modülünün listelerini ve kayıt numaralarını düzenleyenler; backend/src/common/ayar-sahibi.ts ile aynı */
const AYAR_SAHIPLERI: YetkiKodu[] = ['ADMIN:PARAM_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'CONTROL:STAFF_MANAGE', 'SANCTION:PARAM_EDIT', 'ETHICS:ASSIGN'];
/** E-posta ve yazı metinlerini düzenleyenler; backend/src/common/ayar-sahibi.ts ile aynı */
const METIN_SAHIPLERI: YetkiKodu[] = [...AYAR_SAHIPLERI, 'RISK:STAFF_MANAGE'];
const AKIS_YONETENLER: YetkiKodu[] = ['AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH', 'CONTROL:STAFF_MANAGE', 'RISK:STAFF_MANAGE', 'SANCTION:PARAM_EDIT'];
const ETIK: YetkiKodu[] = ['ETHICS:VIEW_ALL', 'ETHICS:VIEW_ASSIGNED'];

const ortak = (modul: ModulKodu, anaPanel: string, calismaAlanim: string, ek: MenuOgesi[] = [], profilYetkisi?: YetkiKodu[]): MenuGrubu => ({
    ad: 'Genel',
    ogeler: [
        { href: `/${modul}`, ad: 'Ana Panel', simge: LayoutDashboard, aciklama: anaPanel },
        { href: `/${modul}/profile`, ad: 'Çalışma Alanım', simge: UserCircle, aciklama: calismaAlanim, yetki: profilYetkisi },
        ...ek,
    ],
});

/** Birden çok modülde bulunan sayfalar */
const bilgiBankasi = (aciklama: string): SayfaTanimi => ({ ad: 'Bilgi Bankası', simge: BookOpen, aciklama, yetki: ['DOCUMENT:VIEW'] });
const islemKayitlari = (yetki: YetkiKodu): SayfaTanimi => ({ ad: 'İşlem Kayıtları', simge: History, aciklama: 'Kimin, ne zaman, hangi kayıtta ne yaptığı', yetki: [yetki] });
const geriDonusum = (yetki: YetkiKodu): SayfaTanimi => ({ ad: 'Silinenler', simge: Trash2, aciklama: 'Geri yükleme ve kalıcı silme', yetki: [yetki] });
const bildirimler = (yetki?: YetkiKodu[]): SayfaTanimi => ({ ad: 'Bildirimler', simge: Bell, aciklama: 'Size gelen bildirimler', yetki });
/** Talebi açan sistem yöneticisi ve kendi modülünün yetkisini onaylayan yöneticiler */
const YETKI_ONAYI: YetkiKodu[] = ['ADMIN:USER_MANAGE', 'ADMIN:ROLE_MANAGE', 'ADMIN:ROLE_APPROVE', 'AUDIT:ROLE_APPROVE', 'CONTROL:ROLE_APPROVE', 'RISK:ROLE_APPROVE', 'SANCTION:ROLE_APPROVE', 'ETHICS:ROLE_APPROVE'];
const EKIP_ACIKLAMASI = 'Ekip üyeleri, izinleri ve özlük bilgileri';
const ekipSayfalari = (kok: string, { matris = true, sure, beyan }: { /** Yetkinlik ve takvim yalnızca alanları tanımlı modüllerdedir */ matris?: boolean; sure?: YetkiKodu[]; beyan?: YetkiKodu[] } = {}): Record<string, SayfaTanimi> => ({
    ...(matris && {
        [`${kok}/calendar`]: { ad: 'Ekip Takvimi', simge: Calendar, aciklama: 'İzinler, eğitimler ve görevler' },
        [`${kok}/timesheet`]: { ad: 'Ekip Eforu', simge: Clock, aciklama: 'Kişilerin çalışma süreleri ve onayları', yetki: sure },
        [`${kok}/skills`]: { ad: 'Yetkinlik Matrisi', simge: Shield, aciklama: 'Kişilerin yetkinlik düzeyleri' },
    }),
    [`${kok}/training`]: { ad: 'Mesleki Eğitim', simge: Award, aciklama: 'Eğitimler, sertifikalar ve eğitim saatleri' },
    ...(beyan && { [`${kok}/independence`]: { ad: 'Bağımsızlık Beyanları', simge: ShieldCheck, aciklama: 'Bağımsızlık ve çıkar çatışması beyanları', yetki: beyan } }),
    [`${kok}/[id]`]: { ad: 'Personel Detayı', simge: UserCircle, aciklama: 'Kişinin bilgileri, izinleri ve özlük kayıtları' },
});

export const MODULLER: Record<ModulKodu, ModulTanimi> = {
    audit: {
        ad: 'Teftiş Kurulu',
        aciklama: 'Yıllık planı ve denetimleri yürütün, bulguları birimlerle paylaşın, aksiyonları izleyin.',
        simge: FileSearch,
        yetki: ['AUDIT:VIEW'],
        digerSayfalar: {
            '/audit/knowledge-base': bilgiBankasi('Mevzuat, denetim rehberleri, prosedürler ve şablonlar'),
            '/audit/logs': islemKayitlari('AUDIT:LOG_VIEW'),
            '/audit/sampling/[id]': { ad: 'Örneklem Detayı', simge: Layers, aciklama: 'Seçilen kayıtlar, incelemeleri ve sonuç' },
            '/audit/trash': geriDonusum('AUDIT:DELETE_APPROVE'),
            '/audit/notifications': bildirimler(['AUDIT:VIEW', ...ETIK]),
            ...ekipSayfalari('/audit/staff', { sure: ['AUDIT:STAFF_MANAGE'], beyan: ['AUDIT:INDEPENDENCE_REVIEW'] }),
            '/audit/universe/[id]': { ad: 'Birim Detayı', simge: Globe, aciklama: 'Birimin riski, süreçleri, kontrolleri ve denetimleri' },
            '/audit/regulations': { ad: 'İç Mevzuat Takibi', simge: BookOpen, aciklama: 'Yönetmelik, prosedür ve talimatların sürümleri' },
            '/audit/plan/[id]': { ad: 'Plan Detayı', simge: Calendar, aciklama: 'Planın denetimleri, sürümleri ve onayı' },
            '/audit/audits/[id]': { ad: 'Denetim Detayı', simge: ClipboardCheck, aciklama: 'Denetimin ekibi, programı, bulguları ve raporu' },
            '/audit/ethics/[id]': { ad: 'Etik Bildirim', simge: Inbox, aciklama: 'Bildirimin içeriği, incelemesi ve sonucu', yetki: ETIK },
            '/audit/findings/[id]': { ad: 'Bulgu Detayı', simge: AlertCircle, aciklama: 'Bulgunun içeriği, birimin yanıtı ve kanıtlar' },
            '/audit/conciliation': { ad: 'Birim İtirazları', simge: Gavel, aciklama: 'Birimlerin bulgulara itirazları ve verilen kararlar' },
            '/audit/follow-up': { ad: 'Aksiyon Takibi', simge: Clock, aciklama: 'Birimlerin aksiyonları, terminleri ve belgeleri' },
        },
        menu: [
            ortak('audit', 'Denetimler, bulgular ve bekleyen işler', 'Görevleriniz, bulgularınız, izinleriniz ve özgeçmişiniz', [
                { href: '/audit/executive', ad: 'Yönetici Paneli', simge: Target, aciklama: 'Kararınızı bekleyen işler ve ekibin iş yükü', yetki: ['AUDIT:EXECUTIVE_VIEW'] },
                { href: '/audit/staff', ad: 'Ekip', simge: Users, aciklama: EKIP_ACIKLAMASI, yetki: DENETIM_EKIBI },
            ], ['AUDIT:VIEW', ...ETIK]),
            {
                ad: 'Planlama',
                ogeler: [
                    { href: '/audit/universe', ad: 'Denetim Evreni', simge: Globe, aciklama: 'Denetlenecek birimler, riskleri ve denetim sırası' },
                    { href: '/audit/plan', ad: 'Denetim Planı', simge: Calendar, aciklama: 'Yıllık ve çok yıllık denetim planları' },
                ],
            },
            {
                ad: 'Denetim İşlemleri',
                ogeler: [
                    { href: '/audit/audits', ad: 'Denetimler', simge: ClipboardCheck, aciklama: 'Planlanan, devam eden ve tamamlanan denetimler' },
                    { href: '/audit/sampling', ad: 'Örnekleme', simge: Layers, aciklama: 'Örneklem seçimi, kayıtların incelenmesi ve sonuç' },
                    { href: '/audit/findings', ad: 'Bulgular ve Aksiyonlar', simge: AlertCircle, aciklama: 'Bütün bulgular ve durumları', altYollar: ['/audit/conciliation', '/audit/follow-up'] },
                    { href: '/audit/finding-candidates', ad: 'Bulgu Adayları', simge: Lightbulb, aciklama: 'Risk ve iç kontrolden bulgu olabilecek kayıtlar', yetki: ['AUDIT:CREATE'] },
                ],
            },
            {
                ad: 'Raporlama ve Kalite',
                ogeler: [
                    { href: '/audit/reports', ad: 'Raporlar', simge: FileBarChart, aciklama: 'Dönem raporları, bilgi notları ve birim raporları', yetki: ['AUDIT:EXPORT'] },
                    { href: '/audit/quality', ad: 'Kalite Güvence', simge: ShieldCheck, aciklama: 'Dosya gözden geçirmeleri ve kalite değerlendirmeleri', yetki: ['AUDIT:QUALITY_MANAGE', 'AUDIT:FINDING_SUPERVISE'] },
                ],
            },
            {
                ad: 'Etik',
                ogeler: [
                    { href: '/audit/ethics', ad: 'Etik Bildirimler', simge: Inbox, aciklama: 'Gelen bildirimler ve inceleme durumları', yetki: ETIK },
                ],
            },
        ],
    },
    control: {
        ad: 'İç Kontrol ve Uyum',
        aciklama: 'Kontrolleri tanımlayın ve test edin, eksiklikleri ve aksiyonları izleyin.',
        simge: SlidersHorizontal,
        yetki: ['CONTROL:VIEW'],
        digerSayfalar: {
            '/control/knowledge-base': bilgiBankasi('Mevzuat, kontrol rehberleri, prosedürler ve şablonlar'),
            '/control/logs': islemKayitlari('CONTROL:LOG_VIEW'),
            '/control/inventory/[id]': { ad: 'Kontrol Detayı', simge: Layers, aciklama: 'Kontrolün bilgileri, testleri ve eksiklikleri' },
            '/control/deficiencies/[id]': { ad: 'Eksiklik Detayı', simge: AlertOctagon, aciklama: 'Tespit, birimin yanıtı, kararlar ve aksiyonlar' },
            '/control/rcsa/[id]': { ad: 'Öz Değerlendirme Detayı', simge: FileCheck, aciklama: 'Birimin kontrolleri için verdiği cevaplar' },
            '/control/notifications': bildirimler(),
            ...ekipSayfalari('/control/staff', { sure: ['CONTROL:STAFF_MANAGE'] }),
        },
        menu: [
            ortak('control', 'Kontroller, testler ve açık eksiklikler', 'Görevleriniz, testleriniz, izinleriniz ve özgeçmişiniz', [
                { href: '/control/executive', ad: 'Yönetici Paneli', simge: Target, aciklama: 'Ekibin izinleri ve birimlerin kontrol sonuçları', yetki: ['CONTROL:DEFICIENCY_DECIDE'] },
                { href: '/control/staff', ad: 'Ekip', simge: Users, aciklama: EKIP_ACIKLAMASI },
            ]),
            {
                ad: 'Kontrol İşlemleri',
                ogeler: [
                    { href: '/control/inventory', ad: 'Kontrol Envanteri', simge: Layers, aciklama: 'Birimlerin kontrolleri, riskleri ve test tarihleri' },
                    { href: '/control/rcsa', ad: 'Öz Değerlendirme', simge: FileCheck, aciklama: 'Birimlerin kendi kontrollerini değerlendirmesi' },
                    { href: '/control/testing', ad: 'Kontrol Testleri', simge: ClipboardCheck, aciklama: 'Kontrollerin tasarım ve işleyiş testleri' },
                ],
            },
            {
                ad: 'Eksiklik ve Aksiyonlar',
                ogeler: [
                    { href: '/control/deficiencies', ad: 'Kontrol Eksiklikleri', simge: AlertOctagon, aciklama: 'Eksiklikler, birimlerin yanıtları ve kararlar' },
                    { href: '/control/actions', ad: 'Aksiyon Takibi', simge: ListChecks, aciklama: 'Birimlerin aksiyonları, belgeleri ve terminleri' },
                ],
            },
            { ad: 'Raporlama', ogeler: [{ href: '/control/reports', ad: 'Raporlar', simge: FileBarChart, aciklama: 'İç Kontrolün dönem raporları' }] },
        ],
    },
    risk: {
        ad: 'Risk Yönetimi',
        aciklama: 'Likidite, öz kaynak ve portföy limitlerini izleyin, senaryo çalıştırın.',
        simge: Shield,
        yetki: ['RISK:VIEW'],
        digerSayfalar: {
            '/risk/knowledge-base': bilgiBankasi('Mevzuat, limit politikaları, yöntem belgeleri ve şablonlar'),
            '/risk/logs': islemKayitlari('RISK:LOG_VIEW'),
            '/risk/notifications': bildirimler(),
            ...ekipSayfalari('/risk/staff', { matris: false }),
            '/risk/acceptances/[id]': { ad: 'Risk Kabulü', simge: ShieldCheck, aciklama: 'Birimin gerekçesi, görüş ve yönetici onayı' },
            '/risk/alerts/[id]': { ad: 'Uyarı Detayı', simge: AlertTriangle, aciklama: 'Limit aşımı, birimin yanıtı ve aksiyonlar' },
        },
        menu: [
            ortak('risk', 'Risk göstergeleri, limitler ve açık uyarılar', 'Uyarılarınız, aksiyonlarınız, izinleriniz ve özgeçmişiniz', [
                { href: '/risk/staff', ad: 'Ekip', simge: Users, aciklama: EKIP_ACIKLAMASI },
            ]),
            {
                ad: 'Risk İzleme',
                ogeler: [
                    { href: '/risk/liquidity', ad: 'Likidite ve Öz Kaynak', simge: Landmark, aciklama: 'Likidite pozisyonları, ortalamalar ve bilançolar' },
                    { href: '/risk/contracts', ad: 'Sözleşme Portföyü', simge: FileText, aciklama: 'Tasarruf finansman sözleşmeleri ve ödeme durumları' },
                    { href: '/risk/scenarios', ad: 'Senaryo Analizi', simge: Activity, aciklama: 'Göstergelerin farklı varsayımlarla alacağı değerler' },
                ],
            },
            {
                ad: 'Uyarı ve Aksiyonlar',
                ogeler: [
                    { href: '/risk/alerts', ad: 'Limit Aşımları ve Uyarılar', simge: AlertTriangle, aciklama: 'Limit aşımları ve birimlerin yanıtları' },
                    { href: '/risk/acceptances', ad: 'Risk Kabulleri', simge: ShieldCheck, aciklama: 'Birimlerin kabul edilmesini istediği riskler' },
                    { href: '/risk/actions', ad: 'Aksiyon Takibi', simge: CheckSquare, aciklama: 'Birimlerin aksiyonları, terminleri ve belgeleri' },
                ],
            },
        ],
    },
    sanction: {
        ad: 'MASAK Uyum',
        aciklama: 'Müşterileri yaptırım listelerinde tarayın, şüpheli işlemleri inceleyin.',
        simge: ScanLine,
        yetki: ['SANCTION:VIEW'],
        digerSayfalar: {
            '/sanction/logs': islemKayitlari('SANCTION:LOG_VIEW'),
            '/sanction/notifications': bildirimler(),
            ...ekipSayfalari('/sanction/staff', { matris: false }),
            '/sanction/cases/[id]': { ad: 'Şüpheli İşlem', simge: Siren, aciklama: 'İnceleme, karar ve MASAK bildirimi', yetki: ['SANCTION:CASE_WORK', 'SANCTION:CASE_DECIDE'] },
            '/sanction/reviews/[id]': { ad: 'Müşteri İncelemesi', simge: FileSearch, aciklama: 'Müşterinin bilgileri, bakılan kaynaklar ve sonuç' },
            '/sanction/lists/masak': { ad: 'MASAK Listesi', simge: ShieldAlert, aciklama: 'Malvarlığı dondurulan kişi ve kuruluşlar' },
            '/sanction/lists/un': { ad: 'BM Güvenlik Konseyi Listesi', simge: Globe, aciklama: 'Birleşmiş Milletler Güvenlik Konseyi yaptırım listesi' },
            '/sanction/lists/eu': { ad: 'Avrupa Birliği Listesi', simge: Globe, aciklama: 'Avrupa Birliği yaptırım listesi' },
            '/sanction/lists/ofac': { ad: 'OFAC Listesi', simge: Globe, aciklama: 'ABD Hazine Bakanlığı yaptırım listesi' },
            '/sanction/lists/custom': { ad: 'Kurum İçi Liste', simge: Shield, aciklama: 'Kurumun izlediği ya da çalışmadığı kişi ve kuruluşlar' },
        },
        menu: [
            ortak('sanction', 'Eşleşmeler, bekleyen kayıtlar ve listelerin durumu', 'Görevleriniz, izinleriniz, eğitimleriniz ve özgeçmişiniz', [
                { href: '/sanction/staff', ad: 'Ekip', simge: Users, aciklama: EKIP_ACIKLAMASI },
            ]),
            {
                ad: 'Tarama İşlemleri',
                ogeler: [
                    { href: '/sanction/scan', ad: 'Müşteri Tarama', simge: Search, aciklama: 'Kişi ve kuruluşların listelerde sorgulanması' },
                    { href: '/sanction/results', ad: 'Tarama Sonuçları', simge: AlertTriangle, aciklama: 'Müşterilerin yaptırım listeleriyle eşleşmeleri' },
                    { href: '/sanction/cases', ad: 'Şüpheli İşlemler', simge: Siren, aciklama: 'İnceleme, karar ve MASAK bildirimi', yetki: ['SANCTION:CASE_WORK', 'SANCTION:CASE_DECIDE'] },
                    { href: '/sanction/reviews', ad: 'Müşteri İncelemeleri', simge: FileSearch, aciklama: 'Müşterilerin risk puanı ve yüksek risklilerin incelenmesi' },
                    { href: '/sanction/lists', ad: 'Yaptırım Listeleri', simge: ListChecks, aciklama: 'Taramada kullanılan listeler ve kayıt sayıları' },
                    { href: '/sanction/history', ad: 'Tarama Geçmişi', simge: Clock, aciklama: 'Yapılan taramalar ve sorgular' },
                ],
            },
            {
                ad: 'Ayarlar',
                ogeler: [
                    { href: '/sanction/settings', ad: 'Uyum Kuralları', simge: SlidersHorizontal, aciklama: 'Tarama eşikleri, senaryolar, risk puanı ve bildirim süresi', yetki: ['SANCTION:PARAM_EDIT'] },
                ],
            },
        ],
    },
    settings: {
        ad: 'Ayarlar',
        aciklama: 'Kurum bilgilerini, modül kurallarını, rolleri ve kullanıcıları yönetin.',
        simge: Settings,
        yetki: ['ADMIN:PARAM_EDIT'],
        digerSayfalar: {
            '/settings': { ad: 'Ayarlar', simge: Settings, aciklama: 'Kurum, modül ve erişim ayarları' },
            '/settings/logs': islemKayitlari('ADMIN:LOG_VIEW'),
            '/settings/users/[id]': { ad: 'Kullanıcı', simge: UserCog, aciklama: 'Hesap bilgileri, rolleri ve yetkileri', yetki: ['ADMIN:USER_MANAGE'] },
            '/settings/roles/[id]': { ad: 'Rol', simge: Shield, aciklama: 'Rolün yetkileri ve kişileri', yetki: ['ADMIN:ROLE_MANAGE'] },
            '/settings/lists/[kod]': { ad: 'Liste', simge: List, aciklama: 'Listenin seçenekleri ve sırası', yetki: AYAR_SAHIPLERI },
            '/settings/emails/[kod]': { ad: 'Metin', simge: Mail, aciklama: 'E-posta ya da yazının metni ve görünüşü', yetki: METIN_SAHIPLERI },
            '/settings/workflows/[kod]': { ad: 'İş Akışı', simge: Workflow, aciklama: 'Aşamalar, onaylar, notlar ve hatırlatmalar', yetki: AKIS_YONETENLER },
            '/settings/access-requests/[id]': { ad: 'Yetki Talebi', simge: ShieldQuestion, aciklama: 'İstenen değişiklik ve onayları', yetki: YETKI_ONAYI },
        },
        menu: [
            {
                ad: 'Kurum',
                ogeler: [
                    { href: '/settings/institution', ad: 'Kurum Bilgileri', simge: Building2, aciklama: 'Kurumun ünvanı, logosu ve belgelerin biçimi', yetki: ['ADMIN:PARAM_EDIT'] },
                    { href: '/settings/organization', ad: 'Organizasyon Yapısı', simge: Network, aciklama: 'Kurumun müdürlük, birim, servis ve şubeleri', yetki: ['ADMIN:ORG_MANAGE'] },
                    { href: '/settings/titles', ad: 'Kadro ve Ünvanlar', simge: Briefcase, aciklama: 'Modüllerin ünvan listesi ve sırası', yetki: ['ADMIN:ORG_MANAGE'] },
                    { href: '/settings/holidays', ad: 'Resmî Tatiller', simge: CalendarDays, aciklama: 'Süre hesaplarında iş günü sayılmayan günler', yetki: ['ADMIN:PARAM_EDIT'] },
                ],
            },
            {
                ad: 'Modüller',
                ogeler: [
                    { href: '/settings/workflows', ad: 'İş Akışları', simge: Workflow, aciklama: 'Kayıtların aşamaları, ek onayları ve hatırlatmaları', yetki: AKIS_YONETENLER },
                    { href: '/settings/governance', ad: 'Denetim Kuralları', simge: ClipboardCheck, aciklama: 'Bağımsızlık, onaylar, bulgu süreleri ve denetim sıklığı', yetki: ['AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH'] },
                    { href: '/settings/lists', ad: 'Listeler', simge: List, aciklama: 'Formlardaki seçim listeleri ve seçenekleri', yetki: AYAR_SAHIPLERI },
                    { href: '/settings/emails', ad: 'E-postalar', simge: Mail, aciklama: 'E-posta ve yazı metinleri, gönderilen e-postalar', yetki: METIN_SAHIPLERI },
                    { href: '/settings/numbering', ad: 'Kayıt Numaraları', simge: Hash, aciklama: 'Kayıtlara verilen numaraların kısaltması ve biçimi', yetki: AYAR_SAHIPLERI },
                ],
            },
            {
                ad: 'Erişim',
                ogeler: [
                    { href: '/settings/users', ad: 'Kullanıcılar', simge: UserCog, aciklama: 'Hesaplar, rolleri ve giriş durumları', yetki: ['ADMIN:USER_MANAGE'] },
                    { href: '/settings/roles', ad: 'Roller', simge: Shield, aciklama: 'Rollerin yetkileri ve kişi sayıları', yetki: ['ADMIN:ROLE_MANAGE'] },
                    { href: '/settings/access-requests', ad: 'Yetki Talepleri', simge: ShieldQuestion, aciklama: 'Onay bekleyen ve sonuçlanan yetki değişiklikleri', yetki: YETKI_ONAYI },
                ],
            },
        ],
    },
    portal: {
        ad: 'Birim Portalı',
        aciklama: 'Biriminize iletilen bulgu, eksiklik ve risk uyarılarını yanıtlayın.',
        simge: Building2,
        yetki: ['AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND'],
        digerSayfalar: {
            '/portal/degerlendirme/[id]': { ad: 'Öz Değerlendirme Formu', simge: FileCheck, aciklama: 'Kontrollerinizin işleyişi ve kalan risk', yetki: ['CONTROL:UNIT_RESPOND'] },
            '/portal/risk-kabulleri/[id]': { ad: 'Risk Kabulü', simge: ShieldCheck, aciklama: 'Birimin gerekçesi, görüş ve yönetici onayı', yetki: ['AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND'] },
            '/portal/[kaynak]/[id]': { ad: 'Kayıt Detayı', simge: Inbox, aciklama: 'Tespit, yanıtınız, aksiyonlar ve belgeler' },
        },
        menu: [{
            ad: 'Birim Portalı',
            ogeler: [
                { href: '/portal', ad: 'Birime İletilenler', simge: Inbox, aciklama: 'Biriminize iletilen bulgu, eksiklik ve risk uyarıları', altYollar: ['/portal/TEFTIS', '/portal/KONTROL', '/portal/RISK'] },
                { href: '/portal/belge-talepleri', ad: 'Belge Talepleri', simge: FileText, aciklama: 'Denetim için biriminizden istenen belgeler', yetki: ['AUDIT:UNIT_RESPOND'] },
                { href: '/portal/risk-kabulleri', ad: 'Risk Kabulleri', simge: ShieldCheck, aciklama: 'İstediğiniz ve onayınızı bekleyen risk kabulleri', yetki: ['AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND'] },
                { href: '/portal/degerlendirme', ad: 'Öz Değerlendirme', simge: FileCheck, aciklama: 'Kontrollerinizi değerlendirmeniz istenen dönemler', yetki: ['CONTROL:UNIT_RESPOND'] },
                { href: '/portal/audits', ad: 'Birim Denetimleri', simge: ClipboardCheck, aciklama: 'Biriminizde yapılan denetimler', yetki: ['AUDIT:UNIT_RESPOND'] },
                { href: '/portal/profile', ad: 'Bilgilerim', simge: UserCircle, aciklama: 'İletişim bilgileriniz' },
            ],
        }],
    },
};

/** Yolun sayfa tanımı. Kayıt sayfası, köşeli ayraçlı bölüme gelen her değerle eşleşir. */
export function sayfaBul(yol: string): SayfaTanimi | undefined {
    const pathname = yol.split(/[?#]/)[0];
    const { menu, digerSayfalar } = MODULLER[modulBul(pathname)];
    const parcalar = pathname.split('/');
    return menu.flatMap(g => g.ogeler).find(o => o.href === pathname) ?? digerSayfalar[pathname] ?? Object.entries(digerSayfalar).find(([desen]) => {
        const d = desen.split('/');
        return desen.includes('[') && d.length === parcalar.length && d.every((p, i) => p.startsWith('[') || p === parcalar[i]);
    })?.[1];
}

/** Aynı konunun ayrı sayfalara bölünmüş sekmeleri. Sekme sayfanın adını taşır; ilk sayfa konunun adını taşıdığı için onun sekmesine ayrı ad verilir. */
const sekmeler = (ilkAd: string, ...yollar: string[]) => yollar.map((id, i) => {
    const sayfa = sayfaBul(id)!;
    return { id, label: i === 0 ? ilkAd : sayfa.ad, icon: sayfa.simge };
});
const ekipSekmeleri = (kok: string) => sekmeler('Kadro ve Özlük', kok, ...['calendar', 'timesheet', 'skills', 'training', 'independence'].map(a => `${kok}/${a}`).filter(y => sayfaBul(y)?.ad !== 'Personel Detayı'));
export const SAYFA_SEKMELERI = {
    bulgular: sekmeler('Tüm Bulgular', '/audit/findings', '/audit/conciliation', '/audit/follow-up'),
    denetimEkibi: ekipSekmeleri('/audit/staff'),
    kontrolEkibi: ekipSekmeleri('/control/staff'),
    riskEkibi: ekipSekmeleri('/risk/staff'),
    uyumEkibi: ekipSekmeleri('/sanction/staff'),
    yaptirimListeleri: sekmeler('Tüm Listeler', '/sanction/lists', ...['masak', 'un', 'eu', 'ofac', 'custom'].map(l => `/sanction/lists/${l}`)),
};

/** Etik Hat ayrı bir modül değildir ama ayarları ayrı yönetilir. */
export const ayarModulu = (m: ModulKodu | 'ethics') => (m === 'ethics' ? 'Etik Hat' : MODULLER[m].ad);

export function modulBul(pathname: string): ModulKodu {
    const kok = pathname.split('/')[1];
    return kok in MODULLER ? (kok as ModulKodu) : 'audit';
}

export type YetkiKontrolu = (...kodlar: YetkiKodu[]) => boolean;

/** Kullanıcının göreceği menü; açabileceği sayfa olmayan grup gösterilmez. */
export function gorunenMenu(modul: ModulKodu, yetkili: YetkiKontrolu): MenuGrubu[] {
    const { yetki, menu } = MODULLER[modul];
    return menu
        .map(g => ({ ...g, ogeler: g.ogeler.filter(o => yetkili(...(o.yetki ?? yetki))) }))
        .filter(g => g.ogeler.length > 0);
}

/** Yolun kendisi ya da alt sayfası mı? Modül kökü yalnızca birebir eşleşir. */
const eslesir = (yol: string, pathname: string) => pathname === yol || (yol.lastIndexOf('/') !== 0 && pathname.startsWith(`${yol}/`));

/** Sayfayı açmak için gereken yetkiler: menüdeki ya da diğer sayfalardaki en uzun eşleşme, yoksa modülün yetkisi. */
export function sayfaYetkisi(modul: ModulKodu, pathname: string): YetkiKodu[] {
    const { yetki, menu, digerSayfalar } = MODULLER[modul];
    const tanimlar: [string, YetkiKodu[]][] = [
        ...menu.flatMap(g => g.ogeler).flatMap(o => [o.href, ...(o.altYollar ?? [])].map((yol): [string, YetkiKodu[]] => [yol, o.yetki ?? yetki])),
        ...Object.entries(digerSayfalar).flatMap(([yol, s]): [string, YetkiKodu[]][] => (s.yetki ? [[yol, s.yetki]] : [])),
    ];
    return tanimlar.filter(([yol]) => eslesir(yol, pathname)).sort((a, b) => b[0].length - a[0].length)[0]?.[1] ?? yetki;
}

/** Kayıt sayfasının ve menüde yeri olmayan sayfanın bağlı olduğu sayfa. Menüden ya da sekmeden açılan sayfada geri düğmesi yoktur. */
export function ustSayfa(pathname: string): string | null {
    const ogeler = MODULLER[modulBul(pathname)].menu.flatMap(g => g.ogeler);
    if (!sayfaBul(pathname) || ogeler.some(o => o.href === pathname) || Object.values(SAYFA_SEKMELERI).some(s => s.some(({ id }) => id === pathname))) return null;
    const sahibi = ogeler.find(o => o.altYollar?.includes(pathname));
    if (sahibi) return sahibi.href;
    for (let yol = pathname; yol.lastIndexOf('/') > 0;) {
        yol = yol.slice(0, yol.lastIndexOf('/'));
        if (sayfaBul(yol)) return yol;
    }
    return ogeler[0]?.href ?? null;
}

/** Seçili öğe: açık sayfanın yoluyla en uzun eşleşen menü bağlantısı. Modül kökü yalnızca birebir eşleşir. */
export function seciliOge(menu: MenuGrubu[], pathname: string): string | null {
    let secili: string | null = null;
    let uzunluk = 0;
    for (const oge of menu.flatMap(g => g.ogeler)) {
        for (const yol of [oge.href, ...(oge.altYollar ?? [])]) {
            if (eslesir(yol, pathname) && yol.length > uzunluk) {
                secili = oge.href;
                uzunluk = yol.length;
            }
        }
    }
    return secili;
}

import {
    Activity, AlertCircle, AlertOctagon, AlertTriangle, Award, Briefcase, CalendarDays, Building2, Calendar, CheckSquare, ClipboardCheck, ClipboardList, Clock,
    FileBarChart, FileCheck, FileSearch, FileSignature, FileText, Gauge, Globe, Inbox, Landmark, Layers, LayoutDashboard, List, LucideIcon,
    Network, Search, Send, Shield, ShieldAlert, ShieldCheck, SlidersHorizontal, Target, UserCircle, Users,
} from 'lucide-react';
import type { YetkiKodu } from './permission-codes';

/**
 * Bütün modüllerin menüsü ve sayfalar arası sekmeleri burada tanımlanır.
 * Sayfa yetkisi de buradan okunur: ModuleShell, açılan sayfayı sayfaYetkisi() ile denetler.
 * Düzen: Genel → modülün kendi çalışma sırası → raporlama. Aynı iş her modülde aynı adı ve simgeyi taşır.
 */
export type ModulKodu = 'audit' | 'control' | 'risk' | 'sanction' | 'settings' | 'portal';

export interface MenuOgesi {
    href: string;
    ad: string;
    simge: LucideIcon;
    /** Menüde bu öğeyi seçili gösteren diğer yollar */
    altYollar?: string[];
    /** Sayılanlardan biri yeterlidir; verilmezse modülün yetkisi aranır */
    yetki?: YetkiKodu[];
}
export interface MenuGrubu { ad: string; ogeler: MenuOgesi[] }
export interface ModulTanimi {
    ad: string;
    /** Modülün sayfalarında, ayrıca yetki belirtilmedikçe aranan yetki */
    yetki: YetkiKodu[];
    menu: MenuGrubu[];
    /** Menüde olmayan ama modülün yetkisinden farklı yetki isteyen sayfalar */
    digerSayfalar?: Record<string, YetkiKodu[]>;
}

const BILGI_BANKASI: YetkiKodu[] = ['DOCUMENT:VIEW'];
const DENETIM_EKIBI: YetkiKodu[] = ['AUDIT:STAFF_MANAGE', 'AUDIT:FINDING_SUPERVISE'];
const ETIK: YetkiKodu[] = ['ETHICS:VIEW_ALL', 'ETHICS:VIEW_ASSIGNED'];

const ortak = (modul: ModulKodu, ek: MenuOgesi[] = [], anaPanel: Partial<MenuOgesi> = {}, profil: Partial<MenuOgesi> = {}): MenuGrubu => ({
    ad: 'Genel',
    ogeler: [
        { href: `/${modul}`, ad: 'Ana Panel', simge: LayoutDashboard, ...anaPanel },
        { href: `/${modul}/profile`, ad: 'Çalışma Alanım', simge: UserCircle, ...profil },
        ...ek,
    ],
});

export const MODULLER: Record<ModulKodu, ModulTanimi> = {
    audit: {
        ad: 'Teftiş',
        yetki: ['AUDIT:VIEW'],
        digerSayfalar: {
            '/audit/knowledge-base': BILGI_BANKASI,
            '/audit/logs': ['AUDIT:LOG_VIEW'],
            '/audit/trash': ['AUDIT:DELETE_APPROVE'],
            '/audit/staff/timesheet': ['AUDIT:STAFF_MANAGE'],
            '/audit/staff/independence': ['AUDIT:INDEPENDENCE_REVIEW'],
            '/audit/notifications': ['AUDIT:VIEW', ...ETIK],
        },
        menu: [
            ortak('audit', [
                { href: '/audit/executive', ad: 'Yönetici Paneli', simge: Target, yetki: ['AUDIT:EXECUTIVE_VIEW'] },
                { href: '/audit/staff', ad: 'Denetim Ekibi', simge: Users, yetki: DENETIM_EKIBI },
            ], {}, { yetki: ['AUDIT:VIEW', ...ETIK] }),
            {
                ad: 'Planlama',
                ogeler: [
                    { href: '/audit/universe', ad: 'Denetim Evreni', simge: Globe },
                    { href: '/audit/plan', ad: 'Denetim Planı', simge: Calendar },
                ],
            },
            {
                ad: 'Denetim İşlemleri',
                ogeler: [
                    { href: '/audit/audits', ad: 'Denetimler', simge: ClipboardCheck },
                    { href: '/audit/sampling', ad: 'Örnekleme', simge: Layers },
                    { href: '/audit/findings', ad: 'Bulgular ve Aksiyonlar', simge: AlertCircle, altYollar: ['/audit/conciliation', '/audit/follow-up'] },
                ],
            },
            {
                ad: 'Raporlama ve Kalite',
                ogeler: [
                    { href: '/audit/reports', ad: 'Raporlar', simge: FileBarChart },
                    { href: '/audit/official-reporting', ad: 'Resmi Raporlama', simge: ClipboardList },
                    { href: '/audit/quality', ad: 'Kalite Güvence', simge: ShieldCheck, yetki: ['AUDIT:QUALITY_MANAGE', 'AUDIT:FINDING_SUPERVISE'] },
                ],
            },
            {
                ad: 'Etik ve İhbar',
                ogeler: [
                    { href: '/audit/ethics', ad: 'Gelen Bildirimler', simge: Inbox, yetki: ETIK },
                    { href: '/audit/ethics/reports', ad: 'Etik Raporları', simge: FileBarChart, yetki: ['ETHICS:VIEW_ALL'] },
                    { href: '/audit/ethics/submit', ad: 'Bildirim Yap', simge: Send },
                ],
            },
        ],
    },
    control: {
        ad: 'İç Kontrol',
        yetki: ['CONTROL:VIEW'],
        digerSayfalar: { '/control/knowledge-base': BILGI_BANKASI, '/control/logs': ['CONTROL:LOG_VIEW'], '/control/trash': ['CONTROL:DELETE'] },
        menu: [
            ortak('control', [
                { href: '/control/executive', ad: 'Yönetici Paneli', simge: Target, yetki: ['CONTROL:DEFICIENCY_DECIDE'] },
                { href: '/control/staff', ad: 'İç Kontrol Ekibi', simge: Users, altYollar: ['/control/skills', '/control/training'] },
            ]),
            {
                ad: 'Kontrol İşlemleri',
                ogeler: [
                    { href: '/control/inventory', ad: 'Süreç ve Kontrol Envanteri', simge: Layers },
                    { href: '/control/rcsa', ad: 'Birim Öz Değerlendirmeleri', simge: FileCheck },
                    { href: '/control/testing', ad: 'Kontrol Testleri', simge: ClipboardCheck },
                ],
            },
            {
                ad: 'Eksiklik ve Aksiyonlar',
                ogeler: [
                    { href: '/control/deficiencies', ad: 'Eksiklik Takibi', simge: AlertOctagon },
                    { href: '/control/conciliation', ad: 'Tebliğ ve Mutabakat', simge: FileSignature },
                ],
            },
            { ad: 'Raporlama', ogeler: [{ href: '/control/reports', ad: 'Raporlar', simge: FileBarChart }] },
        ],
    },
    risk: {
        ad: 'Risk Yönetimi',
        yetki: ['RISK:VIEW'],
        digerSayfalar: { '/risk/knowledge-base': BILGI_BANKASI, '/risk/logs': ['RISK:LOG_VIEW'], '/risk/trash': ['RISK:DELETE'] },
        menu: [
            ortak('risk', [{ href: '/risk/staff', ad: 'Risk Ekibi', simge: Users }], { href: '/risk/cockpit', altYollar: ['/risk'] }),
            {
                ad: 'Risk İzleme',
                ogeler: [
                    { href: '/risk/inventory', ad: 'Risk Göstergeleri', simge: Gauge },
                    { href: '/risk/liquidity', ad: 'Likidite ve Öz Kaynak', simge: Landmark },
                    { href: '/risk/contracts', ad: 'Sözleşme ve Portföy Analizi', simge: FileText },
                    { href: '/risk/scenarios', ad: 'Senaryo ve Stres Testi', simge: Activity },
                ],
            },
            {
                ad: 'Uyarı ve Aksiyonlar',
                ogeler: [
                    { href: '/risk/alerts', ad: 'Limit Aşımları ve Uyarılar', simge: AlertTriangle },
                    { href: '/risk/actions', ad: 'Aksiyon Takibi', simge: CheckSquare },
                ],
            },
        ],
    },
    sanction: {
        ad: 'MASAK Uyum',
        yetki: ['SANCTION:VIEW'],
        digerSayfalar: { '/sanction/logs': ['SANCTION:LOG_VIEW'] },
        menu: [
            ortak('sanction'),
            {
                ad: 'Tarama İşlemleri',
                ogeler: [
                    { href: '/sanction/scan', ad: 'Müşteri Tarama', simge: Search },
                    { href: '/sanction/results', ad: 'Tarama Sonuçları', simge: AlertTriangle },
                    { href: '/sanction/edd', ad: 'Müşteri İncelemeleri', simge: FileSearch },
                    { href: '/sanction/history', ad: 'Tarama Geçmişi', simge: Clock },
                ],
            },
            {
                ad: 'Yaptırım Listeleri',
                ogeler: [
                    { href: '/sanction/lists/masak', ad: 'MASAK Listeleri', simge: ShieldAlert },
                    { href: '/sanction/lists/un', ad: 'BM Güvenlik Konseyi', simge: Globe },
                    { href: '/sanction/lists/eu', ad: 'Avrupa Birliği Listesi', simge: Globe },
                    { href: '/sanction/lists/ofac', ad: 'OFAC Listesi', simge: Globe },
                    { href: '/sanction/lists/custom', ad: 'Kurum İçi Liste', simge: Shield },
                ],
            },
            {
                ad: 'Raporlama ve Ayarlar',
                ogeler: [
                    { href: '/sanction/reports', ad: 'Raporlar', simge: FileBarChart },
                    { href: '/sanction/settings', ad: 'Tarama Ayarları', simge: SlidersHorizontal, yetki: ['SANCTION:PARAM_EDIT'] },
                ],
            },
        ],
    },
    settings: {
        ad: 'Ayarlar',
        yetki: ['ADMIN:PARAM_EDIT'],
        digerSayfalar: { '/settings/logs': ['ADMIN:LOG_VIEW'] },
        menu: [
            {
                ad: 'Kurum',
                ogeler: [
                    { href: '/settings/organization', ad: 'Organizasyon Yapısı', simge: Network, yetki: ['ADMIN:ORG_MANAGE'] },
                    { href: '/settings/titles', ad: 'Kadro ve Unvanlar', simge: Briefcase, yetki: ['ADMIN:ORG_MANAGE'] },
                    { href: '/settings/governance', ad: 'Kurum Parametreleri', simge: Building2, yetki: ['ADMIN:PARAM_EDIT', 'AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH'] },
                    { href: '/settings/holidays', ad: 'Resmî Tatiller', simge: CalendarDays, yetki: ['ADMIN:PARAM_EDIT'] },
                ],
            },
            {
                ad: 'Erişim',
                ogeler: [
                    { href: '/settings', ad: 'Roller ve Yetkiler', simge: Shield, yetki: ['ADMIN:ROLE_MANAGE', 'ADMIN:USER_MANAGE'] },
                ],
            },
        ],
    },
    portal: {
        ad: 'Birim Portalı',
        yetki: ['AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND', 'RISK:UNIT_RESPOND'],
        menu: [{
            ad: 'Birim Portalı',
            ogeler: [
                { href: '/portal', ad: 'Birime İletilenler', simge: Inbox, altYollar: ['/portal/TEFTIS', '/portal/KONTROL', '/portal/RISK'] },
                { href: '/portal/audits', ad: 'Birim Denetimleri', simge: ClipboardCheck, yetki: ['AUDIT:UNIT_RESPOND'] },
                { href: '/portal/profile', ad: 'Çalışma Alanım', simge: UserCircle },
            ],
        }],
    },
};

/** Aynı konunun ayrı sayfalara bölünmüş sekmeleri */
export const SAYFA_SEKMELERI = {
    bulgular: [
        { id: '/audit/findings', label: 'Tüm Bulgular', icon: List },
        { id: '/audit/conciliation', label: 'Tebliğ ve Mutabakat', icon: FileSignature },
        { id: '/audit/follow-up', label: 'Aksiyon Takibi', icon: Clock },
    ],
    denetimEkibi: ekipSekmeleri('/audit/staff', '/audit/staff/skills', '/audit/staff/cpe'),
    kontrolEkibi: ekipSekmeleri('/control/staff', '/control/skills', '/control/training'),
};

function ekipSekmeleri(kok: string, yetkinlik: string, egitim: string) {
    return [
        { id: kok, label: 'Kadro ve Özlük', icon: Users },
        { id: `${kok}/calendar`, label: 'Kapasite ve Takvim', icon: Calendar },
        { id: `${kok}/timesheet`, label: 'Efor ve Zaman İzleme', icon: Clock },
        { id: yetkinlik, label: 'Yetkinlik Matrisi', icon: Shield },
        { id: egitim, label: 'Mesleki Eğitim', icon: Award },
        { id: `${kok}/independence`, label: 'Bağımsızlık Beyanları', icon: ShieldCheck },
    ];
}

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
    const { yetki, menu, digerSayfalar = {} } = MODULLER[modul];
    const tanimlar: [string, YetkiKodu[]][] = [
        ...menu.flatMap(g => g.ogeler).flatMap(o => [o.href, ...(o.altYollar ?? [])].map((yol): [string, YetkiKodu[]] => [yol, o.yetki ?? yetki])),
        ...Object.entries(digerSayfalar),
    ];
    return tanimlar.filter(([yol]) => eslesir(yol, pathname)).sort((a, b) => b[0].length - a[0].length)[0]?.[1] ?? yetki;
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

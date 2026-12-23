import {
    Activity, AlertCircle, AlertOctagon, AlertTriangle, Award, Briefcase, Building2, Calendar, CheckSquare, ClipboardCheck, ClipboardList, Clock,
    FileBarChart, FileCheck, FileSearch, FileSignature, FileText, Gauge, Globe, Inbox, Landmark, Layers, LayoutDashboard, List, LucideIcon,
    Network, Search, Send, Shield, ShieldAlert, ShieldCheck, SlidersHorizontal, Target, UserCircle, Users,
} from 'lucide-react';
import { ROLES } from './auth-constants';

/**
 * Bütün modüllerin menüsü ve sayfalar arası sekmeleri burada tanımlanır.
 * Düzen: Genel → modülün kendi çalışma sırası → raporlama. Aynı iş her modülde aynı adı ve simgeyi taşır.
 */
export type ModulKodu = 'audit' | 'control' | 'risk' | 'sanction' | 'settings' | 'portal';

export interface MenuOgesi {
    href: string;
    ad: string;
    simge: LucideIcon;
    /** Menüde bu öğeyi seçili gösteren diğer yollar */
    altYollar?: string[];
    /** Verilmezse modülü gören herkes görür */
    roller?: string[];
}
export interface MenuGrubu { ad: string; ogeler: MenuOgesi[] }
export interface ModulTanimi {
    ad: string;
    roller: string[];
    /** Ayarlar ekranında tanımlanan özel roller modülü bu yetkiyle görür */
    yetkiModulu?: string;
    menu: MenuGrubu[];
}

const ortak = (modul: ModulKodu, ek: MenuOgesi[] = [], anaPanel: Partial<MenuOgesi> = {}): MenuGrubu => ({
    ad: 'Genel',
    ogeler: [
        { href: `/${modul}`, ad: 'Ana Panel', simge: LayoutDashboard, ...anaPanel },
        { href: `/${modul}/profile`, ad: 'Çalışma Alanım', simge: UserCircle },
        ...ek,
    ],
});

export const MODULLER: Record<ModulKodu, ModulTanimi> = {
    audit: {
        ad: 'Teftiş',
        roller: [...ROLES.AUDITOR_ALL, 'MUFETTIS', 'GOZETIM_SORUMLUSU', 'KURUL_BASKANI', 'EXECUTIVE'],
        yetkiModulu: 'AUDIT',
        menu: [
            ortak('audit', [
                { href: '/audit/executive', ad: 'Yönetici Paneli', simge: Target, roller: [...ROLES.DASHBOARD_MANAGER, 'KURUL_BASKANI', 'EXECUTIVE'] },
                { href: '/audit/staff', ad: 'Denetim Ekibi', simge: Users },
            ]),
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
                    { href: '/audit/quality', ad: 'Kalite Güvence', simge: ShieldCheck },
                ],
            },
            {
                ad: 'Etik ve İhbar',
                ogeler: [
                    { href: '/audit/ethics', ad: 'Gelen Bildirimler', simge: Inbox },
                    { href: '/audit/ethics/reports', ad: 'Etik Raporları', simge: FileBarChart },
                    { href: '/audit/ethics/submit', ad: 'Bildirim Yap', simge: Send },
                ],
            },
        ],
    },
    control: {
        ad: 'İç Kontrol',
        roller: [...ROLES.CONTROL_ALL, 'EXECUTIVE'],
        yetkiModulu: 'CONTROL',
        menu: [
            ortak('control', [
                { href: '/control/executive', ad: 'Yönetici Paneli', simge: Target, roller: [...ROLES.CONTROL_MANAGER, 'EXECUTIVE'] },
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
        roller: [...ROLES.RISK_ALL, 'EXECUTIVE'],
        yetkiModulu: 'RISK',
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
        roller: ROLES.SANCTION_ALL,
        yetkiModulu: 'SANCTION',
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
                    { href: '/sanction/settings', ad: 'Tarama Ayarları', simge: SlidersHorizontal },
                ],
            },
        ],
    },
    settings: {
        ad: 'Ayarlar',
        roller: [...ROLES.ADMIN, 'AUDIT_ADMIN', 'AUDIT_MANAGER'],
        menu: [
            {
                ad: 'Kurum',
                ogeler: [
                    { href: '/settings/organization', ad: 'Organizasyon Yapısı', simge: Network, roller: ROLES.ADMIN },
                    { href: '/settings/titles', ad: 'Kadro ve Unvanlar', simge: Briefcase, roller: ROLES.ADMIN },
                    { href: '/settings/governance', ad: 'Kurum Parametreleri', simge: Building2 },
                ],
            },
            { ad: 'Erişim', ogeler: [{ href: '/settings', ad: 'Roller ve Yetkiler', simge: Shield, roller: ROLES.ADMIN }] },
        ],
    },
    portal: {
        ad: 'Birim Portalı',
        roller: ROLES.UNIT,
        menu: [{
            ad: 'Birim Portalı',
            ogeler: [
                { href: '/portal', ad: 'Birime İletilenler', simge: Inbox, altYollar: ['/portal/TEFTIS', '/portal/KONTROL', '/portal/RISK'] },
                { href: '/portal/audits', ad: 'Birim Denetimleri', simge: ClipboardCheck },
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

type RolKontrolu = (rol: string) => boolean;
type YetkiKontrolu = (modul: string, islem: string) => boolean;
const gorur = (hasRole: RolKontrolu, roller?: string[]) => !roller || roller.some(hasRole);

/** Kullanıcının göreceği menü; modülü görmeye yetkisi yoksa boştur, öğesi kalmayan grup gösterilmez. */
export function gorunenMenu(modul: ModulKodu, hasRole: RolKontrolu, hasPermission: YetkiKontrolu): MenuGrubu[] {
    const { roller, yetkiModulu, menu } = MODULLER[modul];
    if (!gorur(hasRole, roller) && !(yetkiModulu && hasPermission(yetkiModulu, 'VIEW'))) return [];
    return menu
        .map(g => ({ ...g, ogeler: g.ogeler.filter(o => gorur(hasRole, o.roller)) }))
        .filter(g => g.ogeler.length > 0);
}

/** Seçili öğe: açık sayfanın yoluyla en uzun eşleşen menü bağlantısı. Modül kökü yalnızca birebir eşleşir. */
export function seciliOge(menu: MenuGrubu[], pathname: string): string | null {
    let secili: string | null = null;
    let uzunluk = 0;
    for (const oge of menu.flatMap(g => g.ogeler)) {
        for (const yol of [oge.href, ...(oge.altYollar ?? [])]) {
            const modulKoku = yol.lastIndexOf('/') === 0;
            if ((pathname === yol || (!modulKoku && pathname.startsWith(`${yol}/`))) && yol.length > uzunluk) {
                secili = oge.href;
                uzunluk = yol.length;
            }
        }
    }
    return secili;
}

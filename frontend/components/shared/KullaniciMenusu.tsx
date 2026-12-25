import { useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, ChevronDown, History, KeyRound, LogOut, LucideIcon, Moon, Siren, Sun, Trash2 } from 'lucide-react';
import { SifrePenceresi } from '@/components/shared/SifreBelirleme';
import SuphePenceresi from '@/components/shared/SuphePenceresi';
import { Avatar } from '@/components/ui/PersonCell';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import useOnClickOutside from '@/hooks/useOnClickOutside';
import { getPhotoUrl } from '@/lib/format-utils';
import { modulBul, MODULLER, sayfaBul, sayfaYetkisi } from '@/lib/navigation';

const SATIR = 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-primary/5 hover:text-primary';

/** Üst çubuktaki tek kullanıcı menüsü: modülün kayıtları, görünüm ve çıkış. Çalışma Alanım yan menüdedir. */
export default function KullaniciMenusu() {
    const pathname = usePathname() || '';
    const { user, logout, yetkili } = useAuth();
    const { isDark, toggleTheme } = useTheme();
    const [acik, setAcik] = useState(false);
    const [bildiriyor, setBildiriyor] = useState(false);
    const [sifre, setSifre] = useState(false);
    const kutu = useRef<HTMLDivElement>(null);
    useOnClickOutside(kutu, () => setAcik(false));
    if (!user) return null;

    const modul = modulBul(pathname);
    const sayfalar: [string, LucideIcon, string?][] = [['knowledge-base', BookOpen, 'sm:hidden'], ['logs', History], ['trash', Trash2]];
    const baglantilar = sayfalar.map(([sayfa, simge, gizli]) => ({ yol: `/${modul}/${sayfa}`, simge, gizli }))
        .flatMap(b => { const s = sayfaBul(b.yol); return s && (yetkili(...sayfaYetkisi(modul, b.yol)) || !sayfaYetkisi(modul, b.yol).length) ? [{ ...b, ad: s.ad }] : []; });
    const ad = user.displayName || user.username;
    const roller = user.roleNames?.join(', ') || 'Rol verilmemiş';

    const dugmeler: { ad: string; simge: LucideIcon; yap: () => void; ek?: string }[] = [
        { ad: 'Şüpheli İşlem Bildir', simge: Siren, yap: () => { setAcik(false); setBildiriyor(true); } },
        { ad: isDark ? 'Açık Görünüm' : 'Koyu Görünüm', simge: isDark ? Sun : Moon, yap: toggleTheme },
        ...(user.sirketHesabi ? [] : [{ ad: 'Şifre Değiştir', simge: KeyRound, yap: () => { setAcik(false); setSifre(true); } }]),
        { ad: 'Çıkış Yap', simge: LogOut, yap: logout, ek: 'hover:!bg-red-50 hover:!text-red-700' },
    ];

    return (
        <div className="relative" ref={kutu} onKeyDown={e => e.key === 'Escape' && setAcik(false)}>
            <button
                type="button" aria-haspopup="menu" aria-expanded={acik} aria-label="Kullanıcı menüsü" onClick={() => setAcik(!acik)}
                className={`flex items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-slate-50 ${acik ? 'bg-slate-50' : ''}`}
            >
                <Avatar ad={ad} foto={getPhotoUrl(user.photoUrl ?? undefined) || undefined} />
                <span className="hidden text-left md:block">
                    <span className="block text-sm font-semibold leading-tight text-slate-800">{ad}</span>
                    <span className="block max-w-[200px] truncate text-xs text-slate-500">{roller}</span>
                </span>
                <ChevronDown size={16} className={`hidden text-slate-400 transition-transform sm:block ${acik ? 'rotate-180' : ''}`} />
            </button>
            {acik && (
                <div role="menu" className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                    <div className="border-b border-slate-100 px-4 py-3 md:hidden">
                        <p className="text-sm font-semibold text-slate-900">{ad}</p>
                        <p className="text-xs text-slate-500">{roller}</p>
                    </div>
                    {baglantilar.length > 0 && <div className="space-y-0.5 p-2">
                        {baglantilar.map(({ yol, simge: Simge, ad: sayfaAdi, gizli }) => (
                            <Link key={yol} role="menuitem" href={yol} onClick={() => setAcik(false)} className={`${SATIR} ${gizli ?? ''}`}><Simge size={18} className="shrink-0" />{sayfaAdi}</Link>
                        ))}
                    </div>}
                    <div className="space-y-0.5 border-t border-slate-100 p-2">
                        {dugmeler.map(({ ad: islem, simge: Simge, yap, ek }) => (
                            <button key={islem} type="button" role="menuitem" onClick={yap} className={`${SATIR} ${ek ?? ''}`}><Simge size={18} className="shrink-0" />{islem}</button>
                        ))}
                    </div>
                </div>
            )}
            {sifre && <SifrePenceresi onClose={() => setSifre(false)} />}
            {bildiriyor && <SuphePenceresi onClose={() => setBildiriyor(false)} />}
        </div>
    );
}

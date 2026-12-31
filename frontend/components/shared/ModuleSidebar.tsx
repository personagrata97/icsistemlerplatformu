'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MenuGrubu, ModulKodu, MODULLER, seciliOge } from '@/lib/navigation';
import { useModulAdi } from '@/lib/birim-ekrani';
import Logo from '@/components/ui/Logo';

export default function ModuleSidebar({ modul, menu }: { modul: ModulKodu; menu: MenuGrubu[] }) {
    const { simge: ModulSimgesi } = MODULLER[modul];
    const modulAdi = useModulAdi(modul);
    const secili = seciliOge(menu, usePathname() || '');

    return (
        <aside className="sidebar flex flex-col h-screen overflow-hidden bg-white border-r shadow-sm z-50">
            <div className="h-[64px] flex items-center justify-center bg-slate-50 border-b border-slate-200 shrink-0">
                <Logo />
            </div>
            <div className="flex min-h-12 items-center gap-2.5 border-b border-slate-200 px-4 py-2 shrink-0">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-600"><ModulSimgesi size={16} /></span>
                <span className="line-clamp-2 text-sm font-bold leading-tight text-slate-900">{modulAdi}</span>
            </div>
            <nav aria-label="Modül menüsü" className="sidebar-content flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent hover:scrollbar-thumb-slate-300">
                <ul className="nav-links space-y-2 px-2 py-2">
                    {menu.map((grup, i) => (
                        <li key={grup.ad} className={i > 0 ? 'pt-1.5 border-t border-slate-100' : undefined}>
                            <div className="text-2xs font-bold text-slate-500 mb-1.5 px-2">{grup.ad}</div>
                            <ul className="space-y-1">
                                {grup.ogeler.map(({ href, ad, simge: Simge }) => (
                                    <li key={href} className="nav-item">
                                        <Link href={href} aria-current={secili === href ? 'page' : undefined} className={`nav-link ${secili === href ? 'active' : ''}`}>
                                            <Simge size={18} className="shrink-0" />
                                            <span>{ad}</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </li>
                    ))}
                </ul>
            </nav>
        </aside>
    );
}

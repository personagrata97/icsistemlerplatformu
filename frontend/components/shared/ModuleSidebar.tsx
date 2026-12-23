'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MenuGrubu, seciliOge } from '@/lib/navigation';

export default function ModuleSidebar({ menu }: { menu: MenuGrubu[] }) {
    const secili = seciliOge(menu, usePathname() || '');

    return (
        <aside className="sidebar flex flex-col h-screen overflow-hidden bg-white border-r shadow-sm z-50">
            <div className="h-[64px] flex items-center justify-center bg-gray-50 border-b border-gray-200 shrink-0">
                <img src="/logo.png" alt="Emlak Katılım" className="h-10 w-auto object-contain mix-blend-multiply" />
            </div>
            <nav aria-label="Modül menüsü" className="sidebar-content flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin scrollbar-thumb-gray-200 scrollbar-track-transparent hover:scrollbar-thumb-gray-300">
                <ul className="nav-links space-y-2 px-2 py-2">
                    {menu.map((grup, i) => (
                        <li key={grup.ad} className={i > 0 ? 'pt-1.5 border-t border-gray-100' : undefined}>
                            <div className="text-[11px] font-bold text-gray-400 mb-1.5 px-2">{grup.ad}</div>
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

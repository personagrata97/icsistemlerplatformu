'use client';

import { usePathname } from 'next/navigation';
import BeyanKontrolu from '@/components/audit/BeyanKontrolu';
import ModuleShell from '@/components/shared/ModuleShell';
import { AuditTitleProvider } from '@/context/AuditTitleContext';

export default function AuditLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname() || '';
    // Bildirim formu bütün çalışanlara açıktır, özgeçmiş ise yazdırma sayfasıdır; ikisi de çerçevesiz açılır.
    const cercevesiz = pathname.startsWith('/audit/ethics/submit') || pathname.endsWith('/ozgecmis');
    return (
        <AuditTitleProvider>
            {cercevesiz ? <div className="w-full min-h-screen">{children}</div> : <ModuleShell modul="audit"><BeyanKontrolu>{children}</BeyanKontrolu></ModuleShell>}
        </AuditTitleProvider>
    );
}

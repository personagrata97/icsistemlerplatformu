'use client';

import { usePathname } from 'next/navigation';
import BeyanKontrolu from '@/components/audit/BeyanKontrolu';
import ModuleShell from '@/components/shared/ModuleShell';

export default function AuditLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname() || '';
    // Özgeçmiş yazdırma sayfasıdır, çerçevesiz açılır.
    const cercevesiz = pathname.endsWith('/ozgecmis');
    return (
        cercevesiz ? <div className="w-full min-h-screen">{children}</div> : <ModuleShell modul="audit"><BeyanKontrolu>{children}</BeyanKontrolu></ModuleShell>
    );
}

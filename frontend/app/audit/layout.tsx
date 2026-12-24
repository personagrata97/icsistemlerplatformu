import BeyanKontrolu from '@/components/audit/BeyanKontrolu';
import ModuleShell from '@/components/shared/ModuleShell';

export default function AuditLayout({ children }: { children: React.ReactNode }) {
    return <ModuleShell modul="audit"><BeyanKontrolu>{children}</BeyanKontrolu></ModuleShell>;
}

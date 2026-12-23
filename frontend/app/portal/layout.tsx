import ModuleShell from '@/components/shared/ModuleShell';

export default function PortalLayout({ children }: { children: React.ReactNode }) {
    return <ModuleShell modul="portal">{children}</ModuleShell>;
}

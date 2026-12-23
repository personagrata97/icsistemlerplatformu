import ModuleShell from '@/components/shared/ModuleShell';

export default function ControlLayout({ children }: { children: React.ReactNode }) {
    return <ModuleShell modul="control">{children}</ModuleShell>;
}

import ModuleShell from '@/components/shared/ModuleShell';

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
    return <ModuleShell modul="settings">{children}</ModuleShell>;
}

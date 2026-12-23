import ModuleShell from '@/components/shared/ModuleShell';
import { SanctionTitleProvider } from '@/context/SanctionTitleContext';

export default function SanctionLayout({ children }: { children: React.ReactNode }) {
    return <SanctionTitleProvider><ModuleShell modul="sanction">{children}</ModuleShell></SanctionTitleProvider>;
}

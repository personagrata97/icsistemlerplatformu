import ModuleShell from '@/components/shared/ModuleShell';
import { RiskTitleProvider } from '@/context/RiskTitleContext';

export default function RiskLayout({ children }: { children: React.ReactNode }) {
    return <RiskTitleProvider><ModuleShell modul="risk">{children}</ModuleShell></RiskTitleProvider>;
}

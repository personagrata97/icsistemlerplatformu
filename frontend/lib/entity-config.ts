import { 
    Briefcase, FolderOpen, CheckCircle, AlertTriangle, 
    FileText, Activity, Users, LayoutDashboard,
    Calendar, PieChart, TrendingUp, Clock, BarChart3,
    Shield, Cpu, Database, Globe
} from 'lucide-react';

export type EntityType = 
    | 'AUDIT' 
    | 'FINDING' 
    | 'ACTION' 
    | 'RISK' 
    | 'HEATMAP'
    | 'TREND'
    | 'WORKPAPER' 
    | 'REPORT' 
    | 'ACTIVITY' 
    | 'DASHBOARD'
    | 'USER'
    | 'METRIC'
    | 'SKILL_RISK'
    | 'SKILL_IT'
    | 'SKILL_FINANCE'
    | 'SKILL_DATA'
    | 'SKILL_REPORT'
    | 'AUDIT_FINDING';

export interface EntityConfig {
    icon: any;
    label: string;
}

export const ENTITY_CONFIG: Record<EntityType, EntityConfig> = {
    AUDIT: { icon: Briefcase, label: 'Denetim' },
    FINDING: { icon: FolderOpen, label: 'Bulgu' },
    ACTION: { icon: Clock, label: 'Aksiyon' },
    RISK: { icon: AlertTriangle, label: 'Risk Derecesi' },
    HEATMAP: { icon: Activity, label: 'Risk Haritası' },
    TREND: { icon: TrendingUp, label: 'Eğilim' },
    WORKPAPER: { icon: FileText, label: 'Çalışma Kâğıdı' },
    REPORT: { icon: PieChart, label: 'Rapor' },
    ACTIVITY: { icon: Activity, label: 'Aktivite' },
    DASHBOARD: { icon: LayoutDashboard, label: 'Panel' },
    USER: { icon: Users, label: 'Kullanıcı' },
    METRIC: { icon: BarChart3, label: 'Gösterge' },
    SKILL_RISK: { icon: Shield, label: 'Risk Yönetimi' },
    SKILL_IT: { icon: Cpu, label: 'Bilgi Sistemleri' },
    SKILL_FINANCE: { icon: BarChart3, label: 'Finansal Denetim' },
    SKILL_DATA: { icon: Database, label: 'Veri Analitiği' },
    SKILL_REPORT: { icon: Globe, label: 'Raporlama' },
    AUDIT_FINDING: { icon: FolderOpen, label: 'Denetim Bulgusu' }
};

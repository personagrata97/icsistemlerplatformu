import React from 'react';
import { AlertCircle, CheckCircle2, FileText, Gavel, ShieldAlert, Users } from 'lucide-react';
import SectionCard from '@/components/ui/SectionCard';
import StatCard from '@/components/ui/StatCard';
import DagilimListesi from '@/components/shared/DagilimListesi';

interface EthicsStats {
    closedReports: number;
    overdueReports: number;
    disciplinaryCount?: number;
    convertedToReport?: number;
    referrals?: number;
    categoryBreakdown: { category: string; count: number }[];
    outcomeBreakdown?: { outcome: string; count: number }[];
}

/** Etik bildirimlerin sonuç ve konu dağılımı */
export default function EthicsDashboard({ stats }: { stats: EthicsStats }) {
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Geciken" value={stats.overdueReports} icon={<AlertCircle size={20} />} tone="danger" infoTooltip="İnceleme süresi dolmuş, kapatılmamış bildirimler" />
                <StatCard title="Disiplin Süreci" value={stats.disciplinaryCount || 0} icon={<Gavel size={20} />} />
                <StatCard title="Soruşturma ya da Bulguya Dönüşen" value={stats.convertedToReport || 0} icon={<FileText size={20} />} />
                <StatCard title="Birime Aktarılan" value={stats.referrals || 0} icon={<Users size={20} />} />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <SectionCard title="Kapanış Sonuçları" subtitle={`${stats.closedReports} kapatılmış bildirim`} icon={<CheckCircle2 size={16} />}>
                    <DagilimListesi satirlar={(stats.outcomeBreakdown ?? []).map(s => ({ ad: s.outcome, adet: s.count }))} bos="Kapatılmış bildirim yok" />
                </SectionCard>
                <SectionCard title="Konulara Göre Bildirimler" icon={<ShieldAlert size={16} />}>
                    <DagilimListesi satirlar={(stats.categoryBreakdown ?? []).map(k => ({ ad: k.category, adet: k.count }))} bos="Bildirim yok" />
                </SectionCard>
            </div>
        </div>
    );
}

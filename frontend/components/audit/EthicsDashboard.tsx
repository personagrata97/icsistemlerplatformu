import React from 'react';
import { AlertCircle, CheckCircle2, FileText, Gavel, ShieldAlert, Users } from 'lucide-react';
import SectionCard from '@/components/ui/SectionCard';
import StatCard from '@/components/ui/StatCard';
import DagilimListesi from '@/components/shared/DagilimListesi';

interface EthicsStats {
    closedReports: number;
    categoryBreakdown: { category: string; count: number }[];
    outcomeBreakdown?: { outcome: string; count: number }[];
}

/** Etik bildirimlerin sonuç ve konu dağılımı */
export default function EthicsDashboard({ stats, say, onAc }: {
    stats: EthicsStats;
    say: (alan: 'gecikme' | 'sonuc', degerler: string[]) => number;
    /** Bildirim listesini seçilen süzgeçle açar */
    onAc: (alan: 'gecikme' | 'sonuc', deger: string) => void;
}) {
    const kart = (alan: 'gecikme' | 'sonuc', deger: string) => ({ value: say(alan, [deger]), onClick: () => onAc(alan, deger) });
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Geciken" {...kart('gecikme', 'Geciken')} icon={<AlertCircle size={20} />} tone="danger" infoTooltip="İnceleme süresi dolmuş, kapatılmamış bildirimler" />
                <StatCard title="Disiplin Süreci" {...kart('sonuc', 'Disiplin Süreci')} icon={<Gavel size={20} />} />
                <StatCard title="Soruşturma ya da Bulgu" {...kart('sonuc', 'Soruşturma ya da Bulgu')} icon={<FileText size={20} />} />
                <StatCard title="Birime Aktarılan" {...kart('sonuc', 'Birime Aktarıldı')} icon={<Users size={20} />} />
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

import AuditActionCards from '@/components/audit/AuditActionCards';
import PanelListesi from '@/components/panel/PanelListesi';
import DashboardWidget from '@/components/ui/DashboardWidget';
import type { YoneticiPaneli } from '@/lib/panel';

export default function ExecutiveOverview({ panel }: { panel: YoneticiPaneli }) {
    return (
        <div className="space-y-6">
            <DashboardWidget widgetType="actions" variant="transparent"><AuditActionCards sayilar={panel.aksiyonlar} /></DashboardWidget>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <PanelListesi
                    tur="audits" baslik="Süren Denetimler" yol="/audit/audits?status=Devam%20Ediyor" kayitlar={panel.surenDenetimler} bos="Süren denetim yok"
                    satir={d => ({ id: d.id, href: `/audit/audits/${d.id}`, code: d.auditCode ?? undefined, title: d.title, subtitle: [d.birim, d.type].filter(Boolean).join(' · '), status: d.status })}
                />
                <PanelListesi
                    tur="findings" yol="/audit/findings" kayitlar={panel.sonBulgular} bos="Bulgu yok"
                    satir={b => ({ id: b.id, href: `/audit/findings/${b.id}`, code: b.code ?? undefined, title: b.title, subtitle: b.department ?? undefined, status: b.status })}
                />
            </div>
        </div>
    );
}

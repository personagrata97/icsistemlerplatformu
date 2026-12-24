import { useState } from 'react';
import DashboardListItem from '@/components/ui/DashboardListItem';
import DashboardWidget from '@/components/ui/DashboardWidget';
import EmptyState from '@/components/ui/EmptyState';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import type { DenetimPaneli, IsSekmesi } from '@/lib/panel';

const GOREV = {
    audit: { label: 'Denetimlerim', bos: 'Görevli olduğunuz süren denetim yok' },
    control: { label: 'Eksikliklerim', bos: 'İzlediğiniz açık eksiklik yok' },
    risk: { label: 'Aksiyonlarım', bos: 'İzlediğiniz açık aksiyon yok' },
    sanction: { label: 'Onaya Gönderdiklerim', bos: 'Onaya gönderdiğiniz bekleyen inceleme yok' },
};

/** Kullanıcının üzerindeki işler; en uzun bekleyen en üsttedir. */
export default function IslerimKarti({ isler, modul }: { isler: DenetimPaneli['isler']; modul: keyof typeof GOREV }) {
    const SEKMELER: { id: IsSekmesi; label: string; bos: string }[] = [
        { id: 'onay', label: 'Onayımı Bekleyenler', bos: 'Onayınızı bekleyen kayıt yok' },
        { id: 'calisma', label: 'Tamamlayacaklarım', bos: 'Düzeltmeniz ya da değerlendirmeniz beklenen kayıt yok' },
        { id: 'gorev', ...GOREV[modul] },
    ];
    const [secilen, setSecilen] = useState<IsSekmesi | null>(null);
    const sekme = SEKMELER.find(s => s.id === secilen) ?? SEKMELER.find(s => isler[s.id].toplam) ?? SEKMELER[0];
    const { toplam, kayitlar } = isler[sekme.id];
    return (
        <DashboardWidget widgetType="tasks" className="!h-auto">
            <SegmentedTabs tabs={SEKMELER.map(s => ({ id: s.id, label: s.label, count: isler[s.id].toplam }))} activeTab={sekme.id} onChange={id => setSecilen(id as IsSekmesi)} className="mb-3" />
            {kayitlar.length ? (
                <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
                    {kayitlar.map(k => <DashboardListItem key={`${k.tur}-${k.id}`} href={k.yol} code={k.kod ?? undefined} title={k.baslik} subtitle={[k.tur, k.aciklama].filter(Boolean).join(' · ')} status={k.durum} />)}
                </div>
            ) : <EmptyState variant="minimal" title={sekme.bos} className="!min-h-0" />}
            {toplam > kayitlar.length && <p className="mt-3 text-xs text-slate-500">En uzun süredir bekleyen {kayitlar.length} kayıt gösteriliyor, toplam {toplam}.</p>}
        </DashboardWidget>
    );
}

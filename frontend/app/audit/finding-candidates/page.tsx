'use client';

import { useState } from 'react';
import { CheckCircle2, FileText, Lightbulb, MinusCircle } from 'lucide-react';
import AdayPenceresi from '@/components/audit/AdayPenceresi';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { auditApi } from '@/lib/audit-api';
import { secenekler } from '@/lib/alanlar';
import { ADAY_DURUMU, ADAY_KAYNAGI, type BulguAdayi } from '@/lib/bulgu-adayi';

export default function BulguAdaylariPage() {
    const [acik, setAcik] = useState<BulguAdayi | null>(null);
    const liste = useSunucuListesi(
        ({ suzgec, ...i }) => auditApi.getFindingCandidates({ ...i, durum: suzgec.durum.join(','), kaynak: suzgec.kaynak.join(',') }),
        { ara: ['konu', 'kayitNo', 'birim'], sira: { sutun: 'tarih', yon: 'desc' }, suzgec: { durum: { secenekler: secenekler(ADAY_DURUMU), acilis: ['BEKLIYOR'] }, kaynak: { secenekler: secenekler(ADAY_KAYNAGI) } }, hata: 'Bulgu adayları okunamadı.' },
    );
    const { veri } = liste;
    const ozet = veri?.ozet;

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard title="Değerlendirme Bekleyenler" value={ozet?.bekleyen ?? '-'} icon={Lightbulb} tone="warning" infoTooltip="Limitini aşan risk göstergeleri ile önemi yüksek ya da süresi geçmiş kontrol eksiklikleri" {...liste.kart('durum', ['BEKLIYOR'])} />
                <StatCard title="Bulgu Açılanlar" value={ozet?.bulguAcilan ?? '-'} icon={FileText} {...liste.kart('durum', ['BULGU'])} />
                <StatCard title="Gerek Görülmeyenler" value={ozet?.gerekGorulmeyen ?? '-'} icon={MinusCircle} tone="neutral" {...liste.kart('durum', ['GEREK_GORULMEDI'])} />
            </div>

            <PageToolbar
            cubuk={liste.cubuk}
            />

            <DataTable<BulguAdayi>
                data={veri?.items ?? []}
                rowKey={a => `${a.kaynakTuru}-${a.kaynakId}`}
                onRowClick={setAcik}
                columns={[
                    {
                        key: 'baslik', header: 'Konu', grow: true, align: 'left', sortable: true, render: a => (
                            <div>
                                <div className="cell-title line-clamp-2">{a.baslik}</div>
                                <div className="cell-subtitle">{[ADAY_KAYNAGI[a.kaynakTuru], a.kod].filter(Boolean).join(' · ')}</div>
                            </div>
                        ),
                    },
                    { key: 'birim', header: 'Birim', width: '200px', align: 'left', sortable: true, render: a => a.birim ?? '-' },
                    { key: 'risk', header: 'Önem', width: '110px', type: 'risk', sortable: true },
                    { key: 'tarih', header: 'Tarih', width: '120px', type: 'date', sortable: true },
                    { key: 'durum', header: 'Durum', width: '190px', sortable: true, render: a => <StatusBadge value={ADAY_DURUMU[a.durum]} /> },
                    { key: 'actions', header: 'İşlemler', width: '130px', render: a => <TableActions items={[{ islem: a.durum === 'BEKLIYOR' ? 'degerlendir' : 'incele', onClick: () => setAcik(a) }]} /> },
                ]}
                emptyIcon={CheckCircle2}
                emptyTitle="Bulgu adayı yok"
                emptyDescription="Bir risk göstergesi limitini aştığında ya da önemli bir kontrol eksikliği açıldığında burada listelenir."
                {...liste.tablo} totalItems={veri?.total ?? 0}
            />

            {acik && <AdayPenceresi aday={acik} onClose={() => setAcik(null)} onSaved={liste.yenile} />}
        </div>
    );
}

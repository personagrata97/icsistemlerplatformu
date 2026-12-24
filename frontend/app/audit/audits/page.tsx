'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FileText, Calendar, CheckCircle, Activity } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import DataTable from '@/components/ui/DataTable';
import OverflowTooltip from '@/components/ui/OverflowTooltip';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import TableActions from '@/components/ui/TableActions';
import CreateAuditModal from '@/components/audit/CreateAuditModal';
import { useToast } from '@/components/Toast';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { secenekler } from '@/lib/alanlar';
import { auditApi, type AuditStaff } from '@/lib/audit-api';
import { formatDate, getAuditCode } from '@/lib/audit-utils';
import { DENETIM, DENETIM_ETKIN } from '@/lib/denetim-durumu';
import { DENETIM_TURLERI } from '@/lib/denetim-turleri';
import { getUserErrorMessage } from '@/lib/error-utils';

const SUZULEN_DURUMLAR = [DENETIM.TASLAK, ...DENETIM_ETKIN, DENETIM.TAMAMLANDI, DENETIM.IPTAL, DENETIM.SILME_ONAYINDA];
const tarihAraligi = (d: any) => [d.plannedStartDate, d.plannedEndDate].filter(Boolean).map(t => formatDate(t)).join(' - ') || '-';

export default function AuditsPage() {
    const router = useRouter();
    const { showToast } = useToast();
    const baglantidanDurum = useSearchParams().get('status');
    const [personel, setPersonel] = useState<AuditStaff[]>([]);
    const [yeniAcik, setYeniAcik] = useState(false);
    const liste = useSunucuListesi(
        ({ suzgec, ara, ...i }): Promise<{ items: any[]; total: number; durumSayilari: Record<string, number> }> => auditApi.getAudits({ ...i, search: ara, type: suzgec.denetimTuru.join(','), status: suzgec.durum.join(','), kisi: suzgec.gorevli.join(',') }),
        {
            ara: ['denetimNo', 'baslik', 'birim'], sira: { sutun: 'created_at', yon: 'desc' }, sayfaBoyu: 10, hata: 'Denetimler okunamadı.',
            suzgec: { denetimTuru: { secenekler: secenekler(DENETIM_TURLERI) }, durum: { secenekler: secenekler(SUZULEN_DURUMLAR), acilis: baglantidanDurum?.split(',') }, gorevli: { secenekler: personel.map(s => ({ value: s.id, label: s.name })) } },
        },
    );
    const { suz } = liste;
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { if (baglantidanDurum) suz('durum', baglantidanDurum.split(',')); }, [baglantidanDurum]);
    useEffect(() => {
        auditApi.getStaff({ pageSize: 500 })
            .then((d: any) => setPersonel(d?.items ?? (Array.isArray(d) ? d : [])))
            .catch(e => showToast(getUserErrorMessage(e, 'Personel listesi okunamadı.'), 'error'));
    }, [showToast]);

    const disaAktar = async () => {
        try {
            const { items } = await liste.tumunuOku();
            auditApi.exportToExcel(items.map((d: any) => ({
                'Denetim No': getAuditCode(d), Başlık: d.title, Tür: d.type, Birim: d.department || '-', 'Planlanan Tarih': tarihAraligi(d),
                'Gözetim Sorumlusu': d.supervisor || '-', 'Denetim Ekibi': d.team.map((u: any) => u.name).join(', ') || '-', İlerleme: `%${d.progress ?? 0}`, Durum: d.status,
            })), 'Denetimler');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Liste indirilemedi.'), 'error');
        }
    };

    const sayilar = liste.veri?.durumSayilari ?? {};
    const sayi = (...d: string[]) => d.reduce((t, x) => t + (sayilar[x] ?? 0), 0);
    const kartlar = [
        { ad: 'Toplam Denetim', deger: sayi(...Object.keys(sayilar)), simge: <FileText size={20} />, ton: 'info', durum: null },
        { ad: 'Planlandı', deger: sayi(DENETIM.PLANLANDI), simge: <Calendar size={20} />, ton: 'neutral', durum: DENETIM.PLANLANDI },
        { ad: 'Devam Ediyor', deger: sayi(DENETIM.SAHADA), simge: <Activity size={20} />, ton: 'info', durum: DENETIM.SAHADA },
        { ad: 'Tamamlandı', deger: sayi(DENETIM.TAMAMLANDI), simge: <CheckCircle size={20} />, ton: 'success', durum: DENETIM.TAMAMLANDI },
    ] as const;

    return (
        <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {kartlar.map(k => <StatCard key={k.ad} title={k.ad} value={k.deger} icon={k.simge} tone={k.ton} {...liste.kart('durum', k.durum ? [k.durum] : [])} />)}
            </div>

            <PageToolbar
                cubuk={liste.cubuk}
                showAddButton
                addYetki="AUDIT:CREATE"
                onAddClick={() => setYeniAcik(true)}
                addButtonText="Yeni Denetim"
                showExportButton
                onExportClick={disaAktar}
            />

            <DataTable
                columns={[
                    { key: 'auditCode', header: 'Denetim No', type: 'code', sortable: true, width: '130px' },
                    {
                        key: 'title', header: 'Denetim', sortable: true, grow: true, align: 'left',
                        render: (d: any) => (
                            <div className="flex flex-col items-start text-left w-full min-w-0">
                                <OverflowTooltip content={d.title} className="cell-title max-w-full min-w-0">{d.title}</OverflowTooltip>
                                <div className="cell-subtitle flex items-center gap-2 mt-1">
                                    <span>{[d.type, d.department].filter(Boolean).join(' · ')}</span>
                                    {d.linkedEthicsReportId && <Badge variant="info" size="sm">Etik Bildirimi</Badge>}
                                </div>
                            </div>
                        ),
                    },
                    { key: 'plannedStartDate', header: 'Planlanan Tarih', sortable: true, width: '190px', render: (d: any) => tarihAraligi(d) === '-' ? '-' : <span className="cell-date">{tarihAraligi(d)}</span> },
                    { key: 'supervisor', header: 'Gözetim Sorumlusu', width: '170px', render: (d: any) => d.supervisor || '-' },
                    { key: 'status', header: 'Durum', type: 'status', sortable: true, width: '170px' },
                    {
                        key: 'actions', header: 'İşlemler', width: '120px', align: 'center',
                        render: (d: any) => <TableActions items={[{ islem: 'incele', onClick: () => router.push(`/audit/audits/${d.id}`) }]} />,
                    },
                ]}
                data={liste.veri?.items ?? []}
                rowKey="id"
                onRowClick={(d: any) => router.push(`/audit/audits/${d.id}`)}
                {...liste.tablo} totalItems={liste.veri?.total ?? 0} itemUnit="denetim"
            />

            <CreateAuditModal isOpen={yeniAcik} onClose={() => setYeniAcik(false)} onSuccess={liste.yenile} />
        </>
    );
}

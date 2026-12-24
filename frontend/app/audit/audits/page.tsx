'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FileText, Calendar, CheckCircle, Activity } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import OverflowTooltip from '@/components/ui/OverflowTooltip';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import TableActions from '@/components/ui/TableActions';
import CreateAuditModal from '@/components/audit/CreateAuditModal';
import { useToast } from '@/components/Toast';
import { auditApi, type AuditStaff } from '@/lib/audit-api';
import { formatDate, getAuditCode } from '@/lib/audit-utils';
import { DENETIM, DENETIM_ETKIN } from '@/lib/denetim-durumu';
import { DENETIM_TURLERI } from '@/lib/denetim-turleri';
import { getUserErrorMessage } from '@/lib/error-utils';

const SAYFA = 10;
const SUZULEN_DURUMLAR = [DENETIM.TASLAK, ...DENETIM_ETKIN, DENETIM.TAMAMLANDI, DENETIM.IPTAL, DENETIM.SILME_ONAYINDA];
const tarihAraligi = (d: any) => [d.plannedStartDate, d.plannedEndDate].filter(Boolean).map(t => formatDate(t)).join(' - ') || '-';
const secenek = (deger: string) => ({ value: deger, label: deger });

export default function AuditsPage() {
    const router = useRouter();
    const { showToast } = useToast();
    const baglantidanDurum = useSearchParams().get('status');
    const [liste, setListe] = useState<{ items: any[]; total: number; durumSayilari: Record<string, number> }>({ items: [], total: 0, durumSayilari: {} });
    const [yukleniyor, setYukleniyor] = useState(true);
    const [personel, setPersonel] = useState<AuditStaff[]>([]);
    const [yeniAcik, setYeniAcik] = useState(false);
    const [arama, setArama] = useState('');
    const [aranan, setAranan] = useState('');
    const [turler, setTurler] = useState<string[]>([]);
    const [durumlar, setDurumlar] = useState<string[]>(baglantidanDurum?.split(',') ?? []);
    const [kisiler, setKisiler] = useState<string[]>([]);
    const [siralama, setSiralama] = useState<{ alan: string; yon: 'asc' | 'desc' } | null>(null);
    const [sayfa, setSayfa] = useState(1);

    useEffect(() => { if (baglantidanDurum) setDurumlar(baglantidanDurum.split(',')); }, [baglantidanDurum]);
    useEffect(() => {
        const bekle = setTimeout(() => setAranan(arama.trim()), 300);
        return () => clearTimeout(bekle);
    }, [arama]);
    useEffect(() => { setSayfa(1); }, [aranan, turler, durumlar, kisiler]);
    useEffect(() => {
        auditApi.getStaff({ pageSize: 500 })
            .then((d: any) => setPersonel(d?.items ?? (Array.isArray(d) ? d : [])))
            .catch(e => showToast(getUserErrorMessage(e, 'Personel listesi okunamadı.'), 'error'));
    }, [showToast]);

    const oku = useCallback((ek: Record<string, unknown>) => auditApi.getAudits({
        search: aranan, type: turler.join(','), status: durumlar.join(','), kisi: kisiler.join(','), sortBy: siralama?.alan, sortDir: siralama?.yon, ...ek,
    }), [aranan, turler, durumlar, kisiler, siralama]);

    const yukle = useCallback(async () => {
        setYukleniyor(true);
        try {
            setListe(await oku({ page: sayfa, pageSize: SAYFA }));
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Denetimler okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [oku, sayfa, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const temizle = () => { setArama(''); setTurler([]); setDurumlar([]); setKisiler([]); };

    const disaAktar = async () => {
        try {
            const { items } = await oku({ page: 1, pageSize: 1000 });
            auditApi.exportToExcel(items.map((d: any) => ({
                'Denetim No': getAuditCode(d), Başlık: d.title, Tür: d.type, Birim: d.department || '-', 'Planlanan Tarih': tarihAraligi(d),
                'Gözetim Sorumlusu': d.supervisor || '-', 'Denetim Ekibi': d.team.map((u: any) => u.name).join(', ') || '-', İlerleme: `%${d.progress ?? 0}`, Durum: d.status,
            })), 'Denetimler');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Liste indirilemedi.'), 'error');
        }
    };

    const sayi = (...d: string[]) => d.reduce((t, x) => t + (liste.durumSayilari[x] ?? 0), 0);
    const kartlar = [
        { ad: 'Toplam Denetim', deger: sayi(...Object.keys(liste.durumSayilari)), simge: <FileText size={20} />, ton: 'total', durum: null },
        { ad: 'Planlandı', deger: sayi(DENETIM.PLANLANDI), simge: <Calendar size={20} />, ton: 'planned', durum: DENETIM.PLANLANDI },
        { ad: 'Devam Ediyor', deger: sayi(DENETIM.SAHADA), simge: <Activity size={20} />, ton: 'warning', durum: DENETIM.SAHADA },
        { ad: 'Tamamlandı', deger: sayi(DENETIM.TAMAMLANDI), simge: <CheckCircle size={20} />, ton: 'success', durum: DENETIM.TAMAMLANDI },
    ] as const;

    return (
        <>
            <PageHeader title="Denetimler" subtitle="Planlanan, yürüyen ve tamamlanan denetimler" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {kartlar.map(k => {
                    const secili = k.durum ? durumlar.length === 1 && durumlar[0] === k.durum : durumlar.length === 0;
                    return (
                        <StatCard
                            key={k.ad} title={k.ad} value={k.deger} icon={k.simge} tone={k.ton} active={secili}
                            onClick={() => setDurumlar(k.durum && !secili ? [k.durum] : [])}
                        />
                    );
                })}
            </div>

            <PageToolbar
                searchPlaceholder="Denetim no, başlık ya da birim ara..."
                searchValue={arama}
                onSearchChange={setArama}
                onRefresh={yukle}
                showAddButton
                addYetki="AUDIT:CREATE"
                onAddClick={() => setYeniAcik(true)}
                addButtonText="Yeni Denetim"
                showExportButton
                onExportClick={disaAktar}
                filters={
                    <DataFilterPanel
                        data={liste.items}
                        onClear={temizle}
                        fields={[
                            { id: 'type', label: 'Denetim Türü', accessor: 'type', value: turler, onChange: setTurler, staticOptions: DENETIM_TURLERI.map(secenek) },
                            { id: 'status', label: 'Durum', accessor: 'status', value: durumlar, onChange: setDurumlar, staticOptions: SUZULEN_DURUMLAR.map(secenek) },
                            { id: 'kisi', label: 'Görevli', accessor: 'supervisorId', value: kisiler, onChange: setKisiler, showSearch: true, staticOptions: personel.map(s => ({ value: s.id, label: s.name })) },
                        ]}
                    />
                }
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
                data={liste.items}
                loading={yukleniyor}
                rowKey="id"
                onRowClick={(d: any) => router.push(`/audit/audits/${d.id}`)}
                paginated
                manualPagination
                currentPage={sayfa}
                totalItems={liste.total}
                onPageChange={setSayfa}
                itemsPerPage={SAYFA}
                itemUnit="denetim"
                searchTerm={arama}
                onClearFilters={temizle}
                sortColumn={siralama?.alan}
                sortDirection={siralama?.yon}
                onSort={alan => setSiralama(s => ({ alan, yon: s?.alan === alan && s.yon === 'asc' ? 'desc' : 'asc' }))}
            />

            <CreateAuditModal isOpen={yeniAcik} onClose={() => setYeniAcik(false)} onSuccess={yukle} />
        </>
    );
}

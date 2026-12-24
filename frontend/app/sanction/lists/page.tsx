'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ListChecks } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import DataTable from '@/components/ui/DataTable';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { sanctionApi } from '@/lib/sanction-api';

interface Liste { id: string; kod: string; ad: string; kaynak: string | null; kayitSayisi: number; sonGuncelleme: string | null }

const KURUM_ICI = 'INTERNAL_BLACK_LIST';
const SAYFA: Record<string, string> = { MASAK_6415_7262: 'masak', OFAC_SDN: 'ofac', UN_SECURITY_COUNCIL: 'un', EU_CONSOLIDATED: 'eu', [KURUM_ICI]: 'custom' };

export default function YaptirimListeleri() {
    const router = useRouter();
    const { showToast } = useToast();
    const [listeler, setListeler] = useState<Liste[]>([]);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [arama, setArama] = useState('');

    const yenile = useCallback(async () => {
        setYukleniyor(true);
        try {
            setListeler(await sanctionApi.getLists());
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Yaptırım listeleri okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [showToast]);
    useEffect(() => { yenile(); }, [yenile]);

    const ac = (l: Liste) => { if (SAYFA[l.kod]) router.push(`/sanction/lists/${SAYFA[l.kod]}`); };
    const bos = listeler.filter(l => l.kayitSayisi === 0 && l.kod !== KURUM_ICI);
    const q = arama.trim().toLocaleLowerCase('tr-TR');

    return (
        <div className="space-y-6">
            <PageHeader title="Yaptırım Listeleri" subtitle="Taramada kullanılan listeler ve kayıt sayıları" />
            {bos.length > 0 && (
                <Alert variant="error" title="Yüklenmemiş liste var" description={`Taramalar şu listeleri kapsamıyor: ${bos.map(l => l.ad).join(', ')}.`} />
            )}
            <PageToolbar searchPlaceholder="Liste adı ara..." searchValue={arama} onSearchChange={setArama} onRefresh={yenile} />
            <DataTable<Liste>
                data={listeler.filter(l => l.ad.toLocaleLowerCase('tr-TR').includes(q))} rowKey="id" loading={yukleniyor} onRowClick={ac}
                columns={[
                    { key: 'ad', header: 'Liste', grow: true, align: 'left', sortable: true, render: l => <span className="text-sm font-semibold text-slate-900">{l.ad}</span> },
                    { key: 'kaynak', header: 'Kaynak', width: '220px', align: 'left', render: l => <span className="whitespace-nowrap text-sm text-slate-600">{l.kaynak || '-'}</span> },
                    { key: 'kayitSayisi', header: 'Kayıt Sayısı', width: '140px', align: 'right', sortable: true, render: l => <span className={`text-sm tabular-nums ${l.kayitSayisi || l.kod === KURUM_ICI ? 'text-slate-700' : 'font-semibold text-red-700'}`}>{l.kayitSayisi.toLocaleString('tr-TR')}</span> },
                    { key: 'sonGuncelleme', header: 'Son Güncelleme', width: '160px', sortable: true, render: l => <span className="text-sm tabular-nums text-slate-600">{formatDate(l.sonGuncelleme)}</span> },
                    { key: 'actions', header: 'İşlemler', width: '90px', render: l => <TableActions items={[{ islem: 'incele', onClick: () => ac(l) }]} /> },
                ]}
                searchTerm={arama} onClearFilters={() => setArama('')} hasActiveFilters={q !== ''}
                emptyIcon={ListChecks} emptyTitle="Liste tanımlı değil"
            />
        </div>
    );
}

'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ListChecks, Upload } from 'lucide-react';
import { useToast } from '@/components/Toast';
import ListeGecmisiPenceresi from '@/components/sanction/ListeGecmisiPenceresi';
import ListeYuklemePenceresi from '@/components/sanction/ListeYuklemePenceresi';
import PageTabs from '@/components/shared/PageTabs';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { sanctionApi } from '@/lib/sanction-api';
import { KURUM_ICI_LISTE, LISTE_DURUMU, type YaptirimListesi } from '@/lib/yaptirim';

const SAYFA: Record<string, string> = { MASAK_6415_7262: 'masak', OFAC_SDN: 'ofac', UN_SECURITY_COUNCIL: 'un', EU_CONSOLIDATED: 'eu', [KURUM_ICI_LISTE]: 'custom' };

export default function YaptirimListeleri() {
    const router = useRouter();
    const { showToast } = useToast();
    const [listeler, setListeler] = useState<YaptirimListesi[]>([]);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [arama, setArama] = useState('');
    const [yukleme, setYukleme] = useState(false);
    const [gecmis, setGecmis] = useState<YaptirimListesi | null>(null);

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

    const ac = (l: YaptirimListesi) => { if (SAYFA[l.kod]) router.push(`/sanction/lists/${SAYFA[l.kod]}`); };
    const bos = listeler.filter(l => l.durum === 'YUKLENMEDI');
    const q = arama.trim().toLocaleLowerCase('tr-TR');

    return (
        <div className="space-y-6">
            <PageTabs sekmeler="yaptirimListeleri" />
            {bos.length > 0 && (
                <Alert variant="error" title="Yüklenmemiş liste var" description={`Taramalar şu listeleri kapsamıyor: ${bos.map(l => l.ad).join(', ')}.`} />
            )}
            <PageToolbar searchPlaceholder="Liste adı ara..." searchValue={arama} onSearchChange={setArama} onRefresh={yenile} rightActions={<Button yetki="SANCTION:LIST_UPDATE" leftIcon={<Upload size={16} />} onClick={() => setYukleme(true)}>Liste Yükle</Button>} />
            <DataTable<YaptirimListesi>
                data={listeler.filter(l => l.ad.toLocaleLowerCase('tr-TR').includes(q))} rowKey="id" loading={yukleniyor} onRowClick={ac}
                columns={[
                    { key: 'ad', header: 'Liste', grow: true, align: 'left', sortable: true, render: l => <span className="text-sm font-semibold text-slate-900">{l.ad}</span> },
                    { key: 'kaynak', header: 'Kaynak', width: '220px', align: 'left', render: l => <span className="whitespace-nowrap text-sm text-slate-600">{l.kaynak || '-'}</span> },
                    { key: 'kayitSayisi', header: 'Kayıt Sayısı', width: '140px', align: 'right', sortable: true, render: l => <span className="text-sm tabular-nums text-slate-700">{l.kayitSayisi.toLocaleString('tr-TR')}</span> },
                    { key: 'sonGuncelleme', header: 'Son Güncelleme', width: '160px', sortable: true, render: l => <span className="text-sm tabular-nums text-slate-600">{formatDate(l.sonGuncelleme)}</span> },
                    { key: 'durum', header: 'Durum', width: '130px', sortable: true, render: l => <StatusBadge value={LISTE_DURUMU[l.durum]} /> },
                    { key: 'actions', header: 'İşlemler', width: '90px', render: l => <TableActions items={[{ islem: 'incele', onClick: () => ac(l) }, { islem: 'gecmis', hidden: !l.resmi, onClick: () => setGecmis(l) }]} /> },
                ]}
                searchTerm={arama} onClearFilters={() => setArama('')} hasActiveFilters={q !== ''}
                emptyIcon={ListChecks} emptyTitle="Liste tanımlı değil"
            />
            {yukleme && <ListeYuklemePenceresi onClose={() => setYukleme(false)} onYuklendi={yenile} />}
            {gecmis && <ListeGecmisiPenceresi liste={gecmis} onClose={() => setGecmis(null)} />}
        </div>
    );
}

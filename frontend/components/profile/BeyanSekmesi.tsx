import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Scale } from 'lucide-react';
import BeyanAyrintisi from '@/components/audit/beyan/BeyanAyrintisi';
import BeyanPenceresi from '@/components/audit/beyan/BeyanPenceresi';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import EmptyState from '@/components/ui/EmptyState';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import LoadingState from '@/components/ui/LoadingState';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { BEYAN, beyanApi, beyanKapsami, type Beyanim, type Beyanlarim } from '@/lib/beyan-api';
import { getUserErrorMessage } from '@/lib/error-utils';

/** Kişinin verdiği beyanlar. Yıllık beyan burada, denetim öncesi beyan denetimin kendi sayfasında verilir. */
export default function BeyanSekmesi() {
    const [benim, setBenim] = useState<Beyanlarim | null>(null);
    const [hata, setHata] = useState('');
    const [secili, setSecili] = useState<Beyanim | null>(null);
    const [yeni, setYeni] = useState<{ denetim?: { id: string; ad: string }; yenileme: boolean } | null>(null);
    const yukle = useCallback(() => beyanApi.benim().then(b => { setBenim(b); setHata(''); }).catch(e => setHata(getUserErrorMessage(e, 'Beyanlarınız okunamadı.'))), []);
    useEffect(() => { yukle(); }, [yukle]);

    if (!benim) return hata ? <EmptyState variant="error" icon={AlertTriangle} title={hata} action={{ label: 'Yeniden Dene', onClick: yukle }} /> : <LoadingState message="Yükleniyor..." />;
    const yillik = benim.beyanlar.find(b => !b.audit && b.yenilenebilir);

    return (
        <div className="space-y-6">
            {benim.verebilir && !yillik && (
                <Alert
                    variant="warning" title={`${benim.yil} yılı bağımsızlık beyanınızı vermediniz`} description={benim.gerekli ? 'Denetim kayıtlarını beyanınızı verince görebilirsiniz.' : undefined}
                    action={<Button size="sm" onClick={() => setYeni({ yenileme: false })}>Beyan Ver</Button>}
                />
            )}
            <DataTable
                title="Beyanlarım" icon={Scale} data={benim.beyanlar} rowKey="id" paginated itemsPerPage={10} emptyTitle="Verdiğiniz beyan yok" onRowClick={setSecili}
                rightElement={yillik && <Button variant="secondary" size="sm" onClick={() => setYeni({ yenileme: true })}>Değişiklik Bildir</Button>}
                columns={[
                    { key: 'audit', header: 'Kapsam', align: 'left', grow: true, render: b => (b.audit ? <KayitBaglantisi href={`/audit/audits/${b.audit.id}`} kod={b.audit.auditCode ?? undefined} ad={b.audit.title} /> : `${b.year} yılı, bütün denetimler`) },
                    { key: 'hasConflict', header: 'Çıkar Çatışması', sortable: true, render: b => (b.hasConflict ? b.birimler.join(', ') || 'Var' : 'Yok') },
                    { key: 'createdAt', header: 'Beyan Tarihi', sortable: true, render: b => <DateDisplay value={b.createdAt} format="datetime" /> },
                    { key: 'status', header: 'Durum', sortable: true, render: b => <StatusBadge value={b.status} size="sm" /> },
                    { key: 'actions', render: b => <TableActions items={[{ islem: 'incele', onClick: () => setSecili(b) }]} /> },
                ]}
            />
            {secili && !yeni && (
                <BeyanAyrintisi
                    id={secili.id} onKapat={() => setSecili(null)}
                    onDegisiklikBildir={secili.yenilenebilir ? () => { setYeni({ yenileme: true, denetim: secili.audit ? { id: secili.audit.id, ad: beyanKapsami(secili) } : undefined }); setSecili(null); } : undefined}
                />
            )}
            {yeni && <BeyanPenceresi {...yeni} onKapat={() => setYeni(null)} onVerildi={yukle} />}
        </div>
    );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageToolbar from '@/components/ui/PageToolbar';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { secenekler } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import { parametreApi, parametreleriOku, type Kapsam, type Surum, type SurumAyrintisi } from '@/lib/parametre-api';
import { farkTablosu } from './ParametreKaydi';
import { yazin } from '@/lib/kapali';

const DURUMLAR: Record<Surum['status'], string> = { DRAFT: 'Onay Bekliyor', ACTIVE: 'Yürürlükte', ARCHIVED: 'Eski Sürüm', REJECTED: 'Geri Çevrildi' };
type Karar = 'geriCevir' | 'geriDon';

function SurumPenceresi({ surum, onKapat, onDegisti }: { surum: Surum; onKapat: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [ayrinti, setAyrinti] = useState<SurumAyrintisi | null>(null);
    const [karar, setKarar] = useState<Karar | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [isleniyor, setIsleniyor] = useState(false);

    useEffect(() => {
        parametreApi.surum(surum.id).then(setAyrinti).catch(e => { showToast(getUserErrorMessage(e, 'Sürüm okunamadı.'), 'error'); onKapat(); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [surum.id]);

    const yap = async (is: () => Promise<unknown>, ileti: string) => {
        setIsleniyor(true);
        try {
            const sonuc = await is() as { dogrudan?: boolean };
            await parametreleriOku();
            showToast(sonuc?.dogrudan === false ? 'Eski sürüme dönüş onaya gönderildi.' : ileti, 'success');
            onDegisti();
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem tamamlanamadı.'), 'error');
            setIsleniyor(false);
        }
    };

    const kapatAdi = ayrinti?.geriCekebilir ? 'Geri Çek' : 'Geri Çevir';
    const altlik = karar ? (
        <ModalFooter
            onCancel={() => setKarar(null)} loading={isleniyor} disabled={yazin(gerekce, 'Gerekçeyi', 5)}
            submitText={karar === 'geriDon' ? 'Bu Sürüme Dön' : kapatAdi} submitVariant={karar === 'geriDon' ? 'primary' : 'danger'}
            onSubmit={() => (karar === 'geriDon'
                ? yap(() => parametreApi.geriDon(surum.id, gerekce.trim()), `${surum.versionNumber}. sürümün değerleri yürürlüğe girdi.`)
                : yap(() => parametreApi.geriCevir(surum.id, gerekce.trim()), ayrinti?.geriCekebilir ? 'Değişiklik geri çekildi.' : 'Değişiklik geri çevrildi.'))}
        />
    ) : (
        <ModalFooter
            onCancel={onKapat} cancelText="Kapat" loading={isleniyor}
            submitText={ayrinti?.onaylayabilir ? 'Onayla' : undefined} onSubmit={ayrinti?.onaylayabilir ? () => yap(() => parametreApi.onayla(surum.id), 'Değişiklik yürürlüğe girdi.') : undefined}
            extraRight={ayrinti && (
                <>
                    {(ayrinti.onaylayabilir || ayrinti.geriCekebilir) && <Button variant="secondary" bekle={isleniyor} onClick={() => setKarar('geriCevir')}>{kapatAdi}</Button>}
                    {ayrinti.donuste.length > 0 && <Button variant="secondary" onClick={() => setKarar('geriDon')}>Bu Sürüme Dön</Button>}
                </>
            )}
        />
    );

    return (
        <Modal isOpen onClose={onKapat} title="Sürüm Detayı" altBaslik={`${surum.versionNumber}. sürüm`} size="lg" isBusy={isleniyor} footer={altlik}>
            {!ayrinti ? <LoadingState /> : (
                <div className="space-y-5">
                    <DetailMetaGrid
                        columns={2}
                        items={[
                            { label: 'Durum', value: <StatusBadge value={DURUMLAR[surum.status]} /> },
                            { label: 'Hazırlayan', value: <>{surum.createdByName ?? '-'}, <DateDisplay date={surum.createdAt} format="datetime" /></> },
                            ...(surum.publishedAt ? [{ label: 'Yürürlüğe Alan', value: <>{surum.publishedByName ?? '-'}, <DateDisplay date={surum.publishedAt} format="datetime" /></> }] : []),
                            { label: 'Gerekçe', value: surum.changeSummary || '-' },
                            ...(surum.decisionNote ? [{ label: 'Geri Çevirme Gerekçesi', value: surum.decisionNote }] : []),
                        ]}
                    />
                    {karar === 'geriDon' ? (
                        <><h4 className="text-kart font-bold text-slate-900">Dönülünce değişecekler</h4>{farkTablosu(ayrinti.donuste)}</>
                    ) : ayrinti.degisiklikler.length > 0
                        ? <><h4 className="text-kart font-bold text-slate-900">Bu sürümde değişenler</h4>{farkTablosu(ayrinti.degisiklikler)}</>
                        : <p className="text-sm text-slate-500">{surum.versionNumber === 1 ? 'Kurulumdaki ilk değerler.' : 'Önceki sürümle aynı değerler.'}</p>}
                    {karar && <FormTextarea label="Gerekçe" required rows={2} maxLength={900} value={gerekce} onChange={e => setGerekce(e.target.value)} />}
                </div>
            )}
        </Modal>
    );
}

export default function Surumler({ kapsam }: { kapsam: Kapsam }) {
    const { showToast } = useToast();
    const [surumler, setSurumler] = useState<Surum[]>([]);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [secili, setSecili] = useState<Surum | null>(null);

    const yukle = useCallback(async () => {
        setYukleniyor(true);
        try { setSurumler(await parametreApi.surumler(kapsam)); }
        catch (e) { showToast(getUserErrorMessage(e, 'Sürümler yüklenemedi.'), 'error'); }
        finally { setYukleniyor(false); }
    }, [kapsam, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const liste = useListe(surumler, {
        ara: { gerekce: s => s.changeSummary, hazirlayan: s => s.createdByName },
        suzgec: { durum: { deger: s => DURUMLAR[s.status], secenekler: secenekler(Object.values(DURUMLAR)) } }, yenile: yukle,
    });

    return (
        <div className="space-y-4">
            <PageToolbar cubuk={liste.cubuk} />
            <DataTable<Surum>
                data={liste.satirlar} rowKey="id" loading={yukleniyor} emptyIcon={History} emptyTitle="Sürüm yok" paginated itemsPerPage={10} itemUnit="sürüm" onRowClick={setSecili}
                columns={[
                    { key: 'versionNumber', header: 'Sürüm', sortable: true, width: '90px', render: s => <span className="font-semibold tabular-nums">{s.versionNumber}</span> },
                    { key: 'changeSummary', header: 'Gerekçe', align: 'left', grow: true, render: s => <span className="cell-title">{s.changeSummary || '-'}</span> },
                    { key: 'createdByName', header: 'Hazırlayan', sortable: true, align: 'left', render: s => s.createdByName ?? '-' },
                    { key: 'publishedAt', header: 'Yürürlük Tarihi', sortable: true, render: s => (s.publishedAt ? <DateDisplay date={s.publishedAt} format="datetime" /> : '-') },
                    { key: 'status', header: 'Durum', sortable: true, sortValue: s => DURUMLAR[s.status], render: s => <StatusBadge value={DURUMLAR[s.status]} /> },
                    { key: 'actions', render: s => <TableActions items={[{ islem: 'incele', onClick: () => setSecili(s) }]} /> },
                ]}
                {...liste.tablo}
            />
            {secili && <SurumPenceresi surum={secili} onKapat={() => setSecili(null)} onDegisti={yukle} />}
        </div>
    );
}

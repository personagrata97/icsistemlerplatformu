import { useState } from 'react';
import { History } from 'lucide-react';
import { farkTablosu } from '@/components/settings/ParametreKaydi';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import { akisApi, type AkisAyari, type AkisDetayi, type AkisSurumu, SURUM } from '@/lib/is-akisi-api';
import { yazin } from '@/lib/kapali';

const EN_AZ_GEREKCE = 10;

export default function AkisSurumleri({ akis, onDegisti, onDon }: { akis: AkisDetayi; onDegisti: () => void; onDon: (ayar: AkisAyari) => void }) {
    const { showToast } = useToast();
    const [seciliId, setSeciliId] = useState<string | null>(null);
    const [kapatiyor, setKapatiyor] = useState(false);
    const [gerekce, setGerekce] = useState('');
    const [isleniyor, setIsleniyor] = useState(false);

    const simdi = new Date().toISOString(), onayli = akis.surumler.filter(s => s.durum === SURUM.ONAYLI);
    const yururlukteki = onayli.find(s => s.yururluk <= simdi);
    const durumu = (s: AkisSurumu) => ({ ONAYDA: 'Onay Bekliyor', GERI_CEVRILDI: 'Geri Çevrildi', GERI_CEKILDI: 'Geri Çekildi', ONAYLI: s.yururluk > simdi ? 'Yürürlüğe Girecek' : s === yururlukteki ? 'Yürürlükte' : 'Eski Sürüm' })[s.durum];

    const s = akis.surumler.find(x => x.id === seciliId);
    const kapat = () => { setSeciliId(null); setKapatiyor(false); setGerekce(''); };
    const yap = async (is: () => Promise<unknown>, ileti: string) => {
        setIsleniyor(true);
        try {
            await is();
            showToast(ileti, 'success');
            kapat();
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem yapılamadı.'), 'error');
        } finally {
            setIsleniyor(false);
        }
    };
    const kapatAdi = s?.geriCekebilir ? 'Geri Çek' : 'Geri Çevir';
    const donulebilir = s?.durum === SURUM.ONAYLI && s !== onayli[0] && !akis.bekleyen;

    return (
        <>
            <DataTable<AkisSurumu>
                data={akis.surumler} rowKey="id" itemUnit="sürüm" paginated itemsPerPage={10} onRowClick={x => setSeciliId(x.id)}
                emptyIcon={History} emptyTitle="Bu akış hiç değiştirilmemiş"
                columns={[
                    { key: 'surumNo', header: 'Sürüm', sortable: true, width: '90px', render: x => <span className="font-semibold tabular-nums">{x.surumNo}</span> },
                    { key: 'gerekce', header: 'Gerekçe', align: 'left', grow: true, sortable: false, baslik: true, render: x => <span className="cell-title">{x.gerekce}</span> },
                    { key: 'hazirlayan', header: 'Hazırlayan', align: 'left', width: '180px', sortable: true },
                    { key: 'yururluk', header: 'Yürürlük Tarihi', type: 'date', width: '150px', sortable: true },
                    { key: 'durum', header: 'Durum', width: '160px', sortable: true, sortValue: durumu, render: x => <StatusBadge value={durumu(x)} /> },
                    { key: 'actions', render: x => <TableActions items={[{ islem: 'incele', onClick: () => setSeciliId(x.id) }]} /> },
                ]}
            />
            {s && (
                <Modal
                    isOpen onClose={kapat} title="Sürüm Detayı" altBaslik={`${akis.ad}, ${s.surumNo}. sürüm`} size="lg" isBusy={isleniyor} kaydedilmemis={!!gerekce.trim()}
                    footer={kapatiyor ? (
                        <ModalFooter
                            onCancel={() => setKapatiyor(false)} submitText={kapatAdi} submitVariant="danger" loading={isleniyor} disabled={yazin(gerekce, 'Gerekçeyi', EN_AZ_GEREKCE)}
                            onSubmit={() => yap(() => akisApi.geriCevir(s.id, gerekce.trim()), s.geriCekebilir ? 'Değişiklik geri çekildi.' : 'Değişiklik geri çevrildi.')}
                        />
                    ) : (
                        <ModalFooter
                            onCancel={kapat} cancelText="Kapat" loading={isleniyor} submitText={s.onaylayabilir ? 'Onayla' : undefined} onSubmit={s.onaylayabilir ? () => yap(() => akisApi.onayla(s.id), 'İş akışı değişikliği onaylandı.') : undefined}
                            extraRight={<>
                                {(s.onaylayabilir || s.geriCekebilir) && <Button variant="secondary" bekle={isleniyor} onClick={() => setKapatiyor(true)}>{kapatAdi}</Button>}
                                {donulebilir && <Button variant="secondary" onClick={() => { kapat(); onDon(s.ayar); }}>Bu Sürüme Dön</Button>}
                            </>}
                        />
                    )}
                >
                    <div className="space-y-5">
                        <DetailMetaGrid columns={2} items={[
                            { label: 'Durum', value: <StatusBadge value={durumu(s)} /> }, { label: 'Hazırlayan', value: kimNeZaman(s.hazirlayan, s.tarih) },
                            { label: 'Yürürlük Tarihi', value: formatDate(s.yururluk) }, { label: 'Uygulandığı Kayıtlar', value: s.acikKayitlar ? 'Yeni ve devam eden kayıtlar' : 'Yalnızca yeni kayıtlar' },
                            ...(s.kararVeren ? [{ label: s.durum === SURUM.ONAYLI ? (s.kararVeren === s.hazirlayan ? 'Yürürlüğe Alan' : 'Onaylayan') : s.durum === SURUM.GERI_CEKILDI ? 'Geri Çeken' : 'Geri Çeviren', value: kimNeZaman(s.kararVeren, s.kararTarihi ?? undefined), colSpan: 2 as const }] : []),
                            { label: 'Gerekçe', value: s.gerekce, colSpan: 2 },
                            ...(s.kararNotu ? [{ label: s.durum === SURUM.GERI_CEKILDI ? 'Geri Çekme Gerekçesi' : 'Geri Çevirme Gerekçesi', value: s.kararNotu, colSpan: 2 as const }] : []),
                        ]} />
                        <div className="space-y-3"><h4 className="text-kart font-bold text-slate-900">Bu sürümde değişenler</h4>{farkTablosu(s.farklar)}</div>
                        {kapatiyor && <FormTextarea label="Gerekçe" required rows={2} maxLength={1000} helperText={`En az ${EN_AZ_GEREKCE} karakter`} value={gerekce} onChange={e => setGerekce(e.target.value)} />}
                    </div>
                </Modal>
            )}
        </>
    );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AlertOctagon, List } from 'lucide-react';
import EslestirmePenceresi from '@/components/settings/EslestirmePenceresi';
import SecenekPenceresi from '@/components/settings/SecenekPenceresi';
import { useToast } from '@/components/Toast';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DataTable from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useListe from '@/hooks/useListe';
import { getUserErrorMessage } from '@/lib/error-utils';
import { listeApi, type ListeDetayi, type Secenek, type TanimsizDeger } from '@/lib/listeler-api';
import { ayarModulu } from '@/lib/navigation';

const adet = (n: number) => n.toLocaleString('tr-TR');

export default function ListeSayfasi() {
    const { kod } = useParams<{ kod: string }>();
    const { showToast } = useToast();
    const [veri, setVeri] = useState<ListeDetayi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [form, setForm] = useState<{ secenek?: Secenek; ad?: string } | null>(null);
    const [silinecek, setSilinecek] = useState<Secenek | null>(null);
    const [baglanan, setBaglanan] = useState<TanimsizDeger | null>(null);
    const [suruyor, setSuruyor] = useState(false);
    const yukle = useCallback(async () => {
        try {
            setVeri(await listeApi.getir(kod));
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Liste okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [kod, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(veri?.ad, veri ? ayarModulu(veri.modul) : undefined);
    const uygula = async (islem: () => Promise<unknown>, ileti?: string) => {
        setSuruyor(true);
        try {
            await islem();
            await yukle();
            setSilinecek(null);
            if (ileti) showToast(ileti, 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem yapılamadı.'), 'error');
        } finally {
            setSuruyor(false);
        }
    };
    const secenekler = veri?.secenekler ?? [], ozellikler = veri?.ozellikler ?? {};
    const liste = useListe(secenekler, { ara: { secenek: s => s.ad, aciklama: s => s.aciklama }, suzgec: { durum: { deger: s => (s.isActive ? 'Aktif' : 'Pasif') } }, yenile: yukle });

    if (yukleniyor) return <LoadingState message="Liste yükleniyor..." />;
    if (!veri) return <EmptyState icon={AlertOctagon} title="Liste bulunamadı" description="Bu listeyi görme yetkiniz olmayabilir." />;
    return (
        <div className="space-y-6">
            {veri.tanimsiz.length > 0 && (
                <DataTable
                    title="Listede Olmayan Değerler" description="Kayıtlarda geçen bu değerleri listedeki bir seçeneğe bağlayın ya da listeye ekleyin."
                    data={veri.tanimsiz} rowKey="ad" paginated itemsPerPage={5} itemUnit="değer"
                    columns={[
                        { key: 'ad', header: 'Kayıtlardaki Değer', grow: true, align: 'left' }, { key: 'kayit', header: 'Kayıt', width: '110px', align: 'right' },
                        { key: 'actions', render: t => <TableActions items={[{ islem: 'secenegeBagla', onClick: () => setBaglanan(t) }, { islem: 'listeyeEkle', onClick: () => setForm({ ad: t.ad }) }]} /> },
                    ]}
                />
            )}
            <div>
                <PageToolbar cubuk={liste.cubuk} showAddButton addButtonText="Yeni Seçenek" onAddClick={() => setForm({})} />
                <DataTable<Secenek>
                    data={liste.satirlar} rowKey="id" emptyIcon={List} emptyTitle="Seçenek yok" itemUnit="seçenek" {...liste.tablo}
                    columns={[
                        { key: 'ad', header: 'Seçenek', sortable: false, grow: true, align: 'left', baslik: true, render: s => <div className="min-w-[240px]"><p className="cell-title">{s.ad}</p>{s.aciklama && <p className="cell-subtitle">{s.aciklama}</p>}</div> },
                        ...(Object.keys(ozellikler).length ? [{ key: 'ozellik', header: 'Sistemdeki Etkisi', sortable: false, width: '380px', align: 'left' as const, render: (s: Secenek) => (s.ozellik && ozellikler[s.ozellik] ? <span className="block whitespace-normal">{ozellikler[s.ozellik].aciklama}</span> : '-') }] : []),
                        { key: 'kayit', header: 'Kayıt', sortable: false, width: '100px', align: 'right', render: s => adet(s.kayit) },
                        { key: 'isActive', header: 'Durum', sortable: false, width: '130px', render: s => <StatusBadge value={s.isActive ? 'Aktif' : 'Pasif'} /> },
                        {
                            key: 'actions', render: s => {
                                const yer = secenekler.indexOf(s);
                                return (
                                    <TableActions items={[
                                        { islem: 'duzenle', onClick: () => setForm({ secenek: s }) },
                                        { islem: 'yukariAl', hidden: liste.suzulu || yer === 0, onClick: () => uygula(() => listeApi.sirala(s.id, 'yukari')) },
                                        { islem: 'asagiAl', hidden: liste.suzulu || yer === secenekler.length - 1, onClick: () => uygula(() => listeApi.sirala(s.id, 'asagi')) },
                                        { islem: 'etkinlestir', hidden: s.isActive, onClick: () => uygula(() => listeApi.durum(s.id, true), 'Seçenek yeniden seçilebilir.') },
                                        { islem: 'pasifeAl', hidden: !s.isActive, onClick: () => uygula(() => listeApi.durum(s.id, false), 'Seçenek pasife alındı. Yeni kayıtlarda seçilemez, eski kayıtlarda kalır.') },
                                        { islem: 'sil', hidden: s.kayit > 0, onClick: () => setSilinecek(s) },
                                    ]} />
                                );
                            },
                        },
                    ]}
                />
            </div>
            {form && <SecenekPenceresi liste={veri} {...form} onClose={() => setForm(null)} onKaydedildi={() => { setForm(null); yukle(); }} />}
            {baglanan && (
                <EslestirmePenceresi
                    baslik="Seçeneğe Bağla" ad={baglanan.ad} alan="Seçenek" aciklama={`Bu değeri taşıyan ${adet(baglanan.kayit)} kayda seçtiğiniz ad yazılır.`}
                    secenekler={secenekler.filter(s => s.isActive).map(s => ({ value: s.id, label: s.ad, subtitle: s.aciklama ?? undefined }))}
                    uygula={async id => `${adet((await listeApi.bagla(baglanan.ad, id)).degisen)} kayıt güncellendi.`} onClose={() => setBaglanan(null)} onBitti={() => { setBaglanan(null); yukle(); }}
                />
            )}
            <ConfirmModal
                isOpen={!!silinecek} onClose={() => setSilinecek(null)} isLoading={suruyor} title="Seçeneği Sil" confirmText="Sil" message={`${silinecek?.ad} listeden silinecek. Hiçbir kayıtta kullanılmıyor.`}
                onConfirm={() => silinecek && uygula(() => listeApi.sil(silinecek.id), 'Seçenek silindi.')}
            />
        </div>
    );
}

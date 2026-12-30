'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { Briefcase } from 'lucide-react';
import EslestirmePenceresi from '@/components/settings/EslestirmePenceresi';
import { useToast } from '@/components/Toast';
import ConfirmModal from '@/components/ui/ConfirmModal';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageToolbar from '@/components/ui/PageToolbar';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import useUrlTab from '@/hooks/useUrlTab';
import { getUserErrorMessage } from '@/lib/error-utils';
import { modulAdi, kadroApi, YURUTULEN_MODULLER, type KadroSatiri } from '@/lib/organization-api';
import { yazin } from '@/lib/kapali';

const GRUPLAR = [...YURUTULEN_MODULLER, 'genel'] as const;
type Grup = (typeof GRUPLAR)[number];
interface Form { id: string | null; name: string; module: string; ilkAd: string; kisi: number }

export default function KadroVeUnvanlar() {
    return <Suspense><Icerik /></Suspense>;
}

function Icerik() {
    const { showToast } = useToast();
    const [veri, setVeri] = useState<{ kadro: KadroSatiri[]; tanimsiz: { ad: string; kisi: number }[] } | null>(null);
    const [grup, setGrup] = useUrlTab([...GRUPLAR] as Grup[], 'audit');
    const [form, setForm] = useState<Form | null>(null);
    const [silinecek, setSilinecek] = useState<KadroSatiri | null>(null);
    const [baglanan, setBaglanan] = useState<{ ad: string; kisi: number } | null>(null);
    const [suruyor, setSuruyor] = useState(false);

    const yukle = useCallback(async () => {
        try {
            setVeri(await kadroApi.yonetim());
        } catch (e) {
            setVeri(v => v ?? { kadro: [], tanimsiz: [] });
            showToast(getUserErrorMessage(e, 'Ünvanlar okunamadı.'), 'error');
        }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    const uygula = async (islem: () => Promise<unknown>, ileti?: string) => {
        setSuruyor(true);
        try {
            await islem();
            await yukle();
            setForm(null);
            setSilinecek(null);
            if (ileti) showToast(ileti, 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem yapılamadı.'), 'error');
        } finally {
            setSuruyor(false);
        }
    };

    const hepsi = veri?.kadro ?? [];
    // En üst kademe en üstte görünür.
    const kadro = hepsi.filter(u => u.module === grup).sort((a, b) => b.cadre - a.cadre);
    const liste = useListe(kadro, { ara: { unvan: u => u.name }, yenile: yukle });

    return (
        <div className="space-y-6">
            <SegmentedTabs activeTab={grup} onChange={g => setGrup(g as Grup)} tabs={GRUPLAR.map(g => ({ id: g, label: modulAdi(g) }))} />
            {hepsi.length > 0 && !!veri?.tanimsiz.length && (
                <DataTable
                    title="Listede Olmayan Ünvanlar" description="Kişilerin kaydında geçen bu ünvanları listedeki bir ünvana bağlayın ya da listeye ekleyin."
                    data={veri.tanimsiz} rowKey="ad" paginated itemsPerPage={5} itemUnit="ünvan"
                    columns={[
                        { key: 'ad', header: 'Kişilerdeki Ünvan', grow: true, align: 'left' }, { key: 'kisi', header: 'Kişi', width: '110px', align: 'right' },
                        { key: 'actions', render: t => <TableActions items={[{ islem: 'kadroyaBagla', onClick: () => setBaglanan(t) }, { islem: 'listeyeEkle', onClick: () => setForm({ id: null, name: t.ad, module: grup, ilkAd: '', kisi: 0 }) }]} /> },
                    ]}
                />
            )}
            <div>
                <PageToolbar cubuk={liste.cubuk} showAddButton addButtonText="Yeni Ünvan" onAddClick={() => setForm({ id: null, name: '', module: grup, ilkAd: '', kisi: 0 })} />
                <DataTable<KadroSatiri>
                    data={liste.satirlar} rowKey="id" loading={!veri} emptyIcon={Briefcase} emptyTitle="Ünvan yok" emptyDescription={hepsi.length ? 'Bu bölüme henüz ünvan eklenmedi.' : 'Ünvanları tek tek ekleyin ya da örnek listeyle başlayıp düzenleyin.'}
                    {...liste.tablo}
                    {...(!liste.suzulu && !hepsi.length && { emptyAction: { label: 'Örnek Listeyi Ekle', onClick: () => uygula(kadroApi.ornek, 'Örnek ünvanlar eklendi.') } })}
                    columns={[
                        { key: 'name', header: 'Ünvan', sortable: false, grow: true, align: 'left' },
                        { key: 'cadre', header: 'Kademe', sortable: false, width: '120px', align: 'right', infoTooltip: '1 en alt kademedir', render: u => kadro.length - kadro.indexOf(u) },
                        { key: 'kisi', header: 'Kişi', sortable: false, width: '100px', align: 'right' },
                        { key: 'isActive', header: 'Durum', sortable: false, width: '130px', render: u => <StatusBadge value={u.isActive ? 'Aktif' : 'Pasif'} /> },
                        {
                            key: 'actions', render: u => {
                                const yer = kadro.indexOf(u);
                                return (
                                    <TableActions items={[
                                        { islem: 'duzenle', onClick: () => setForm({ id: u.id, name: u.name, module: u.module, ilkAd: u.name, kisi: u.kisi }) },
                                        { islem: 'yukariAl', hidden: liste.suzulu || yer === 0, onClick: () => uygula(() => kadroApi.sirala(u.id, 'yukari')) },
                                        { islem: 'asagiAl', hidden: liste.suzulu || yer === kadro.length - 1, onClick: () => uygula(() => kadroApi.sirala(u.id, 'asagi')) },
                                        { islem: 'etkinlestir', hidden: u.isActive, onClick: () => uygula(() => kadroApi.durum(u.id, true), 'Ünvan yeniden seçilebilir.') },
                                        { islem: 'pasifeAl', hidden: !u.isActive, onClick: () => uygula(() => kadroApi.durum(u.id, false), 'Ünvan pasife alındı. Yeni kayıtlarda seçilemez, taşıyan kişilerde kalır.') },
                                        { islem: 'sil', hidden: u.kisi > 0, onClick: () => setSilinecek(u) },
                                    ]} />
                                );
                            },
                        },
                    ]}
                />
            </div>
            {form && (
                <Modal
                    isOpen size="md" onClose={() => setForm(null)} title={form.id ? 'Ünvanı Düzenle' : 'Yeni Ünvan'} altBaslik={form.ilkAd || undefined} isBusy={suruyor}
                    footer={<ModalFooter onCancel={() => setForm(null)} submitText="Kaydet" loading={suruyor} disabled={yazin(form.name, 'Ünvanı', 2)} onSubmit={() => uygula(() => kadroApi.kaydet(form.id, { name: form.name.trim(), module: form.module }), form.id ? 'Ünvan güncellendi.' : 'Ünvan en üst kademeye eklendi.')} />}
                >
                    <div className="space-y-4">
                        <FormInput label="Ünvan" required maxLength={120} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Örnek: Kıdemli Müfettiş" helperText={form.id && form.kisi && form.name.trim() !== form.ilkAd ? `Bu ünvanı taşıyan ${form.kisi.toLocaleString('tr-TR')} kişide de değişir.` : undefined} />
                        <CustomSelect label="Kullanıldığı yer" required value={form.module} onChange={v => setForm({ ...form, module: String(v) })} options={GRUPLAR.map(g => ({ value: g, label: modulAdi(g) }))} />
                    </div>
                </Modal>
            )}
            {baglanan && (
                <EslestirmePenceresi
                    baslik="Ünvana Bağla" ad={baglanan.ad} alan="Ünvan" aciklama={`Bu ünvanı taşıyan ${baglanan.kisi.toLocaleString('tr-TR')} kişiye seçtiğiniz ünvan yazılır.`}
                    secenekler={hepsi.filter(u => u.isActive).map(u => ({ value: u.id, label: u.name, subtitle: modulAdi(u.module) }))}
                    uygula={async id => `${(await kadroApi.bagla(baglanan.ad, id)).degisen.toLocaleString('tr-TR')} kişinin ünvanı güncellendi.`} onClose={() => setBaglanan(null)} onBitti={() => { setBaglanan(null); yukle(); }}
                />
            )}
            <ConfirmModal
                isOpen={!!silinecek} onClose={() => setSilinecek(null)} isLoading={suruyor} title="Ünvanı Sil" confirmText="Sil" message={`${silinecek?.name} listeden silinecek. Bu ünvanı taşıyan kişi yok.`}
                onConfirm={() => silinecek && uygula(() => kadroApi.sil(silinecek.id), 'Ünvan silindi.')}
            />
        </div>
    );
}

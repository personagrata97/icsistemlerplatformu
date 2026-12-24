'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Edit2, Trash2 } from 'lucide-react';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { takvimApi, type Tatil, type TatilGirdisi } from '@/lib/takvim-api';

const TURLER = ['Ulusal', 'Dini', 'İdari İzin'].map(t => ({ value: t, label: t === 'Dini' ? 'Dini bayram' : t === 'Ulusal' ? 'Ulusal bayram ve genel tatil' : 'İdari izin' }));
const turAdi = (tur: string) => TURLER.find(t => t.value === tur)?.label ?? tur;
const gunAdi = (tarih: string) => new Date(`${tarih}T12:00:00`).toLocaleDateString('tr-TR', { weekday: 'long' });
const BOS = { tarih: '', ad: '', tur: 'Dini', herYil: false };

export default function ResmiTatillerSayfasi() {
    const { showToast } = useToast();
    const buYil = new Date().getFullYear();
    const [tatiller, setTatiller] = useState<Tatil[]>([]);
    const [yil, setYil] = useState(buYil);
    const [arama, setArama] = useState('');
    const [yukleniyor, setYukleniyor] = useState(true);
    const [form, setForm] = useState<TatilGirdisi | null>(null);
    const [silinecek, setSilinecek] = useState<Tatil | null>(null);
    const [isleniyor, setIsleniyor] = useState(false);

    const yukle = useCallback(async () => {
        setYukleniyor(true);
        try {
            setTatiller(await takvimApi.tatiller(yil));
        } catch (hata) {
            showToast(getUserErrorMessage(hata, 'Tatiller yüklenemedi.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [showToast, yil]);
    useEffect(() => { yukle(); }, [yukle]);

    const uygula = async (islem: () => Promise<unknown>, ileti: string) => {
        setIsleniyor(true);
        try {
            await islem();
            await yukle();
            setForm(null);
            setSilinecek(null);
            showToast(ileti, 'success');
        } catch (hata) {
            showToast(getUserErrorMessage(hata, 'İşlem tamamlanamadı.'), 'error');
        } finally {
            setIsleniyor(false);
        }
    };

    const yillar = Array.from({ length: 21 }, (_, i) => String(buYil - 5 + i));
    const aranan = arama.toLocaleLowerCase('tr-TR');
    const satirlar = tatiller.filter(t => t.ad.toLocaleLowerCase('tr-TR').includes(aranan));

    return (
        <>
            <PageHeader title="Resmî Tatiller" subtitle="Denetim, izin, eğitim ve bildirim süreleri hesaplanırken iş günü sayılmayan günler" />
            {tatiller.some(t => t.hesaplandi) && (
                <Alert
                    variant="info"
                    title={`${yil} yılının dini bayram günleri sistem tarafından hesaplandı`}
                    description="Süre hesapları bu günlere göre yapılıyor. Diyanet takvimi yayımlanınca karşılaştırın; aynıysa onaylayın, farklıysa doğru günleri Yeni Tatil ile ekleyin."
                    action={<Button size="sm" variant="secondary" isLoading={isleniyor} onClick={() => uygula(() => takvimApi.onayla(yil), `${yil} yılının bayram günleri onaylandı.`)}>Onayla</Button>}
                    className="mb-6"
                />
            )}
            <PageToolbar
                searchPlaceholder="Tatil ara..."
                searchValue={arama}
                onSearchChange={setArama}
                onRefresh={yukle}
                filters={<div className="w-[160px]"><CustomSelect value={String(yil)} onChange={v => setYil(Number(v))} options={yillar.map(y => ({ value: y, label: `${y} yılı` }))} /></div>}
                showAddButton
                addButtonText="Yeni Tatil"
                onAddClick={() => setForm(BOS)}
            />
            <DataTable
                rowKey="id"
                data={satirlar}
                loading={yukleniyor}
                searchTerm={arama}
                emptyIcon={CalendarDays}
                emptyTitle="Tatil bulunamadı"
                emptyDescription={`${yil} yılı için aramanıza uyan tatil yok.`}
                columns={[
                    { key: 'gun', header: 'Tarih', type: 'date', sortable: true, width: '140px' },
                    { key: 'haftaGunu', header: 'Gün', width: '140px', render: (t: Tatil) => gunAdi(t.gun) },
                    { key: 'ad', header: 'Tatil', sortable: true, render: (t: Tatil) => <span className="font-semibold text-slate-900">{t.ad}</span> },
                    { key: 'tur', header: 'Tür', sortable: true, render: (t: Tatil) => turAdi(t.tur) },
                    { key: 'herYil', header: 'Yinelenme', width: '140px', render: (t: Tatil) => (t.herYil ? 'Her yıl' : t.hesaplandi ? <Badge variant="info">Hesaplandı</Badge> : 'Yalnızca bu yıl') },
                    {
                        key: 'actions', header: 'İşlemler', width: '100px',
                        render: ({ hesaplandi, ...t }: Tatil) => !hesaplandi && (
                            <TableActions items={[
                                { label: 'Düzenle', icon: Edit2, onClick: () => setForm({ id: t.id, tarih: t.tarih, ad: t.ad, tur: t.tur, herYil: t.herYil }) },
                                { label: 'Sil', icon: Trash2, variant: 'danger', onClick: () => setSilinecek({ ...t, hesaplandi }) },
                            ]} />
                        ),
                    },
                ]}
                paginated
                itemsPerPage={25}
            />

            {form && (
                <Modal
                    isOpen
                    size="md"
                    onClose={() => setForm(null)}
                    title={form.id ? 'Tatili Düzenle' : 'Yeni Tatil'}
                    footer={
                        <ModalFooter
                            onCancel={() => setForm(null)}
                            submitText="Kaydet"
                            loading={isleniyor}
                            disabled={!form.tarih || form.ad.trim().length < 2}
                            onSubmit={() => uygula(() => takvimApi.kaydet(form), form.id ? 'Tatil güncellendi.' : 'Tatil eklendi.')}
                        />
                    }
                >
                    <div className="space-y-4">
                        <DatePicker label="Tarih" required value={form.tarih} onChange={tarih => setForm({ ...form, tarih })} />
                        <FormInput label="Tatilin adı" required maxLength={100} value={form.ad} onChange={e => setForm({ ...form, ad: e.target.value })} placeholder="Örnek: Ramazan Bayramı 1. gün" />
                        <CustomSelect label="Tür" value={form.tur} onChange={v => setForm({ ...form, tur: String(v), herYil: v === 'Ulusal' })} options={TURLER} />
                        <Checkbox id="her-yil" checked={form.herYil} onChange={herYil => setForm({ ...form, herYil })} label="Her yıl aynı tarihte yinelenir" />
                        <p className="text-xs text-slate-500">Yarım gün olan arife ve 28 Ekim iş günü sayılır, listeye eklenmez.</p>
                    </div>
                </Modal>
            )}
            <ConfirmModal
                isOpen={silinecek !== null}
                onClose={() => setSilinecek(null)}
                onConfirm={() => silinecek && uygula(() => takvimApi.sil(silinecek.id), 'Tatil silindi.')}
                isLoading={isleniyor}
                title="Tatili Sil"
                message={`"${silinecek?.ad}" silinecek. Süreler bu değişikliğe göre yeniden hesaplanır.`}
                confirmText="Sil"
            />
        </>
    );
}

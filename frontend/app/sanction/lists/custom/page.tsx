'use client';

import React, { useState } from 'react';
import { Shield } from 'lucide-react';
import { useToast } from '@/components/Toast';
import PageTabs from '@/components/shared/PageTabs';
import CustomSelect from '@/components/ui/CustomSelect';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageToolbar from '@/components/ui/PageToolbar';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { getUserErrorMessage } from '@/lib/error-utils';
import { sanctionApi } from '@/lib/sanction-api';
import { KAYIT_TURU, KURUM_ICI_LISTE, secenekler, type ListeKaydi } from '@/lib/yaptirim';

const TURLER = secenekler(KAYIT_TURU).filter(t => t.value !== 'DIGER');
const BOS = { tur: 'GERCEK', adSoyad: '', kimlikNo: '', dogumTarihi: '', gerekce: '' };

export default function KurumIciListe() {
    const { showToast } = useToast();
    const liste = useSunucuListesi<{ items: ListeKaydi[]; total: number }>(
        ({ page, pageSize, ara, sortBy, sortDir, suzgec }) => sanctionApi.getListEntities(KURUM_ICI_LISTE, { page, pageSize, sortBy, sortDir, search: ara || undefined, tur: suzgec.tur.length === 1 ? suzgec.tur[0] : undefined }),
        { sira: { sutun: 'created_at', yon: 'desc' }, suzgec: { tur: [] as string[] }, hata: 'Liste kayıtları okunamadı.' },
    );
    const [form, setForm] = useState<typeof BOS | null>(null);
    const [cikarilan, setCikarilan] = useState<ListeKaydi | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [kaydediliyor, setKaydediliyor] = useState(false);

    const yap = async (is: () => Promise<string>, hata: string) => {
        setKaydediliyor(true);
        try {
            showToast(await is(), 'success');
            setForm(null);
            setCikarilan(null);
            await liste.yenile();
        } catch (e) {
            showToast(getUserErrorMessage(e, hata), 'error');
        } finally {
            setKaydediliyor(false);
        }
    };
    const ekle = () => form && yap(async () => {
        const { tarama } = await sanctionApi.addCustomEntity({ ...form, kimlikNo: form.kimlikNo || undefined, dogumTarihi: form.tur === 'GERCEK' && form.dogumTarihi ? form.dogumTarihi : undefined });
        return tarama.eslesmeSayisi ? `Kayıt eklendi. Müşterilerde ${tarama.eslesmeSayisi} eşleşme bulundu.` : 'Kayıt eklendi. Müşterilerde eşleşme yok.';
    }, 'Kayıt eklenemedi.');
    const cikar = () => cikarilan && yap(async () => { await sanctionApi.removeCustomEntity(cikarilan.id, gerekce.trim()); return 'Kayıt listeden çıkarıldı.'; }, 'Kayıt çıkarılamadı.');
    const alan = (ad: keyof typeof BOS, deger: string) => setForm(f => f && { ...f, [ad]: deger });

    return (
        <div className="space-y-6">
            <PageTabs sekmeler="yaptirimListeleri" />
            <PageToolbar
                searchPlaceholder="Ad ya da gerekçe ara..." searchValue={liste.arama} onSearchChange={liste.setArama} onRefresh={liste.yenile}
                filters={<DataFilterPanel data={[]} onClear={liste.temizle} fields={[{ id: 'tur', label: 'Tür', accessor: () => null, value: liste.suzgec.tur, onChange: v => liste.suz('tur', v), staticOptions: TURLER }]} />}
                showAddButton addYetki="SANCTION:LIST_UPDATE" addButtonText="Yeni Kayıt" onAddClick={() => setForm(BOS)}
            />
            <DataTable<ListeKaydi>
                data={liste.veri?.items ?? []} rowKey="id"
                columns={[
                    { key: 'adSoyad', header: 'Ad', sortable: true, width: '260px', align: 'left', render: k => <span className="block min-w-[200px] text-sm font-semibold text-slate-900">{k.adSoyad}</span> },
                    { key: 'tur', header: 'Tür', sortable: true, width: '130px', render: k => <span className="whitespace-nowrap text-sm text-slate-600">{KAYIT_TURU[k.tur]}</span> },
                    { key: 'kimlikler', header: 'Kimlik No', sortable: false, width: '130px', render: k => <span className="text-sm tabular-nums text-slate-600">{k.kimlikler.join(', ') || '-'}</span> },
                    { key: 'aciklama', header: 'Gerekçe', sortable: false, grow: true, align: 'left', render: k => <span className="line-clamp-2 text-sm text-slate-600">{k.aciklama || '-'}</span> },
                    { key: 'ekleyen', header: 'Ekleyen', sortable: false, width: '160px', align: 'left', render: k => <span className="whitespace-nowrap text-sm text-slate-600">{k.ekleyen || '-'}</span> },
                    { key: 'created_at', header: 'Tarih', sortable: true, width: '120px', render: k => <DateDisplay date={k.created_at} className="text-sm text-slate-600" /> },
                    { key: 'actions', header: 'İşlemler', width: '90px', render: k => <TableActions items={[{ islem: 'cikar', yetki: 'SANCTION:LIST_UPDATE', onClick: () => { setGerekce(''); setCikarilan(k); } }]} /> },
                ]}
                emptyIcon={Shield} emptyTitle={liste.suzulu ? 'Kayıt bulunamadı' : 'Listede kayıt yok'} {...liste.tablo} totalItems={liste.veri?.total ?? 0} itemUnit="kayıt"
            />
            {form && (
                <Modal isOpen onClose={() => setForm(null)} title="Yeni Liste Kaydı" size="md" isBusy={kaydediliyor} footer={<ModalFooter onCancel={() => setForm(null)} onSubmit={ekle} submitYetki="SANCTION:LIST_UPDATE" loading={kaydediliyor} disabled={form.adSoyad.trim().length < 3 || form.gerekce.trim().length < 10} />}>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <CustomSelect label="Tür" required value={form.tur} onChange={v => alan('tur', v as string)} options={TURLER} />
                        <FormInput label={form.tur === 'GERCEK' ? 'Ad soyad' : 'Ünvan'} required maxLength={200} value={form.adSoyad} onChange={e => alan('adSoyad', e.target.value)} />
                        <FormInput label={form.tur === 'GERCEK' ? 'TCKN ya da pasaport no' : 'VKN'} maxLength={30} value={form.kimlikNo} onChange={e => alan('kimlikNo', e.target.value)} />
                        {form.tur === 'GERCEK' && <DatePicker label="Doğum tarihi" value={form.dogumTarihi} onChange={v => alan('dogumTarihi', v)} />}
                        <div className="sm:col-span-2"><FormTextarea label="Gerekçe" required rows={3} maxLength={1000} value={form.gerekce} onChange={e => alan('gerekce', e.target.value)} /></div>
                    </div>
                </Modal>
            )}
            {cikarilan && (
                <Modal isOpen onClose={() => setCikarilan(null)} title="Listeden Çıkar" altBaslik={cikarilan.adSoyad} size="sm" isBusy={kaydediliyor} footer={<ModalFooter onCancel={() => setCikarilan(null)} onSubmit={cikar} submitText="Çıkar" submitVariant="danger" loading={kaydediliyor} disabled={gerekce.trim().length < 10} />}>
                    <FormTextarea label="Gerekçe" required rows={3} maxLength={1000} value={gerekce} onChange={e => setGerekce(e.target.value)} />
                </Modal>
            )}
        </div>
    );
}

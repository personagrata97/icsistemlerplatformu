'use client';

import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FolderOpen, Plus } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DataTable, { type Column } from '@/components/ui/DataTable';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import KopyalaDugmesi from '@/components/ui/KopyalaDugmesi';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import OverflowTooltip from '@/components/ui/OverflowTooltip';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { kimNeZaman } from '@/lib/format-utils';
import { klasorApi, type DenetimKlasoru, type KlasorBilgisi, type KlasorListesi } from '@/lib/yazisma-api';
import { eksikler, yazin } from '@/lib/kapali';

/** Tarayıcı ağ klasörünü açamaz, o yüzden adresi kopyalanır. Kurumun https adresi yeni sekmede açılır. */
const webAdresi = (adres: string) => adres.startsWith('https://');

/** Denetimin ortak klasördeki çalışma dosyalarının yeri. Hiç bağlantı yoksa ve eklenemiyorsa bölüm görünmez. */
export default function KlasorBaglantilari({ denetimId, onDegisti }: { denetimId: string; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [veri, setVeri] = useState<KlasorListesi | null>(null);
    const [form, setForm] = useState<(KlasorBilgisi & { id?: string }) | null>(null);
    const [silinen, setSilinen] = useState<DenetimKlasoru | null>(null);
    const [bekliyor, setBekliyor] = useState(false);

    const oku = useCallback(() => klasorApi.liste(denetimId).then(setVeri).catch(h => showToast(getUserErrorMessage(h, 'Klasör bağlantıları okunamadı.'), 'error')), [denetimId, showToast]);
    useEffect(() => { oku(); }, [oku]);

    const yap = async (is: () => Promise<unknown>, mesaj: string) => {
        setBekliyor(true);
        try {
            await is();
            showToast(mesaj, 'success');
            setForm(null);
            setSilinen(null);
            oku();
            onDegisti();
        } catch (h) {
            showToast(getUserErrorMessage(h, 'İşlem tamamlanamadı.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    if (!veri || (!veri.items.length && (!veri.duzenlenebilir || !veri.kokler.length))) return null;

    const sutunlar: Column<DenetimKlasoru>[] = [
        { key: 'ad', header: 'Klasör', align: 'left', width: '280px', render: k => <div className="min-w-0"><p className="cell-title">{k.ad}</p>{k.aciklama && <p className="cell-subtitle">{k.aciklama}</p>}</div> },
        {
            key: 'adres', header: 'Adres', align: 'left', grow: true, render: k => (
                <div className="flex min-w-0 items-center gap-1">
                    {webAdresi(k.adres)
                        ? <a href={k.adres} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1.5 text-primary hover:underline"><OverflowTooltip content={k.adres} className="min-w-0">{k.adres}</OverflowTooltip><ExternalLink size={14} className="shrink-0" /></a>
                        : <span className="[overflow-wrap:anywhere]">{k.adres}</span>}
                    <KopyalaDugmesi deger={k.adres} ad="Klasör adresi" />
                </div>
            ),
        },
        { key: 'ekleyen', header: 'Ekleyen', render: k => kimNeZaman(k.ekleyen.displayName, k.created_at) },
        ...(veri.duzenlenebilir ? [{
            key: 'actions', render: (k: DenetimKlasoru) => <TableActions items={[
                { islem: 'duzenle', yetki: 'AUDIT:EDIT', onClick: () => setForm({ id: k.id, ad: k.ad, adres: k.adres, aciklama: k.aciklama ?? '' }) },
                { islem: 'sil', yetki: 'AUDIT:EDIT', onClick: () => setSilinen(k) },
            ]} />,
        } as Column<DenetimKlasoru>] : []),
    ];

    return (
        <>
            <DataTable
                title="Klasör Bağlantıları" description="Denetimin ortak klasörde duran dosyaları" icon={FolderOpen} columns={sutunlar} data={veri.items} rowKey="id"
                emptyIcon={FolderOpen} emptyTitle="Klasör bağlantısı yok" emptyDescription="Denetim dosyalarını ortak klasörde tutuyorsanız klasörün adresini buraya ekleyebilirsiniz."
                rightElement={veri.duzenlenebilir && veri.kokler.length > 0 ? <Button yetki="AUDIT:EDIT" size="sm" leftIcon={<Plus size={14} />} onClick={() => setForm({ ad: '', adres: '', aciklama: '' })}>Klasör Bağlantısı Ekle</Button> : undefined}
            />
            {form && (
                <Modal
                    isOpen size="md" isBusy={bekliyor} onClose={() => setForm(null)} title={form.id ? 'Klasör Bağlantısını Düzenle' : 'Klasör Bağlantısı Ekle'}
                    footer={<ModalFooter onCancel={() => setForm(null)} loading={bekliyor} disabled={eksikler(yazin(form.ad, 'Klasör adını'), yazin(form.adres, 'Klasör adresini'))} onSubmit={() => yap(() => klasorApi.kaydet(denetimId, form.id, { ad: form.ad, adres: form.adres, aciklama: form.aciklama }), 'Klasör bağlantısı kaydedildi.')} />}
                >
                    <div className="space-y-4">
                        <FormInput label="Klasör Adı" required maxLength={200} placeholder="Şube kasa kayıtları" value={form.ad} onChange={e => setForm({ ...form, ad: e.target.value })} />
                        <FormInput label="Klasör Adresi" required maxLength={1000} placeholder={`${veri.kokler[0]}${webAdresi(veri.kokler[0] ?? '') ? '/' : '\\'}Klasör`} helperText={`Kullanılabilecek adresler: ${veri.kokler.join(', ')}`} value={form.adres} onChange={e => setForm({ ...form, adres: e.target.value })} />
                        <FormTextarea label="Açıklama" rows={2} maxLength={500} value={form.aciklama} onChange={e => setForm({ ...form, aciklama: e.target.value })} />
                        <p className="text-xs text-slate-500">Bu klasörü bilgisayarında erişim yetkisi olanlar açabilir. Bulguya kanıt olarak koyacağınız dosyaları ayrıca sisteme yükleyin.</p>
                    </div>
                </Modal>
            )}
            <ConfirmModal
                isOpen={!!silinen} type="danger" title="Klasör Bağlantısını Sil" confirmText="Sil" isLoading={bekliyor} onClose={() => setSilinen(null)}
                message={`"${silinen?.ad ?? ''}" bağlantısı silinecek. Klasördeki dosyalar yerinde kalır.`} onConfirm={() => silinen && yap(() => klasorApi.sil(denetimId, silinen.id), 'Klasör bağlantısı silindi.')}
            />
        </>
    );
}

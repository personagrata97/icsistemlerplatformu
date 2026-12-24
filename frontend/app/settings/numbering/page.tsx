'use client';

import { useCallback, useEffect, useState } from 'react';
import { Hash } from 'lucide-react';
import { useToast } from '@/components/Toast';
import CodeBadge from '@/components/ui/CodeBadge';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageToolbar from '@/components/ui/PageToolbar';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { getUserErrorMessage } from '@/lib/error-utils';
import { MODULLER } from '@/lib/navigation';
import { NUMARA_BICIMLERI, numaraApi, numaraYaz, type NumaraDuzeni } from '@/lib/numara-api';

const modulAdi = (m: NumaraDuzeni['modul']) => (m === 'ethics' ? 'Etik Hat' : MODULLER[m].ad);
const HANELER = [2, 3, 4, 5, 6].map(h => ({ value: String(h), label: `${h} hane` }));

export default function KayitNumaralariSayfasi() {
    const { showToast } = useToast();
    const [satirlar, setSatirlar] = useState<NumaraDuzeni[]>([]);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [form, setForm] = useState<NumaraDuzeni | null>(null);
    const [isleniyor, setIsleniyor] = useState(false);

    const yukle = useCallback(async () => {
        setYukleniyor(true);
        try { setSatirlar(await numaraApi.liste()); }
        catch (e) { showToast(getUserErrorMessage(e, 'Kayıt numaraları yüklenemedi.'), 'error'); }
        finally { setYukleniyor(false); }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const kaydet = async () => {
        setIsleniyor(true);
        try {
            await numaraApi.kaydet(form!);
            setForm(null);
            showToast('Numara düzeni kaydedildi.', 'success');
            await yukle();
        } catch (e) { showToast(getUserErrorMessage(e, 'Numara düzeni kaydedilemedi.'), 'error'); }
        finally { setIsleniyor(false); }
    };

    const liste = useListe(satirlar, { ara: { kayitTuru: s => s.ad, kisaltma: s => s.onek }, suzgec: { modul: { deger: s => modulAdi(s.modul) } }, yenile: yukle });
    const onek = form?.onek.trim() ?? '';

    return (
        <>
            <PageToolbar cubuk={liste.cubuk} />
            <DataTable<NumaraDuzeni>
                data={liste.satirlar} rowKey="anahtar" loading={yukleniyor} emptyIcon={Hash} emptyTitle="Kayıt türü yok" paginated itemsPerPage={25} itemUnit="kayıt türü"
                columns={[
                    { key: 'ad', header: 'Kayıt Türü', sortable: true, align: 'left', render: s => <span className="cell-title">{s.ad}</span> },
                    { key: 'onek', header: 'Kısaltma', sortable: true, render: s => s.onekKaynagi ?? s.onek },
                    { key: 'ornek', header: 'Örnek Numara', render: s => <CodeBadge code={s.ornek} /> },
                    { key: 'modul', header: 'Modül', sortable: true, render: s => modulAdi(s.modul) },
                    { key: 'actions', render: s => s.duzenleyebilir && <TableActions items={[{ islem: 'duzenle', onClick: () => setForm(s) }]} /> },
                ]}
                {...liste.tablo}
            />
            {form && (
                <Modal
                    isOpen size="md" onClose={() => setForm(null)} title="Numara Düzeni" altBaslik={form.ad}
                    footer={<ModalFooter onCancel={() => setForm(null)} submitText="Kaydet" loading={isleniyor} disabled={onek.length < 2} onSubmit={kaydet} />}
                >
                    <div className="space-y-4">
                        {form.onekKaynagi
                            ? <p className="text-sm text-slate-600">Bulgu numarası, denetlenen birimin koduyla başlar. Birim kodunu Denetim Evreni ekranından değiştirebilirsiniz.</p>
                            : <FormInput label="Kısaltma" required maxLength={5} value={form.onek} onChange={e => setForm({ ...form, onek: e.target.value.toLocaleUpperCase('tr-TR') })} />}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <CustomSelect
                                label="Biçim" value={form.bicim} onChange={v => setForm({ ...form, bicim: String(v) })}
                                options={NUMARA_BICIMLERI.map(b => ({ value: b, label: b.replace('{ÖNEK}', 'Kısaltma').replace('{YIL}', 'Yıl').replace('{SIRA}', 'Sıra') }))}
                            />
                            <CustomSelect label="Sıra Numarası" value={String(form.hane)} onChange={v => setForm({ ...form, hane: Number(v) })} options={HANELER} />
                        </div>
                        <div className="flex items-center gap-3 text-sm text-slate-600">Yeni kayıtların numarası <CodeBadge code={numaraYaz({ ...form, onek: onek || '…' })} /></div>
                        <p className="text-xs text-slate-500">Önceki kayıtların numarası değişmez.</p>
                    </div>
                </Modal>
            )}
        </>
    );
}

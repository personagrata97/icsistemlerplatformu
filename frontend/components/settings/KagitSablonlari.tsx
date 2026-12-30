'use client';

import { useCallback, useEffect, useState } from 'react';
import { FileText, Plus } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DataTable from '@/components/ui/DataTable';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { sablonApi, type Sablon } from '@/lib/kagit-api';
import { eksikler, yazin } from '@/lib/kapali';

const DUZENLEYEN = ['AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH'] as const;

function SablonPenceresi({ sablon, onClose, onKaydedildi }: { sablon: Sablon | null; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const [dosya, setDosya] = useState<File | null>(null);
    const [ad, setAd] = useState(sablon?.ad ?? '');
    const [aciklama, setAciklama] = useState(sablon?.aciklama ?? '');
    const [bekliyor, setBekliyor] = useState(false);
    const kaydet = async () => {
        setBekliyor(true);
        try {
            await sablonApi.kaydet(sablon?.id ?? null, dosya, { ad, aciklama });
            showToast('Şablon kaydedildi.', 'success');
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Şablon kaydedilemedi.'), 'error');
            setBekliyor(false);
        }
    };
    return (
        <Modal isOpen onClose={onClose} title={sablon ? 'Şablonu Düzenle' : 'Yeni Şablon'} altBaslik={sablon?.ad} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} loading={bekliyor} disabled={eksikler(yazin(ad, 'Şablonun adını'), !sablon && !dosya && 'Dosya seçin.')} submitText="Kaydet" onSubmit={kaydet} />}>
            <div className="space-y-5">
                <FormInput label="Şablonun Adı" required maxLength={150} value={ad} onChange={e => setAd(e.target.value)} />
                <FormTextarea label="Açıklama" rows={2} maxLength={500} value={aciklama} onChange={e => setAciklama(e.target.value)} />
                <FileUpload label={sablon ? 'Yeni Dosya (Word ya da Excel)' : 'Dosya (Word ya da Excel)'} required={!sablon} multiple={false} maxSizeMB={50} accept=".docx,.xlsx,.doc,.xls" onFileSelect={d => setDosya(d?.[0] ?? null)} />
            </div>
        </Modal>
    );
}

/** Müfettişlerin yeni çalışma kâğıdına başlarken seçtiği dosyalar */
export default function KagitSablonlari() {
    const { showToast } = useToast();
    const [sablonlar, setSablonlar] = useState<Sablon[] | null>(null);
    const [duzenlenen, setDuzenlenen] = useState<Sablon | 'yeni' | null>(null);
    const [silinen, setSilinen] = useState<Sablon | null>(null);
    const [bekliyor, setBekliyor] = useState(false);
    const oku = useCallback(() => {
        sablonApi.liste().then(setSablonlar).catch(e => { setSablonlar([]); showToast(getUserErrorMessage(e, 'Şablonlar yüklenemedi.'), 'error'); });
    }, [showToast]);
    useEffect(() => { oku(); }, [oku]);

    const sil = async () => {
        if (!silinen) return;
        setBekliyor(true);
        try { await sablonApi.sil(silinen.id); showToast('Şablon silindi.', 'success'); setSilinen(null); oku(); } catch (e) { showToast(getUserErrorMessage(e, 'Şablon silinemedi.'), 'error'); } finally { setBekliyor(false); }
    };
    return (
        <>
            <DataTable
                title="Çalışma Kâğıdı Şablonları" icon={FileText} data={sablonlar ?? []} loading={!sablonlar} rowKey="id"
                rightElement={<Button size="sm" yetki={DUZENLEYEN} leftIcon={<Plus size={14} />} onClick={() => setDuzenlenen('yeni')}>Yeni Şablon</Button>}
                columns={[
                    { key: 'ad', header: 'Şablon', align: 'left', render: s => <div><p className="cell-title">{s.ad}</p>{s.aciklama && <p className="cell-subtitle">{s.aciklama}</p>}</div> },
                    { key: 'tur', header: 'Dosya' },
                    {
                        key: 'actions', render: s => (s.degisebilir ? (
                            <TableActions items={[
                                { islem: 'duzenle', yetki: DUZENLEYEN, onClick: () => setDuzenlenen(s) },
                                { islem: 'indir', onClick: () => { sablonApi.indir(s).catch(e => showToast(getUserErrorMessage(e, 'Şablon indirilemedi.'), 'error')); } },
                                { islem: 'sil', yetki: DUZENLEYEN, onClick: () => setSilinen(s) },
                            ]} />
                        ) : <span className="text-xs text-slate-500">Hazır</span>),
                    },
                ]}
            />
            {duzenlenen && <SablonPenceresi sablon={duzenlenen === 'yeni' ? null : duzenlenen} onClose={() => setDuzenlenen(null)} onKaydedildi={() => { setDuzenlenen(null); oku(); }} />}
            <ConfirmModal isOpen={!!silinen} type="danger" title="Şablonu Sil" confirmText="Sil" isLoading={bekliyor} onClose={() => setSilinen(null)} onConfirm={sil}
                message={`${silinen?.ad ?? ''} silinecek. Bu şablondan açılmış çalışma kâğıtları etkilenmez.`} />
        </>
    );
}

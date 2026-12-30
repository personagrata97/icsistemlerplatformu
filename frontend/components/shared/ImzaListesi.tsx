'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DateDisplay from '@/components/ui/DateDisplay';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PersonCell from '@/components/ui/PersonCell';
import StatusBadge from '@/components/ui/StatusBadge';
import { getUserErrorMessage } from '@/lib/error-utils';
import { IMZA, imzaApi, type BelgeImzasi, type Imza } from '@/lib/imza-api';
import { yazin } from '@/lib/kapali';

/** Belgeyi imzalayacak kişiler ve imzaları; imzalayamayacak kişiyi yönetici gerekçeyle çıkarır */
export default function ImzaListesi({ belge, onDegisti }: { belge: BelgeImzasi; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [cikan, setCikan] = useState<Imza | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [mesgul, setMesgul] = useState(false);
    const kalan = belge.imzalar.filter(i => !i.cikarmaGerekcesi).length;

    const cikar = async () => {
        setMesgul(true);
        try {
            await imzaApi.cikar(belge.id, cikan!.id, gerekce.trim());
            showToast('Kişi imza listesinden çıkarıldı.', 'success');
            setCikan(null);
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kişi çıkarılamadı.'), 'error');
        } finally {
            setMesgul(false);
        }
    };

    return (
        <>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {belge.imzalar.map(i => (
                    <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <div className="min-w-0">
                            <PersonCell name={i.ad ?? i.unvan} title={i.ad ? [i.unvan, i.makam].filter(Boolean).join(', ') : undefined} size="sm" genis />
                            {i.aciklama && <p className="mt-1.5 text-sm text-slate-700">{i.aciklama}</p>}
                            {i.cikarmaGerekcesi && <p className="mt-1 text-xs text-slate-500">{i.cikarmaGerekcesi}</p>}
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                            {i.imzaTarihi && <DateDisplay value={i.imzaTarihi} format="datetime" className="text-xs text-slate-600" />}
                            {!i.imzaTarihi && !i.cikarmaGerekcesi && belge.yonetebilir && kalan > 1 && <Button variant="ghost" size="sm" onClick={() => { setGerekce(''); setCikan(i); }}>Çıkar</Button>}
                            <StatusBadge size="sm" value={i.cikarmaGerekcesi ? 'Listeden Çıkarıldı' : i.imzaTarihi ? IMZA.TAMAM : IMZA.BEKLIYOR} />
                        </div>
                    </li>
                ))}
            </ul>
            {cikan && (
                <Modal
                    isOpen onClose={() => setCikan(null)} isBusy={mesgul} size="sm" title="İmza Listesinden Çıkar" altBaslik={cikan.ad ?? cikan.unvan}
                    footer={<ModalFooter onCancel={() => setCikan(null)} submitText="Çıkar" submitVariant="danger" onSubmit={cikar} loading={mesgul} disabled={yazin(gerekce, 'Gerekçeyi', 1)} />}
                >
                    <FormTextarea label="Gerekçe" required rows={3} maxLength={500} value={gerekce} onChange={e => setGerekce(e.target.value)} />
                </Modal>
            )}
        </>
    );
}

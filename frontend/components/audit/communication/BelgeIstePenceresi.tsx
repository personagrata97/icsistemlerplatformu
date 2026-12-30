'use client';

import { useCallback, useState } from 'react';
import { Plus, X } from 'lucide-react';
import BirimKisiSecimi, { type BirimKisi } from '@/components/shared/BirimKisiSecimi';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DatePicker from '@/components/ui/DatePicker';
import FieldLabel from '@/components/ui/FieldLabel';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { belgeTalebiApi, type IstenenBelge } from '@/lib/belge-talebi-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { eksikler } from '@/lib/kapali';

const EN_COK = 50, BOS: IstenenBelge = { ad: '', aciklama: '' };

/** Bir birimden aynı son günle bir ya da birkaç belge isteme */
export default function BelgeIstePenceresi({ denetimId, onClose, onIstendi }: { denetimId: string; onClose: () => void; onIstendi: () => void }) {
    const { showToast } = useToast();
    const [secim, setSecim] = useState<BirimKisi>({ birim: '', kisiId: null });
    const [gizli, setGizli] = useState(false), [sonTarih, setSonTarih] = useState(''), [belgeler, setBelgeler] = useState([BOS]), [bekliyor, setBekliyor] = useState(false);

    /** Denetlenen birim yanıt verebiliyorsa seçili gelir. */
    const oku = useCallback(async () => {
        const s = await belgeTalebiApi.secenekler(denetimId);
        setGizli(s.gizli);
        if (s.birimler.some(b => b.birim === s.birim && b.kisiler.length)) setSecim(o => (o.birim ? o : { birim: s.birim!, kisiId: null }));
        return s.birimler;
    }, [denetimId]);
    const yaz = (i: number, b: Partial<IstenenBelge>) => setBelgeler(l => l.map((x, n) => (n === i ? { ...x, ...b } : x)));
    /** Excel'den kopyalanan liste satır satır dağıtılır; ikinci sütun açıklamadır. */
    const yapistir = (i: number, e: React.ClipboardEvent) => {
        const satirlar = e.clipboardData.getData('text').split(/\r?\n/).filter(s => s.trim());
        if (satirlar.length < 2) return;
        e.preventDefault();
        const gelen = satirlar.map(s => { const [ad, ...kalan] = s.split('\t').map(x => x.trim()); return { ad: ad.slice(0, 200), aciklama: kalan.filter(Boolean).join(', ').slice(0, 1000) }; });
        setBelgeler(l => [...l.slice(0, i), ...gelen, ...l.slice(i + 1)].slice(0, EN_COK));
        if (belgeler.length - 1 + gelen.length > EN_COK) showToast(`Bir seferde en çok ${EN_COK} belge istenir, listenin kalanı alınmadı.`, 'warning');
    };
    const dolu = belgeler.filter(b => b.ad.trim() || b.aciklama.trim());
    const gonder = async () => {
        setBekliyor(true);
        try {
            await belgeTalebiApi.iste(denetimId, { ...secim, sonTarih, belgeler: dolu });
            showToast('Belge talebi birime gönderildi.', 'success');
            onIstendi();
        } catch (h) {
            showToast(getUserErrorMessage(h, 'Belge istenemedi.'), 'error');
            setBekliyor(false);
        }
    };
    return (
        <Modal
            isOpen size="xl" title="Belge İste" isBusy={bekliyor} onClose={onClose}
            footer={<ModalFooter onCancel={onClose} onSubmit={gonder} submitText="Birime Gönder" loading={bekliyor} disabled={eksikler(!secim.birim && 'Birimi seçin.', gizli && !!secim.birim && !secim.kisiId && 'Sorumlu kişiyi seçin.', !sonTarih && 'Son günü seçin.', (!dolu.length || dolu.some(b => !b.ad.trim())) && 'İstediğiniz belgenin adını yazın.')} />}
        >
            <div className="space-y-4">
                {gizli && <Alert variant="info" size="sm" title="Talep yalnızca seçtiğiniz kişiye gider" description="Bu denetim gizli olduğu için birimin öteki çalışanları talebi görmez, talepte denetimin adı yazmaz." />}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <BirimKisiSecimi className="contents" oku={oku} value={secim} kisiZorunlu={gizli} onChange={setSecim} />
                    <DatePicker label="Son Gün" required value={sonTarih} onChange={setSonTarih} />
                </div>
                <div>
                    <FieldLabel label="İstenen Belgeler" required />
                    <div className="space-y-2">
                        {belgeler.map((b, i) => (
                            <div key={i} className="grid grid-cols-[1fr_auto] items-center gap-2 sm:grid-cols-[1fr_1fr_auto]">
                                <FormInput aria-label={`${i + 1}. belge`} placeholder="Belgenin adı" maxLength={200} value={b.ad} onChange={e => yaz(i, { ad: e.target.value })} onPaste={e => yapistir(i, e)} />
                                <FormInput className="col-start-1 sm:col-start-auto" aria-label={`${i + 1}. belgenin açıklaması`} placeholder="Açıklama (dönem, kapsam)" maxLength={1000} value={b.aciklama} onChange={e => yaz(i, { aciklama: e.target.value })} />
                                <Button variant="ghost" size="sm" className="row-start-1 col-start-2 sm:row-start-auto sm:col-start-auto" aria-label={`${i + 1}. belgeyi çıkar`} disabled={belgeler.length === 1 && 'En az bir belge gerekir.'} onClick={() => setBelgeler(l => l.filter((_, n) => n !== i))}><X size={16} /></Button>
                            </div>
                        ))}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                        <Button size="sm" variant="secondary" leftIcon={<Plus size={14} />} disabled={belgeler.length >= EN_COK && `Bir seferde en çok ${EN_COK} belge istenir.`} onClick={() => setBelgeler(l => [...l, BOS])}>Belge Ekle</Button>
                        <p className="text-xs text-slate-500">Listeniz Excel’deyse satırları kopyalayıp belgenin adı kutusuna yapıştırabilirsiniz.</p>
                    </div>
                </div>
            </div>
        </Modal>
    );
}

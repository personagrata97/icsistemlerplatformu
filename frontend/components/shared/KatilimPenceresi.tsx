'use client';

import { useState } from 'react';
import UcretAlani, { ucretEksik, ucretMetni, ucretSatirlari } from '@/components/shared/ozluk/UcretAlani';
import { useToast } from '@/components/Toast';
import Checkbox from '@/components/ui/Checkbox';
import DateDisplay from '@/components/ui/DateDisplay';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StatusBadge from '@/components/ui/StatusBadge';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import { EGITIM, KATILIM_BEKLIYOR } from '@/lib/egitim-api';
import { ekipApi, type EkipEgitimi, type EkipModulu } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { DEGISIKLIK_YOK } from '@/lib/kapali';

const SIRA: Record<string, number> = { [EGITIM.PLANLANDI]: 1, [KATILIM_BEKLIYOR]: 2, [EGITIM.TAMAM]: 3 };

/** Ekibe verilen eğitim. Yönetici bittikten sonra kimlerin katıldığını buradan kaydeder ve düzeltir. */
export default function KatilimPenceresi({ modul, egitim: e, onKapat, onKaydedildi }: { modul: EkipModulu; egitim: EkipEgitimi; onKapat: () => void; onKaydedildi: () => Promise<unknown> }) {
    const { showToast } = useToast();
    // Katılım girilmeden önce kimse işaretli gelmez, yönetici katılanları kendisi işaretler.
    const bekliyor = e.status === KATILIM_BEKLIYOR, ilk = bekliyor ? [] : e.katilimcilar.filter(k => k.durum !== EGITIM.KATILMADI).map(k => k.id);
    const [katilan, setKatilan] = useState(ilk);
    const ilkUcret = ucretMetni(e.ucret ?? e.tahminiUcret), [ucret, setUcret] = useState(ilkUcret);
    const [mesgul, setMesgul] = useState(false);
    const degisti = ucret !== ilkUcret || katilan.length !== ilk.length || katilan.some(k => !ilk.includes(k));

    const kaydet = async () => {
        setMesgul(true);
        try {
            await ekipApi.egitimKatilimi(modul, e.id, katilan, ucret!);
            showToast('Katılım kaydedildi.', 'success');
            onKapat();
            await onKaydedildi();
        } catch (h) {
            showToast(getUserErrorMessage(h, 'Katılım kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="lg" title="Ekip Eğitimi" altBaslik={e.name}
            footer={e.katilimGirilebilir ? <ModalFooter onCancel={onKapat} submitText="Katılımı Kaydet" onSubmit={kaydet} loading={mesgul} disabled={ucretEksik(ucret) || (!bekliyor && !degisti && DEGISIKLIK_YOK)} /> : <ModalFooter onCancel={onKapat} cancelText="Kapat" />}
        >
            <div className="space-y-4">
                {e.status === EGITIM.IPTAL
                    ? <WorkflowStepper steps={['Ekibe Atandı', { label: 'İptal Edildi', olumsuz: true }]} currentIndex={1} />
                    : <WorkflowStepper steps={['Ekibe Atandı', 'Eğitim', 'Katılım Kaydı', 'Tamamlandı']} currentIndex={SIRA[e.status] ?? 1} />}
                <DetailMetaGrid items={[
                    { label: 'Eğitimi Veren Kurum', value: e.provider ?? '-' }, { label: 'Tarih', value: <DateDisplay value={e.startDate} endDate={e.endDate} className="text-xs" /> },
                    { label: 'Süre', value: e.hours ? `${e.hours} saat` : '-' }, { label: 'Durum', value: <StatusBadge value={e.status} size="sm" /> },
                    ...ucretSatirlari(e),
                ]} />
                {e.katilimGirilebilir && <UcretAlani soru="Şirket ücret ödedi mi?" etiket="Ödenen Toplam Ücret" aciklama="Bütün katılımcılar için, KDV dahil" deger={ucret} onDegis={setUcret} />}
                <div>
                    <div className="flex items-center justify-between gap-3 text-xs">
                        <p className="font-semibold text-slate-700">{e.katilimGirilebilir ? 'Katılanları işaretleyin' : 'Katılımcılar'}</p>
                        {e.katilimGirilebilir && <span className="tabular-nums text-slate-500">{e.katilimcilar.length} kişiden {katilan.length} kişi katıldı</span>}
                    </div>
                    <ul className="mt-1.5 divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {e.katilimcilar.map(k => (
                            <li key={k.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs text-slate-800">
                                {e.katilimGirilebilir
                                    ? <Checkbox checked={katilan.includes(k.id)} onChange={v => setKatilan(l => (v ? [...l, k.id] : l.filter(x => x !== k.id)))} label={k.displayName} />
                                    : <span className="font-medium">{k.displayName}</span>}
                                <StatusBadge value={k.durum} size="sm" />
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </Modal>
    );
}

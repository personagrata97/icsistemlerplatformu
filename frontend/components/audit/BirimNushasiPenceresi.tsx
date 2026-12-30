'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { auditApi } from '@/lib/audit-api';
import { getAuditCode } from '@/lib/audit-utils';
import { belgeIndir, nushaBirimleri, type BelgeBicimi } from '@/lib/belgeler';
import { DENETIM } from '@/lib/denetim-durumu';
import { getUserErrorMessage } from '@/lib/error-utils';

/** Denetim raporunun tek birime verilecek nüshası; yalnızca o birime tebliğ edilmiş bulguları içerir. */
export default function BirimNushasiPenceresi({ denetim, onClose }: { denetim?: { id: string; title: string }; onClose: () => void }) {
    const { showToast } = useToast();
    const [denetimler, setDenetimler] = useState<{ value: string; label: string }[] | null>(null);
    const [denetimId, setDenetimId] = useState(denetim?.id ?? '');
    const [birimler, setBirimler] = useState<string[] | null>(null);
    const [birim, setBirim] = useState('');
    const [bicim, setBicim] = useState<BelgeBicimi>('pdf');
    const [bekliyor, setBekliyor] = useState(false);

    useEffect(() => {
        if (denetim) return;
        auditApi.getAudits({ pageSize: 1000 }).then((r: any) => setDenetimler((r?.items ?? r ?? [])
            .filter((d: any) => ![DENETIM.TASLAK, DENETIM.PLANLANDI, DENETIM.IPTAL].includes(d.status))
            .map((d: any) => ({ value: d.id, label: `${getAuditCode(d)} - ${d.title}` }))))
            .catch(e => showToast(getUserErrorMessage(e, 'Denetimler yüklenemedi.'), 'error'));
    }, [denetim, showToast]);
    useEffect(() => {
        setBirim(''); setBirimler(null);
        if (!denetimId) return;
        let gecerli = true;
        nushaBirimleri(denetimId).then(l => { if (gecerli) { setBirimler(l); setBirim(l.length === 1 ? l[0] : ''); } })
            .catch(e => { if (gecerli) showToast(getUserErrorMessage(e, 'Birimler yüklenemedi.'), 'error'); });
        return () => { gecerli = false; };
    }, [denetimId, showToast]);

    const indir = async () => {
        setBekliyor(true);
        try {
            await belgeIndir.denetim(denetimId, { birim, bicim });
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Birim raporu indirilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title="Birim Raporu" altBaslik={denetim?.title} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} onSubmit={indir} submitText="İndir" loading={bekliyor} disabled={!birim && 'Birim seçin.'} />}
        >
            <div className="space-y-5">
                {!denetim && <CustomSelect label="Denetim" required value={denetimId} onChange={v => setDenetimId(v as string)} options={denetimler ?? []} placeholder={denetimler ? 'Denetim seçin' : 'Yükleniyor...'} />}
                <CustomSelect
                    label="Birim" required value={birim} onChange={v => setBirim(v as string)} options={(birimler ?? []).map(b => ({ value: b, label: b }))} disabled={!!birimler && !birimler.length && 'Bu denetimde birim raporu alınabilecek bulgu yok.'} bekle={!birimler}
                    placeholder={!denetimId ? 'Önce denetim seçin' : !birimler ? 'Yükleniyor...' : birimler.length ? 'Birim seçin' : 'Tebliğ edilmiş bulgusu olan birim yok'}
                />
                <CustomSelect label="Dosya Biçimi" value={bicim} onChange={v => setBicim(v as BelgeBicimi)} options={[{ value: 'pdf', label: 'PDF' }, { value: 'docx', label: 'Word' }]} />
                <p className="text-xs text-slate-500">Raporda yalnızca bu birime tebliğ edilen bulgular yer alır. Gizli bulgular ve denetim görüşü yazılmaz.</p>
            </div>
        </Modal>
    );
}

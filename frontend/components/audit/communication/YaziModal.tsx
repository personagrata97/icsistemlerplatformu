'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import GonderimBilgisi, { type Alicilar } from '@/components/audit/communication/GonderimBilgisi';
import { useToast } from '@/components/Toast';
import { auditApi, type DenetimYazisi, type YaziTaslagi } from '@/lib/audit-api';
import { belgeIndir } from '@/lib/belgeler';
import { getUserErrorMessage } from '@/lib/error-utils';
import { YAZI_TURLERI, yaziTuruAdi } from '@/lib/yazi-turleri';
import { eksikler, yazin } from '@/lib/kapali';

/** Resmî yazı: hazır metin türüne göre gelir, değiştirilebilir; e-postada ve PDF'te penceredeki metin yer alır. */
export default function YaziModal({ audit, yazi, tur, onClose, onKaydedildi }: { audit: any; yazi?: DenetimYazisi; tur: string; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const [form, setForm] = useState({ type: yazi?.type === 'NOTIFICATION' ? 'OPENING_SCOPE_LETTER' : yazi?.type ?? tur, subject: yazi?.subject ?? '', content: yazi?.content ?? '' });
    const [taslak, setTaslak] = useState<YaziTaslagi | null>(null);
    const [epostayla, setEpostayla] = useState(true);
    const [bekliyor, setBekliyor] = useState<'taslak' | 'gonder' | null>(null);
    const [pdf, setPdf] = useState(false);
    /** Pencereye en son gelen hazır metin; kullanıcı değiştirdiyse yeni tür metni ezmez. */
    const hazir = useRef(yazi ? null : { subject: '', content: '' });

    useEffect(() => {
        let gecerli = true;
        setTaslak(null);
        auditApi.yaziTaslagi(audit.id, form.type).then(t => {
            if (!gecerli) return;
            setTaslak(t);
            setForm(f => {
                const onceki = hazir.current;
                if (!onceki || f.subject !== onceki.subject || f.content !== onceki.content) return f;
                hazir.current = { subject: t.konu, content: t.metin };
                return { ...f, ...hazir.current };
            });
        }).catch(e => { if (gecerli) { showToast(getUserErrorMessage(e, 'Hazır metin okunamadı.'), 'error'); setTaslak({ konu: '', metin: '', kime: [], bilgi: [], eksik: 'Alıcılar okunamadı.' }); } });
        return () => { gecerli = false; };
    }, [audit.id, form.type, showToast]);

    const kaydet = async (gonder: boolean) => {
        setBekliyor(gonder ? 'gonder' : 'taslak');
        try {
            const veri = { ...form, status: gonder ? 'Gönderildi' : 'Taslak', epostayla: gonder && epostayla && !taslak?.eksik };
            if (yazi) await auditApi.updateAuditCommunication(audit.id, yazi.id, veri);
            else await auditApi.createAuditCommunication(audit.id, veri);
            showToast(!gonder ? 'Yazı taslak olarak kaydedildi.' : veri.epostayla ? 'Yazı e-postayla gönderildi.' : 'Yazı gönderildi olarak kaydedildi.', 'success');
            onKaydedildi();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Yazı kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(null);
        }
    };
    const pdfIndir = async () => {
        setPdf(true);
        try {
            await belgeIndir.yazi(audit.id, { ad: form.type === 'OTHER' ? form.subject : yaziTuruAdi(form.type), metin: form.content });
        } catch (e) {
            showToast(getUserErrorMessage(e, 'PDF hazırlanamadı.'), 'error');
        } finally {
            setPdf(false);
        }
    };
    const eksik = eksikler(yazin(form.subject, 'Konuyu'), yazin(form.content, 'Yazının metnini'));
    const kisiler: Alicilar | null = taslak;

    return (
        <Modal
            isOpen size="lg" isBusy={!!bekliyor} onClose={onClose} title={yazi ? 'Yazıyı Düzenle' : 'Yeni Yazı'} altBaslik={audit.title}
            footer={
                <ModalFooter
                    onCancel={onClose} onSubmit={() => kaydet(true)} submitText={epostayla && !taslak?.eksik ? 'E-postayla Gönder' : 'Gönderildi Olarak Kaydet'} loading={bekliyor === 'gonder'} bekle={!!bekliyor || !taslak} disabled={eksik}
                    extraLeft={<Button variant="secondary" isLoading={pdf} disabled={eksik} leftIcon={<Download size={16} />} onClick={pdfIndir}>PDF İndir</Button>}
                >
                    <Button variant="secondary" isLoading={bekliyor === 'taslak'} bekle={!!bekliyor} disabled={eksik} onClick={() => kaydet(false)}>Taslağı Kaydet</Button>
                </ModalFooter>
            }
        >
            <div className="space-y-5">
                <CustomSelect label="Yazı Türü" required value={form.type} options={Object.entries(YAZI_TURLERI).map(([value, label]) => ({ value, label }))} onChange={v => setForm({ ...form, type: v as string })} />
                {!taslak && !form.content ? <LoadingState message="Hazır metin yükleniyor..." /> : (
                    <>
                        <FormInput label="Konu" required maxLength={500} value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} />
                        <FormTextarea label="Metin" required rows={15} maxLength={20000} value={form.content} onChange={e => setForm({ ...form, content: e.target.value })} />
                    </>
                )}
                {kisiler && <GonderimBilgisi alicilar={kisiler} acik={epostayla} onDegis={setEpostayla} kapaliyken="Yazı yalnızca gönderildi olarak kaydedilir, e-posta gitmez." />}
                <p className="text-xs text-slate-500">Gönderdikten sonra yazıyı değiştirmek için gerekçeyle taslağa almanız gerekir.</p>
            </div>
        </Modal>
    );
}

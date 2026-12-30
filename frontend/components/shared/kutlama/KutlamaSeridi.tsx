'use client';

import { useEffect, useState } from 'react';
import { PartyPopper } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { Avatar } from '@/components/ui/PersonCell';
import { getUserErrorMessage } from '@/lib/error-utils';
import { getPhotoUrl } from '@/lib/format-utils';
import { kutlamaApi, type EkipKutlamasi, type KutlamaTuru } from '@/lib/kutlama-api';
import { yazin } from '@/lib/kapali';

/** Yazacak söz bulamayana başlangıç; gönderen değiştirebilir. */
const HAZIR: Record<KutlamaTuru, string[]> = {
    DOGUM_GUNU: ['İyi ki doğdun!', 'Nice mutlu yaşlara!', 'Doğum günün kutlu olsun, pasta nerede?'],
    KIDEM: ['Nice yıllara!', 'İyi ki aynı ekipteyiz.', 'Zaman ne çabuk geçmiş, tebrikler!'],
    TERFI: ['Hayırlı olsun!', 'Çok sevindim, tebrikler!', 'Hak ettin, yolun açık olsun.'],
};

/** Aynı birimdeki arkadaşların kutlamaları; kutlama yoksa yer kaplamaz. */
export default function KutlamaSeridi({ modul }: { modul: string }) {
    const { showToast } = useToast();
    const [liste, setListe] = useState<EkipKutlamasi[]>([]);
    const [secilen, setSecilen] = useState<EkipKutlamasi | null>(null);
    const [mesaj, setMesaj] = useState('');
    const [mesgul, setMesgul] = useState(false);
    useEffect(() => { kutlamaApi.oku().then(k => setListe(k.ekip)).catch(() => undefined); }, []);
    if (!liste.length) return null;

    const gonder = async () => {
        if (!secilen || !mesaj.trim()) return;
        setMesgul(true);
        try {
            await kutlamaApi.tebrikEt(secilen.anahtar, mesaj, modul);
            setListe(l => l.map(x => (x.anahtar === secilen.anahtar ? { ...x, tebrikEdildi: true } : x)));
            setSecilen(null);
            showToast('Mesajınız iletildi.', 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Mesajınız iletilemedi.'), 'error');
        } finally {
            setMesgul(false);
        }
    };

    return (
        <section aria-label="Kutlamalar" className="mb-6 flex gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600"><PartyPopper size={18} /></span>
            <ul className="min-w-0 flex-1 space-y-3">
                {liste.map(k => (
                    <li key={k.anahtar} className="flex flex-wrap items-center gap-3">
                        <Avatar ad={k.kisi.displayName} foto={getPhotoUrl(k.kisi.photoUrl ?? undefined) || undefined} />
                        <p className="min-w-0 flex-1 text-sm font-medium text-slate-800">{k.cumle}</p>
                        <Button size="sm" variant="secondary" disabled={k.tebrikEdildi && 'Mesajınızı gönderdiniz.'} onClick={() => { setMesaj(''); setSecilen(k); }}>{k.tebrikEdildi ? 'Kutladınız' : 'Kutla'}</Button>
                    </li>
                ))}
            </ul>
            {secilen && (
                <Modal
                    isOpen onClose={() => setSecilen(null)} title="Kutla" altBaslik={secilen.cumle} size="md" isBusy={mesgul}
                    footer={<ModalFooter onCancel={() => setSecilen(null)} submitText="Gönder" onSubmit={gonder} loading={mesgul} disabled={yazin(mesaj, 'Mesajınızı')} />}
                >
                    <div className="space-y-4">
                        <FormTextarea label="Mesajınız" rows={3} maxLength={300} value={mesaj} onChange={e => setMesaj(e.target.value)} />
                        <div className="flex flex-wrap gap-2">
                            {HAZIR[secilen.tur].map(h => <Button key={h} type="button" size="sm" variant="secondary" onClick={() => setMesaj(h)}>{h}</Button>)}
                        </div>
                    </div>
                </Modal>
            )}
        </section>
    );
}

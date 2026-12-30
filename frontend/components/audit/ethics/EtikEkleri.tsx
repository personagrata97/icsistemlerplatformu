'use client';

import React, { useState } from 'react';
import { FileText, Plus } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import { FileUpload } from '@/components/ui/FileUpload';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import TableActions from '@/components/ui/TableActions';
import { dosyaAc, dosyaIndir } from '@/lib/dosya-indir';
import { getUserErrorMessage } from '@/lib/error-utils';
import { ETIK_UZANTILARI } from '@/lib/etik-api';
import { dosyaBoyutu, kimNeZaman } from '@/lib/format-utils';

interface Ek { id: string; ad: string; boyut: number | null; yukleyen: string; tarih: string; oku: () => Promise<Blob> }
interface EtikEkleriProps { ekler: Ek[]; bosMetin: string; altBaslik?: string; /** Verilmezse dosya eklenemez */ yukle?: (dosya: File) => Promise<unknown>; enBuyuk: number; uyari?: string; onEklendi: () => void }

/** Tarayıcının kendisinin gösterebildiği dosyalar */
const GORUNTULENIR = /\.(pdf|png|jpe?g)$/i;

/** Bildirimin dosyaları. Kurumun ve bildirim sahibinin ekranında aynıdır. */
export default function EtikEkleri({ ekler, bosMetin, altBaslik, yukle, enBuyuk, uyari, onEklendi }: EtikEkleriProps) {
    const { showToast } = useToast();
    const [acik, setAcik] = useState(false);
    const [dosyalar, setDosyalar] = useState<File[]>([]);
    const [bekliyor, setBekliyor] = useState(false);
    const ac = async (e: Ek, goster: boolean) => {
        try { const icerik = await e.oku(); if (goster) dosyaAc(icerik); else dosyaIndir(icerik, e.ad); } catch (h) { showToast(getUserErrorMessage(h, 'Dosya açılamadı.'), 'error'); }
    };
    const ekle = async () => {
        setBekliyor(true);
        const kalan: File[] = [];
        for (const d of dosyalar) {
            try { await yukle!(d); } catch (h) { kalan.push(d); showToast(`${d.name}: ${getUserErrorMessage(h, 'eklenemedi.')}`, 'error'); }
        }
        setBekliyor(false);
        setDosyalar([]);
        setAcik(false);
        if (kalan.length < dosyalar.length) showToast(`${dosyalar.length - kalan.length} dosya eklendi.`, 'success');
        onEklendi();
    };
    return (
        <div className="space-y-4">
            {yukle && <div className="flex justify-end"><Button size="sm" variant="secondary" leftIcon={<Plus size={14} />} onClick={() => setAcik(true)}>Dosya Ekle</Button></div>}
            {ekler.length === 0 ? <p className="text-sm text-slate-500">{bosMetin}</p> : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {ekler.map(e => (
                        <li key={e.id} className="flex items-center justify-between gap-3 p-4">
                            <div className="flex min-w-0 items-center gap-3">
                                <FileText size={18} className="shrink-0 text-slate-500" />
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">{e.ad}</p>
                                    <p className="text-xs text-slate-500">{[e.boyut ? dosyaBoyutu(e.boyut) : null, kimNeZaman(e.yukleyen, e.tarih)].filter(Boolean).join(' · ')}</p>
                                </div>
                            </div>
                            <TableActions variant="ghost" items={[{ islem: 'goruntule', hidden: !GORUNTULENIR.test(e.ad), onClick: () => ac(e, true) }, { islem: 'indir', onClick: () => ac(e, false) }]} />
                        </li>
                    ))}
                </ul>
            )}
            {acik && (
                <Modal isOpen onClose={() => { setAcik(false); setDosyalar([]); }} title="Dosya Ekle" altBaslik={altBaslik} size="md" isBusy={bekliyor} footer={<ModalFooter onCancel={() => { setAcik(false); setDosyalar([]); }} submitText="Ekle" loading={bekliyor} disabled={!dosyalar.length && 'Dosya seçin.'} onSubmit={ekle} />}>
                    <div className="space-y-3">
                        <FileUpload label="Dosyalar" required accept={ETIK_UZANTILARI} maxSizeMB={enBuyuk} onFileSelect={d => setDosyalar(Array.from(d ?? []))} />
                        {uyari && <p className="text-xs text-slate-500">{uyari}</p>}
                    </div>
                </Modal>
            )}
        </div>
    );
}

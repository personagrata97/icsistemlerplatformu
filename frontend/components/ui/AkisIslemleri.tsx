'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Button from '@/components/ui/Button';
import Tooltip from '@/components/ui/Tooltip';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import FormTextarea from '@/components/ui/FormTextarea';
import DeleteRequestModal from '@/components/audit/DeleteRequestModal';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';

/** Sunucunun kullanıcıya sunduğu akış işlemi */
export interface AkisIslemi<I extends string = string, P extends string = string> {
    islem: I;
    ad: string;
    gorunum: 'birincil' | 'ikincil' | 'tehlike';
    pencere: P | null;
    not: { etiket: string; zorunlu: boolean; enAz?: number } | null;
    /** İşlem şu anda yapılamıyorsa nedeni */
    engel: string | null;
}

export interface AkisPenceresi<I extends string, A> {
    secilen: AkisIslemi<I>;
    akis: A;
    bekliyor: boolean;
    kapat: () => void;
    calistir: (islem: I, is: () => Promise<unknown>) => Promise<void>;
}

interface AkisIslemleriProps<I extends string, A extends { islemler: AkisIslemi<I>[] }> {
    /** Pencerelerde görünen kayıt adı */
    kayit: string;
    oku: () => Promise<A>;
    uygula: (islem: I, not?: string) => Promise<unknown>;
    /** Değişince işlemler yeniden okunur */
    surum: string;
    basarili: Record<I, string>;
    onDegisti: () => void;
    onOkundu?: (akis: A) => void;
    /** Düzenle gibi akış dışı düğmeler */
    onceki?: (akis: A) => React.ReactNode;
    aciklama?: (islem: I, akis: A) => React.ReactNode;
    /** Silme talebi dışında özel penceresi olan işlemler */
    pencere?: (p: AkisPenceresi<I, A>) => React.ReactNode;
    silmeAciklamasi: string;
}

const GORUNUM = { birincil: 'primary', ikincil: 'secondary', tehlike: 'danger-outline' } as const;
const SIRA = { tehlike: 0, ikincil: 1, birincil: 2 };

/**
 * Bir kayıtta kullanıcının yapabileceği akış işlemleri. Hangi düğmenin çıkacağına sunucu karar verir;
 * akışı olan her ekran bu bileşeni kullanır.
 */
export default function AkisIslemleri<I extends string, A extends { islemler: AkisIslemi<I>[] }>({
    kayit, oku, uygula, surum, basarili, onDegisti, onOkundu, onceki, aciklama, pencere, silmeAciklamasi,
}: AkisIslemleriProps<I, A>) {
    const { showToast } = useToast();
    const [akis, setAkis] = useState<A | null>(null);
    const [secilen, setSecilen] = useState<AkisIslemi<I> | null>(null);
    const [metin, setMetin] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const guncel = useRef({ oku, onOkundu });
    guncel.current = { oku, onOkundu };

    const yukle = useCallback(async () => {
        try {
            const yeni = await guncel.current.oku();
            setAkis(yeni);
            guncel.current.onOkundu?.(yeni);
        } catch (e) {
            setAkis(null);
            showToast(getUserErrorMessage(e, 'Kayıt üzerinde yapılabilecek işlemler okunamadı.'), 'error');
        }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle, surum]);

    const kapat = () => { setSecilen(null); setMetin(''); };

    const calistir = async (islem: I, is: () => Promise<unknown>) => {
        setBekliyor(true);
        try {
            await is();
            showToast(basarili[islem], 'success');
            kapat();
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem yapılamadı.'), 'error');
        } finally {
            setBekliyor(false);
            await yukle();
        }
    };
    const yap = (islem: I, not?: string) => calistir(islem, () => uygula(islem, not?.trim() || undefined));

    const sec = (i: AkisIslemi<I>) => {
        if (i.pencere || i.not || i.gorunum === 'tehlike') setSecilen(i);
        else yap(i.islem);
    };

    if (!akis) return null;
    const islemler = [...akis.islemler].sort((a, b) => SIRA[a.gorunum] - SIRA[b.gorunum]);
    // Asıl adımın engeli açıkça yazılır; diğerlerininki düğmenin üzerine gelince görünür.
    const engeller = [...new Set(islemler.filter(i => i.gorunum === 'birincil').flatMap(i => i.engel ?? []))];
    const enAz = secilen?.not?.zorunlu ? secilen.not.enAz ?? 1 : 0;

    return (
        <>
            <div className="ml-auto flex flex-col items-end gap-1.5">
                <div className="flex flex-wrap justify-end gap-2">
                    {onceki?.(akis)}
                    {islemler.map(i => {
                        const dugme = <Button variant={GORUNUM[i.gorunum]} disabled={bekliyor || !!i.engel} onClick={() => sec(i)}>{i.ad}</Button>;
                        return i.engel && i.gorunum !== 'birincil'
                            ? <Tooltip key={i.islem} content={i.engel}><span>{dugme}</span></Tooltip>
                            : <React.Fragment key={i.islem}>{dugme}</React.Fragment>;
                    })}
                </div>
                {engeller.map(e => <p key={e} className="text-xs text-amber-700 text-right">{e}</p>)}
            </div>

            {secilen && !secilen.pencere && (
                <Modal
                    isOpen onClose={kapat} title={secilen.ad} altBaslik={kayit} size="md" isBusy={bekliyor}
                    footer={
                        <ModalFooter
                            onCancel={kapat} submitText={secilen.ad} submitVariant={secilen.gorunum === 'tehlike' ? 'danger' : 'primary'}
                            loading={bekliyor} disabled={metin.trim().length < enAz} onSubmit={() => yap(secilen.islem, metin)}
                        />
                    }
                >
                    <div className="space-y-4">
                        <div className="text-sm text-slate-600 empty:hidden">{aciklama?.(secilen.islem, akis)}</div>
                        {secilen.not && (
                            <FormTextarea
                                label={secilen.not.etiket} required={secilen.not.zorunlu} rows={4} maxLength={4000}
                                helperText={enAz > 1 ? `En az ${enAz} karakter` : undefined}
                                value={metin} onChange={e => setMetin(e.target.value)}
                            />
                        )}
                    </div>
                </Modal>
            )}

            {secilen?.pencere && secilen.pencere !== 'SIL' && pencere?.({ secilen, akis, bekliyor, kapat, calistir })}

            <DeleteRequestModal
                isOpen={secilen?.pencere === 'SIL'}
                onClose={kapat}
                onConfirm={(neden, not) => secilen && yap(secilen.islem, not.trim() ? `${neden}: ${not.trim()}` : neden)}
                title="Silme Talebi"
                altBaslik={kayit}
                description={silmeAciklamasi}
            />
        </>
    );
}

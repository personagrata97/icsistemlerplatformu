'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Ban, Edit2, Trash2, Undo2 } from 'lucide-react';
import SifreAlani from '@/components/shared/SifreAlani';
import Button from '@/components/ui/Button';
import IslemMenusu, { type MenuSatiri } from '@/components/ui/IslemMenusu';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import FormTextarea from '@/components/ui/FormTextarea';
import DeleteRequestModal from '@/components/audit/DeleteRequestModal';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';
import { eksikler } from '@/lib/kapali';
import { ekOnayVer, type EkOnayHedefi } from '@/lib/is-akisi-api';

/** Sunucunun kullanıcıya sunduğu akış işlemi */
export interface AkisIslemi<I extends string = string, P extends string = string> {
    islem: I;
    ad: string;
    /** kaldirma: silme, iptal ve geri alma gibi seyrek işlemler; üç nokta menüsünde durur */
    gorunum: 'birincil' | 'ikincil' | 'tehlike' | 'kaldirma';
    pencere: P | null;
    not: { etiket: string; zorunlu: boolean; enAz?: number } | null;
    /** Kişi, belge imzalar gibi şifresini yeniden yazar */
    sifre?: true;
    /** İşlem şu anda yapılamıyorsa nedeni */
    engel: string | null;
    /** İş akışına ekrandan eklenmiş onay; kendi ucuna gönderilir */
    ekOnay?: EkOnayHedefi;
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
    uygula: (islem: I, not?: string, sifre?: string) => Promise<unknown>;
    /** Değişince işlemler yeniden okunur */
    surum: string;
    basarili: Record<I, string>;
    /** İmza penceresinde, kişinin imzalayacağı belgeyi indirdiği düğme */
    belge?: React.ReactNode;
    onDegisti: () => void;
    onOkundu?: (akis: A) => void;
    /** Düzenle gibi akış dışı düğmeler */
    onceki?: (akis: A) => React.ReactNode;
    /** Akış dışı seyrek işlemler, üç nokta menüsünün başında durur */
    menuye?: MenuSatiri[];
    aciklama?: (islem: I, akis: A) => React.ReactNode;
    /** Silme talebi dışında özel penceresi olan işlemler */
    pencere?: (p: AkisPenceresi<I, A>) => React.ReactNode;
    silmeAciklamasi: string;
    /** Kart başlığında `sm` */
    boyut?: 'sm' | 'md';
}

const GORUNUM = { birincil: 'primary', ikincil: 'secondary', tehlike: 'danger-outline', kaldirma: 'danger-outline' } as const;
const SIRA = { kaldirma: 0, tehlike: 1, ikincil: 2, birincil: 3 };
const yikici = (i: AkisIslemi) => i.gorunum === 'tehlike' || i.gorunum === 'kaldirma';
const simgesi = (islem: string) => (islem.startsWith('SIL') ? Trash2 : /IPTAL|KALDIR/.test(islem) ? Ban : Undo2);

/**
 * Bir kayıtta kullanıcının yapabileceği akış işlemleri. Hangi düğmenin çıkacağına sunucu karar verir;
 * akışı olan her ekran bu bileşeni kullanır.
 */
export default function AkisIslemleri<I extends string, A extends { islemler: AkisIslemi<I>[] }>({
    kayit, oku, uygula, surum, basarili, onDegisti, onOkundu, onceki, menuye = [], aciklama, pencere, silmeAciklamasi, belge, boyut = 'md',
}: AkisIslemleriProps<I, A>) {
    const { showToast } = useToast();
    const [akis, setAkis] = useState<A | null>(null);
    const [secilen, setSecilen] = useState<AkisIslemi<I> | null>(null);
    const [metin, setMetin] = useState('');
    const [sifre, setSifre] = useState('');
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

    const kapat = () => { setSecilen(null); setMetin(''); setSifre(''); };

    const calistir = async (islem: I, is: () => Promise<unknown>, ileti = basarili[islem]) => {
        setBekliyor(true);
        try {
            await is();
            showToast(ileti, 'success');
            kapat();
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem yapılamadı.'), 'error');
            setSifre('');
        } finally {
            setBekliyor(false);
            await yukle();
        }
    };
    const yap = ({ islem, ekOnay }: AkisIslemi<I>, metni?: string) => {
        const not = metni?.trim() || undefined;
        return ekOnay ? calistir(islem, () => ekOnayVer(ekOnay, not), 'Onay verildi.') : calistir(islem, () => uygula(islem, not, sifre || undefined));
    };

    const sec = (i: AkisIslemi<I>) => {
        if (i.pencere || i.not || i.sifre || yikici(i)) setSecilen(i);
        else yap(i);
    };

    if (!akis) return null;
    const oncekiler = onceki?.(akis);
    const sirali = [...akis.islemler].sort((a, b) => SIRA[a.gorunum] - SIRA[b.gorunum]);
    // Seyrek işlem tek başınaysa menüye saklanmaz.
    const menude = sirali.length > 1 || oncekiler || menuye.length ? sirali.filter(i => i.gorunum === 'kaldirma') : [];
    const islemler = sirali.filter(i => !menude.includes(i));
    // Asıl adımın engeli açıkça yazılır; diğerlerininki düğmenin üzerine gelince görünür.
    const engeller = [...new Set(islemler.filter(i => i.gorunum === 'birincil').flatMap(i => i.engel ?? []))];
    const enAz = secilen?.not?.zorunlu ? secilen.not.enAz ?? 1 : 0;

    return (
        <>
            <div className="ml-auto flex flex-col items-end gap-1.5 max-sm:w-full">
                <div className="flex flex-wrap justify-end gap-2 max-sm:w-full max-sm:[&>button:not([aria-haspopup])]:flex-1">
                    {menude.length + menuye.length > 0 && (
                        <IslemMenusu
                            gorunum="dugme"
                            satirlar={[...menuye, ...menude.map(i => ({ anahtar: i.islem, ad: i.ad, simge: simgesi(i.islem), ton: 'danger' as const, neden: i.engel, bekle: bekliyor, onClick: () => sec(i) }))]}
                        />
                    )}
                    {oncekiler}
                    {islemler.map(i => (
                        <Button key={i.islem} variant={GORUNUM[i.gorunum]} leftIcon={i.islem === 'DUZENLE' ? <Edit2 size={boyut === 'sm' ? 14 : 16} /> : undefined} disabled={i.engel} bekle={bekliyor} size={boyut} onClick={() => sec(i)}>{i.ad}</Button>
                    ))}
                </div>
                {engeller.map(e => <p key={e} className="text-xs text-amber-700 text-right">{e}</p>)}
            </div>

            {secilen && !secilen.pencere && (
                <Modal
                    isOpen onClose={kapat} title={secilen.ad} altBaslik={kayit} size={secilen.sifre ? 'lg' : 'md'} isBusy={bekliyor}
                    footer={
                        <ModalFooter
                            onCancel={kapat} submitText={secilen.ad} submitVariant={yikici(secilen) ? 'danger' : 'primary'}
                            loading={bekliyor} disabled={eksikler(metin.trim().length < enAz && `"${secilen.not!.etiket}" alanını doldurun${enAz > 3 ? ` (en az ${enAz} karakter)` : ''}.`, secilen.sifre && !sifre && 'Şifrenizi yazın.')} extraLeft={secilen.sifre && belge} onSubmit={() => yap(secilen, metin)}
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
                        {secilen.sifre && <SifreAlani value={sifre} onChange={setSifre} />}
                    </div>
                </Modal>
            )}

            {secilen?.pencere && secilen.pencere !== 'SIL' && pencere?.({ secilen, akis, bekliyor, kapat, calistir })}

            <DeleteRequestModal
                isOpen={secilen?.pencere === 'SIL'}
                onClose={kapat}
                onConfirm={(neden, not) => secilen && yap(secilen, not.trim() ? `${neden}: ${not.trim()}` : neden)}
                title="Silme Talebi"
                altBaslik={kayit}
                description={silmeAciklamasi}
            />
        </>
    );
}

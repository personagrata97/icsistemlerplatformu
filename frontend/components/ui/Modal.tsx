import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';
import Button from './Button';
import Tooltip from './Tooltip';

/** Üst üste açılan pencereler; Esc ve odak yalnızca en üsttekini etkiler. */
const acikPencereler: string[] = [];
const ODAKLANABILIR = 'a[href], button:not(:disabled), input:not(:disabled):not([type=hidden]), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])';

interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Pencerenin ne olduğu: "Yeni Bulgu", "Bulguyu Düzenle", "Bulgu Detayı". Süs simgesi konmaz. */
    title: string;
    /** Hangi kayıt olduğu: ad, kod ya da kısa açıklama. */
    altBaslik?: React.ReactNode;
    children: React.ReactNode;
    footer?: React.ReactNode;
    size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';
    className?: string;
    hideCloseButton?: boolean;
    isBusy?: boolean;
    allowBackgroundDismiss?: boolean;
    onBackgroundDismiss?: () => void;
    /** Pencere kapanmadan kaydedilebiliyorsa verilir: kaydedilmemiş değişiklik var mı? Verilmezse yazı yazılmasına bakılır. */
    kaydedilmemis?: boolean;
    /** Sekmeli ya da adımlı pencerede verilir: içerik değişse de pencerenin boyu değişmez. */
    sabitYukseklik?: boolean;
}

export default function Modal({
    isOpen,
    onClose,
    title,
    altBaslik,
    children,
    footer,
    size = 'md',
    className = '',
    hideCloseButton = false,
    isBusy = false,
    allowBackgroundDismiss = false,
    onBackgroundDismiss,
    kaydedilmemis,
    sabitYukseklik = false,
}: ModalProps) {
    const modalRef = useRef<HTMLDivElement>(null);
    const kimlik = useId();
    /** Pencereye yazı yazıldı ya da dosya eklendi; yanlışlıkla kapatılırsa sorulur. */
    const yazildi = useRef(false);
    const [kapatmaSoruluyor, setKapatmaSoruluyor] = useState(false);
    const canDismiss = !hideCloseButton && (!isBusy || allowBackgroundDismiss);

    const handleAttemptClose = () => {
        if (!canDismiss) return;
        if ((kaydedilmemis ?? yazildi.current) && !isBusy) {
            setKapatmaSoruluyor(true);
            return;
        }
        if (isBusy && allowBackgroundDismiss) onBackgroundDismiss?.();
        onClose();
    };

    const yazmayiIzle = (e: React.SyntheticEvent) => {
        const alan = e.target as HTMLInputElement | HTMLTextAreaElement;
        if (alan.closest('[data-arama]')) return;
        if (alan.tagName === 'TEXTAREA' || (alan.tagName === 'INPUT' && !['checkbox', 'radio'].includes(alan.type))) yazildi.current = true;
    };

    /** Pencerenin üst kenarı sabittir ve açıkken küçülmez; içeride bir şey seçince başlık ve düğmeler yer değiştirmez. */
    const govde = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const [kutu, icerik] = [modalRef.current, govde.current];
        if (!isOpen || sabitYukseklik || !kutu || !icerik) return;
        let enYuksek = 0;
        const izle = new ResizeObserver(() => {
            if (kutu.offsetHeight <= enYuksek) return;
            enYuksek = kutu.offsetHeight;
            kutu.style.minHeight = `${enYuksek}px`;
        });
        const sifirla = () => { enYuksek = 0; kutu.style.minHeight = ''; };
        izle.observe(kutu);
        window.addEventListener('resize', sifirla);
        return () => { izle.disconnect(); window.removeEventListener('resize', sifirla); };
    }, [isOpen, sabitYukseklik]);

    const handleEscape = useRef<() => void>(() => { });
    handleEscape.current = () => (kapatmaSoruluyor ? setKapatmaSoruluyor(false) : handleAttemptClose());

    useEffect(() => {
        if (!isOpen) return;
        const oncekiOdak = document.activeElement as HTMLElement | null;
        acikPencereler.push(kimlik);
        yazildi.current = false;
        setKapatmaSoruluyor(false);
        document.body.style.overflow = 'hidden';
        if (!modalRef.current?.contains(document.activeElement)) modalRef.current?.focus({ preventScroll: true });
        const tus = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && acikPencereler[acikPencereler.length - 1] === kimlik) handleEscape.current();
        };
        document.addEventListener('keydown', tus);
        return () => {
            document.removeEventListener('keydown', tus);
            acikPencereler.splice(acikPencereler.indexOf(kimlik), 1);
            if (acikPencereler.length === 0) document.body.style.overflow = 'unset';
            if (oncekiOdak?.isConnected) oncekiOdak.focus({ preventScroll: true });
        };
    }, [isOpen, kimlik]);

    /** Sekme tuşu pencerenin dışına çıkmaz. */
    const odagiTut = (e: React.KeyboardEvent) => {
        if (e.key !== 'Tab' || !modalRef.current?.contains(e.target as Node)) return;
        const alanlar = Array.from(modalRef.current.querySelectorAll<HTMLElement>(ODAKLANABILIR)).filter(x => x.offsetParent !== null);
        const [ilk, son] = [alanlar[0], alanlar[alanlar.length - 1]];
        const hedef = e.shiftKey ? (e.target === ilk || e.target === modalRef.current ? son : null) : e.target === son ? ilk : null;
        if (hedef) {
            e.preventDefault();
            hedef.focus();
        }
    };

    if (!isOpen) return null;

    const sizeClasses = {
        sm: 'max-w-md',
        md: 'max-w-lg',
        lg: 'max-w-2xl',
        xl: 'max-w-4xl',
        '2xl': 'max-w-6xl',
        full: 'max-w-full'
    }[size];

    return createPortal(
        <div
            className={`fixed inset-0 z-[9999] flex items-start justify-center px-2 sm:px-4 ${size === 'sm' ? 'pt-[16vh]' : 'pt-[3vh] sm:pt-[6vh]'}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? `${kimlik}-baslik` : undefined}
        >
            {/* Modal Overlay / Backdrop */}
            <div
                className="absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity duration-300"
                onClick={canDismiss ? handleAttemptClose : undefined}
                aria-hidden="true"
            />

            {/* Modal Content */}
            <div
                ref={modalRef}
                tabIndex={-1}
                onKeyDown={odagiTut}
                onChangeCapture={yazmayiIzle}
                className={`
                    relative z-10 w-full bg-white rounded-xl shadow-2xl flex flex-col outline-none ${size === 'sm' ? 'max-h-[78vh]' : 'max-h-[94vh] sm:max-h-[88vh]'} ${sabitYukseklik ? 'h-[88vh]' : ''}
                    animate-in fade-in zoom-in-95 duration-200
                    ${sizeClasses}
                    ${className}
                `}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-4 sm:px-6 border-b border-slate-100 shrink-0">
                    <div className="min-w-0 pr-4">
                        <h3 id={`${kimlik}-baslik`} className="text-xl font-bold text-slate-800 truncate">{title}</h3>
                        {altBaslik && <div className="text-sm text-slate-500 mt-0.5 break-words">{altBaslik}</div>}
                    </div>
                    {!hideCloseButton && (
                        <Tooltip content={canDismiss ? (isBusy ? 'Arka Plana Al' : 'Kapat') : 'İşlem devam ediyor'} position="top">
                            <button
                                type="button"
                                disabled={!canDismiss}
                                onClick={handleAttemptClose}
                                className={`p-2 rounded-full transition-all focus:outline-none shadow-sm ${
                                    canDismiss
                                        ? 'text-slate-400 bg-slate-50 hover:bg-red-50 hover:text-red-600 focus:ring-2 focus:ring-red-500/10'
                                        : 'text-slate-300 bg-slate-50 cursor-not-allowed opacity-60'
                                }`}
                                aria-label="Kapat"
                            >
                                <X size={20} />
                            </button>
                        </Tooltip>
                    )}
                </div>

                {/* Body */}
                <div ref={govde} className="flex-1 overflow-y-auto p-4 max-sm:[scrollbar-width:none] sm:py-6 sm:pl-6 sm:pr-4 sm:[scrollbar-gutter:stable]">
                    {children}
                </div>

                {kapatmaSoruluyor ? (
                    <div role="alertdialog" aria-label="Kaydedilmemiş bilgiler" className="px-4 py-4 sm:px-6 border-t border-amber-200 bg-amber-50 flex flex-wrap items-center justify-between gap-3 shrink-0 rounded-b-xl">
                        <p className="text-sm font-semibold text-amber-900">Yazdıklarınız henüz kaydedilmedi.</p>
                        <div className="flex items-center gap-2.5 ml-auto">
                            <Button type="button" variant="secondary" onClick={onClose}>Kaydetmeden Kapat</Button>
                            <Button type="button" autoFocus onClick={() => setKapatmaSoruluyor(false)}>Yazmaya Dön</Button>
                        </div>
                    </div>
                ) : footer && (
                    <div className="px-4 py-4 sm:px-6 border-t border-slate-100 bg-slate-50 flex items-center shrink-0 rounded-b-xl">
                        {footer}
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
}

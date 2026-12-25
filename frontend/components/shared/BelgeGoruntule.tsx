'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import EmptyState, { ErrorState } from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { metniOku, wordCiz } from '@/lib/word-gorunumu';

type Gorunum = 'pdf' | 'resim' | 'word' | 'metin' | 'yok';
const BICIM: Record<string, Gorunum> = { pdf: 'pdf', png: 'resim', jpg: 'resim', jpeg: 'resim', docx: 'word', txt: 'metin', csv: 'metin' };
const gorunumu = (dosyaAdi: string): Gorunum => BICIM[dosyaAdi.split('.').pop()?.toLowerCase() ?? ''] ?? 'yok';
/** Eski Word (.doc), Excel ve arşiv dosyaları tarayıcıda gösterilemez. */
export const goruntulenebilir = (dosyaAdi: string) => gorunumu(dosyaAdi) !== 'yok';

function WordSayfalari({ dosya, onHata }: { dosya: Blob; onHata: () => void }) {
    const cerceve = useRef<HTMLIFrameElement>(null);
    const [hazir, setHazir] = useState(false);
    const hata = useRef(onHata);
    hata.current = onHata;
    useEffect(() => {
        let birak: (() => void) | undefined, kapandi = false;
        wordCiz(cerceve.current!, dosya)
            .then(b => { if (kapandi) b(); else { birak = b; setHazir(true); } })
            .catch(() => { if (!kapandi) hata.current(); });
        return () => { kapandi = true; birak?.(); };
    }, [dosya]);
    return (
        <div className="relative h-full">
            {!hazir && <div className="absolute inset-0 flex items-center justify-center"><LoadingState message="Belge açılıyor..." /></div>}
            <iframe ref={cerceve} sandbox="allow-same-origin" title="Belge" className={`h-full w-full ${hazir ? '' : 'invisible'}`} />
        </div>
    );
}

/** Belgeyi indirmeden okuma penceresi: PDF, Word, resim ve metin dosyaları kendi görünümüyle açılır. */
export default function BelgeGoruntule({ ad, dosyaAdi, bilgi, oku, indir, onKapat }: {
    ad: string; dosyaAdi: string; bilgi?: React.ReactNode; oku: () => Promise<Blob>; indir: () => Promise<unknown>; onKapat: () => void;
}) {
    const { showToast } = useToast();
    const tur = gorunumu(dosyaAdi);
    const [dosya, setDosya] = useState<{ icerik: Blob; adres: string; metin?: string } | null>(null);
    const [hata, setHata] = useState('');
    const okuyucu = useRef(oku);
    okuyucu.current = oku;

    useEffect(() => {
        if (tur === 'yok') return;
        let adres = '', kapandi = false;
        (async () => {
            try {
                const icerik = await okuyucu.current(), metin = tur === 'metin' ? await metniOku(icerik) : undefined;
                if (kapandi) return;
                adres = URL.createObjectURL(icerik);
                setDosya({ icerik, adres, metin });
            } catch (e) {
                if (!kapandi) setHata(getUserErrorMessage(e, 'Belge açılamadı.'));
            }
        })();
        return () => { kapandi = true; if (adres) URL.revokeObjectURL(adres); };
    }, [tur]);

    const icerik = () => {
        if (hata) return <ErrorState message={hata} />;
        if (tur === 'yok') return <EmptyState icon={FileText} title="Bu dosya burada açılamıyor" description="Dosyayı indirip bilgisayarınızdaki programla açın." />;
        if (!dosya) return <LoadingState message="Belge açılıyor..." />;
        if (tur === 'word') return <WordSayfalari dosya={dosya.icerik} onHata={() => setHata('Word belgesi okunamadı. Dosyayı indirip açın.')} />;
        if (tur === 'metin') return <pre className="h-full overflow-auto whitespace-pre-wrap p-6 font-sans text-sm leading-relaxed text-slate-800">{dosya.metin}</pre>;
        // Dosya adı ve türü denetlenmiş kendi belgemiz; adres yalnızca bu pencerede geçerlidir.
        // eslint-disable-next-line @next/next/no-img-element
        if (tur === 'resim') return <img src={dosya.adres} alt={ad} className="mx-auto h-full object-contain" />;
        return <iframe src={dosya.adres} title={ad} className="h-full w-full" />;
    };

    return (
        <Modal
            isOpen onClose={onKapat} title="Belge" altBaslik={ad} size="2xl"
            footer={(
                <ModalFooter onCancel={onKapat} cancelText="Kapat" extraLeft={bilgi && <p className="text-xs text-slate-500">{bilgi}</p>}>
                    {tur === 'pdf' && dosya && <Button variant="secondary" leftIcon={<ExternalLink size={16} />} onClick={() => window.open(dosya.adres, '_blank', 'noopener,noreferrer')}>Yeni Sekmede Aç</Button>}
                    <Button leftIcon={<Download size={16} />} onClick={() => indir().catch(e => showToast(getUserErrorMessage(e, 'Dosya indirilemedi.'), 'error'))}>İndir</Button>
                </ModalFooter>
            )}
        >
            <div className={`h-[70vh] overflow-hidden rounded-lg border border-slate-200 bg-slate-50 ${tur === 'yok' || hata || !dosya ? 'flex items-center justify-center' : ''}`}>{icerik()}</div>
        </Modal>
    );
}

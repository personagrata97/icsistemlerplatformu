'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import Tooltip from '@/components/ui/Tooltip';
import { panoyaKopyala } from '@/lib/pano';

interface KopyalaDugmesiProps {
    deger: string;
    /** Neyin kopyalandığı: "Bulgu No", "Takip Kodu" */
    ad: string;
    /** Simgenin yanında "Kopyala" yazar */
    yazili?: boolean;
    className?: string;
}

/** Bir değeri panoya kopyalayan tek düğme. Kopyalanınca simge iki saniye onay işaretine döner. */
export default function KopyalaDugmesi({ deger, ad, yazili = false, className = '' }: KopyalaDugmesiProps) {
    const { showToast } = useToast();
    const [tamam, setTamam] = useState(false);
    const zamanlayici = useRef<ReturnType<typeof setTimeout>>();
    useEffect(() => () => clearTimeout(zamanlayici.current), []);

    const kopyala = async () => {
        if (!(await panoyaKopyala(deger))) return showToast('Kopyalanamadı. Metni seçip kopyalayın.', 'error');
        setTamam(true);
        clearTimeout(zamanlayici.current);
        zamanlayici.current = setTimeout(() => setTamam(false), 2000);
    };
    const simge = tamam ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />;
    if (yazili) return <Button size="sm" variant="secondary" leftIcon={simge} onClick={kopyala} aria-label={`${ad} kopyala`} className={`shrink-0 ${className}`}>{tamam ? 'Kopyalandı' : 'Kopyala'}</Button>;
    return (
        <Tooltip content={tamam ? 'Kopyalandı' : `${ad} kopyala`}>
            <Button size="sm" variant="ghost" onClick={kopyala} aria-label={`${ad} kopyala`} className={`shrink-0 !px-1.5 ${className}`}>{simge}</Button>
        </Tooltip>
    );
}

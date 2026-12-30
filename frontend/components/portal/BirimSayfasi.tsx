'use client';

import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import RiskKabuluListesi from '@/components/risk-kabulu/RiskKabuluListesi';
import RiskKabuluSayfasi from '@/components/risk-kabulu/RiskKabuluSayfasi';
import CustomSelect from '@/components/ui/CustomSelect';
import LoadingState from '@/components/ui/LoadingState';
import { TUM_BIRIMLER, useBirimEkrani } from '@/lib/birim-ekrani';
import { BIRIM_SAYFALARI, birimSayfasi, type BirimYolu } from '@/lib/navigation';
import type { Kaynak } from '@/lib/portal-api';
import BelgeTalepleriSayfasi from './BelgeTalepleriSayfasi';
import DegerlendirmeFormuSayfasi from './DegerlendirmeFormuSayfasi';
import DegerlendirmelerSayfasi from './DegerlendirmelerSayfasi';
import DenetimlerSayfasi from './DenetimlerSayfasi';
import IletilenlerSayfasi from './IletilenlerSayfasi';
import KayitSayfasi from './KayitSayfasi';

const SAYFALAR: Record<BirimYolu, (yol: string[]) => React.ReactNode> = {
    '': () => <IletilenlerSayfasi />,
    'belge-talepleri': () => <BelgeTalepleriSayfasi />,
    'risk-kabulleri': () => <RiskKabuluListesi portal />,
    'risk-kabulleri/[id]': ([, id]) => <RiskKabuluSayfasi id={id} portal />,
    degerlendirme: () => <DegerlendirmelerSayfasi />,
    'degerlendirme/[id]': ([, id]) => <DegerlendirmeFormuSayfasi id={id} />,
    audits: () => <DenetimlerSayfasi />,
    '[kaynak]/[id]': ([kaynak, id]) => <KayitSayfasi kaynak={kaynak as Kaynak} id={id} />,
};

/**
 * Birime iletilen kayıtların bütün sayfaları. Birim çalışanı bunları kendi ekranında, iç sistemler çalışanı
 * modülünün yan menüsündeki "Birimimiz" bölümünde açar.
 */
export default function BirimSayfasi({ yol = [] }: { yol?: string[] }) {
    const { birimler, cokBirimli, secili, sec } = useBirimEkrani();
    const sayfa = birimSayfasi(yol);
    if (sayfa === null) notFound();
    return (
        <Suspense fallback={<LoadingState message="Yükleniyor..." />}>
            {cokBirimli && BIRIM_SAYFALARI[sayfa].menude && (
                <div className="mb-5 w-full sm:w-80">
                    <CustomSelect
                        ariaLabel="Birim" value={secili ?? TUM_BIRIMLER} onChange={v => sec(v === TUM_BIRIMLER ? null : String(v))}
                        options={[TUM_BIRIMLER, ...birimler].map(b => ({ value: b, label: b }))}
                    />
                </div>
            )}
            {SAYFALAR[sayfa](yol.map(decodeURIComponent))}
        </Suspense>
    );
}

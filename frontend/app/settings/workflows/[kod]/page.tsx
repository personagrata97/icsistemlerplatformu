'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AlertOctagon, ClipboardCheck, History, Workflow } from 'lucide-react';
import AkisKaydiPenceresi from '@/components/settings/akis/AkisKaydiPenceresi';
import AkisKurallari from '@/components/settings/akis/AkisKurallari';
import AkisSurumleri from '@/components/settings/akis/AkisSurumleri';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import KaydetCubugu from '@/components/ui/KaydetCubugu';
import LoadingState from '@/components/ui/LoadingState';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useAyrilmaUyarisi from '@/hooks/useAyrilmaUyarisi';
import useUrlTab from '@/hooks/useUrlTab';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { akisApi, type AkisAyari, type AkisDetayi, type AkisFarki } from '@/lib/is-akisi-api';
import { MODULLER } from '@/lib/navigation';

const sirali = (o: Record<string, number>) => Object.entries(o).sort(([a], [b]) => a.localeCompare(b));
/** İki ayarın aynı olup olmadığı; yalnızca aynı işlemin önündeki onayların sırası önemlidir. */
const imza = (a: AkisAyari) => JSON.stringify([[...a.ekOnaylar].sort((x, y) => x.islem.localeCompare(y.islem)).map(o => [o.islem, o.ad, [...o.roller].sort()]), sirali(a.notlar), sirali(a.hatirlatmalar), sirali(a.kurallar)]);

export default function IsAkisiSayfasi() {
    return <Suspense fallback={<LoadingState message="İş akışı yükleniyor..." />}><IsAkisi /></Suspense>;
}

function IsAkisi() {
    const { kod } = useParams<{ kod: string }>();
    const router = useRouter();
    const { showToast } = useToast();
    const [akis, setAkis] = useState<AkisDetayi | null>(null);
    const [ayar, setAyar] = useState<AkisAyari | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [kayit, setKayit] = useState<{ ayar: AkisAyari; farklar: AkisFarki[]; dogrudan: boolean } | null>(null);
    const [okunuyor, setOkunuyor] = useState(false);
    const [sekme, setSekme] = useUrlTab(['kurallar', 'surumler'] as const, 'kurallar');
    const yukle = useCallback(async () => {
        try {
            const yeni = await akisApi.getir(kod);
            setAkis(yeni);
            setAyar(yeni.ayar);
        } catch (e) {
            setAkis(null);
            showToast(getUserErrorMessage(e, 'İş akışı okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [kod, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(akis?.ad, akis ? MODULLER[akis.modul].ad : undefined);
    const degisti = !!akis && !!ayar && imza(ayar) !== imza(akis.ayar);
    useAyrilmaUyarisi(degisti);

    if (yukleniyor) return <LoadingState message="İş akışı yükleniyor..." />;
    if (!akis || !ayar) return <EmptyState icon={AlertOctagon} title="İş akışı bulunamadı" description="Bu akışı görme yetkiniz olmayabilir." />;

    const kaydet = async (yeni: AkisAyari) => {
        setOkunuyor(true);
        try {
            const onizleme = await akisApi.onizle(kod, yeni);
            if (onizleme.farklar.length) setKayit({ ayar: yeni, ...onizleme });
            else showToast('Yürürlükteki kurallarla aynı, değişen bir şey yok.', 'info');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Değişiklikler okunamadı.'), 'error');
        } finally {
            setOkunuyor(false);
        }
    };

    return (
        <div className="space-y-5">
            {akis.bekleyen && <Alert variant="warning" size="sm" title="Bu akışta onay bekleyen bir değişiklik var" description="Sonuçlanana kadar yeni değişiklik yapılamaz." action={sekme !== 'surumler' && <Button size="sm" variant="secondary" onClick={() => setSekme('surumler')}>Değişikliği Gör</Button>} />}
            {akis.gelecek && <Alert size="sm" title={`Aşağıdaki kurallar ${formatDate(akis.gelecek)} tarihinde yürürlüğe girecek`} description="O güne kadar bir önceki sürüm geçerli." />}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedTabs
                    activeTab={sekme} onChange={s => setSekme(s as typeof sekme)}
                    tabs={[{ id: 'kurallar', label: 'Kurallar', icon: Workflow }, { id: 'surumler', label: 'Sürümler', icon: History, count: akis.surumler.length }]}
                />
                {akis.modul === 'audit' && <Button variant="secondary" leftIcon={<ClipboardCheck size={16} />} onClick={() => router.push('/settings/governance')}>Denetim Kuralları</Button>}
            </div>
            {sekme === 'kurallar' ? (
                <>
                    <AkisKurallari akis={akis} ayar={ayar} onDegis={setAyar} kilitli={!!akis.bekleyen} />
                    {degisti && <KaydetCubugu bekliyor={okunuyor} onVazgec={() => setAyar(akis.ayar)} onKaydet={() => kaydet(ayar)} />}
                </>
            ) : <AkisSurumleri akis={akis} onDegisti={yukle} onDon={kaydet} />}
            {kayit && <AkisKaydiPenceresi akis={akis} ayar={kayit.ayar} onizleme={kayit} onKapat={() => setKayit(null)} onKaydedildi={() => { setKayit(null); yukle(); }} />}
        </div>
    );
}

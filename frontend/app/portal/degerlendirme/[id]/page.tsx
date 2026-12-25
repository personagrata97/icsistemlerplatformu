'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import ConfirmModal from '@/components/ui/ConfirmModal';
import CustomSelect from '@/components/ui/CustomSelect';
import { ErrorState } from '@/components/ui/EmptyState';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import StatusBadge from '@/components/ui/StatusBadge';
import { useKayitBasligi } from '@/context/PageTitleContext';
import { secenekler } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import { PUANLAR, riskSeviyesi, SONUC_ADI } from '@/lib/kontrol';
import { portalApi, type PortalDegerlendirmeDetayi, type PortalDegerlendirmeSatiri } from '@/lib/portal-api';

const tamam = (s: PortalDegerlendirmeSatiri) => !!s.rating && !!s.likelihood && !!s.impact && (s.rating === 'ETKIN' || !!s.justification?.trim());

/** Birimin öz değerlendirme formu; gönderildikten sonra yalnızca okunur. */
export default function PortalDegerlendirmeSayfasi() {
    const { id } = useParams<{ id: string }>();
    const { showToast } = useToast();
    const [d, setD] = useState<PortalDegerlendirmeDetayi | null>(null);
    const [satirlar, setSatirlar] = useState<PortalDegerlendirmeSatiri[]>([]);
    const [hata, setHata] = useState<string | null>(null);
    const [bekliyor, setBekliyor] = useState(false);
    const [onay, setOnay] = useState(false);
    const yerlestir = (v: PortalDegerlendirmeDetayi) => { setD(v); setSatirlar(v.items); };
    const yukle = useCallback(async () => {
        try {
            yerlestir(await portalApi.degerlendirme(id));
            setHata(null);
        } catch (e) {
            setHata(getUserErrorMessage(e, 'Öz değerlendirme okunamadı.'));
        }
    }, [id]);
    useEffect(() => { yukle(); }, [yukle]);
    const degisti = !!d && JSON.stringify(satirlar) !== JSON.stringify(d.items);
    useEffect(() => {
        if (!degisti) return;
        const uyar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', uyar);
        return () => window.removeEventListener('beforeunload', uyar);
    }, [degisti]);
    useKayitBasligi(d?.donem, undefined);

    if (hata) return <ErrorState message={hata} onRetry={yukle} />;
    if (!d) return <LoadingState message="Öz değerlendirme yükleniyor..." />;

    const acik = d.status === 'BIRIMDE';
    const biten = satirlar.filter(tamam).length;
    const yaz = (satir: string, y: Partial<PortalDegerlendirmeSatiri>) => setSatirlar(l => l.map(s => (s.id === satir ? { ...s, ...y } : s)));
    const kaydet = async (gonder: boolean) => {
        setBekliyor(true);
        try {
            yerlestir(await portalApi.degerlendirmeKaydet(id, satirlar.map(({ control: _, ...s }) => s), gonder));
            showToast(gonder ? 'Öz değerlendirme İç Kontrole gönderildi.' : 'Taslak kaydedildi.', 'success');
            setOnay(false);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Öz değerlendirme kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                    <p className="text-xl font-bold text-slate-900">{d.donem}</p>
                    <StatusBadge value={acik ? 'Yanıt Bekliyor' : d.status === 'ONAYLANDI' ? 'Onaylandı' : 'Gönderildi'} />
                </div>
                <p className="text-sm text-slate-600">
                    {acik ? `Her kontrol için dönem boyunca nasıl işlediğini ve kontrole rağmen kalan riski işaretleyin. Son tarih: ${formatDate(d.sonTarih)}` : `Gönderen: ${kimNeZaman(d.respondedBy, d.respondedAt)}`}
                </p>
                {d.returnReason && <Alert variant="warning" title="İç Kontrol değerlendirmeyi geri gönderdi." description={d.returnReason} />}
            </div>

            {satirlar.map(s => (
                <section key={s.id} className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
                    <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2"><CodeBadge code={s.control.code} /><p className="text-base font-bold text-slate-900">{s.control.title}</p></div>
                        {s.control.description && <p className="text-sm text-slate-600 whitespace-pre-line">{s.control.description}</p>}
                        {s.control.riskTitle && <p className="text-sm text-slate-600"><b>Karşıladığı risk:</b> {s.control.riskTitle}</p>}
                    </div>
                    {acik ? (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <CustomSelect label="Kontrol Nasıl İşliyor?" required placeholder="Seçin" value={s.rating ?? ''} onChange={v => yaz(s.id, { rating: String(v) })} options={secenekler(SONUC_ADI)} />
                                <CustomSelect label="Riskin Olasılığı" required placeholder="Seçin" value={String(s.likelihood ?? '')} onChange={v => yaz(s.id, { likelihood: Number(v) })} options={PUANLAR} />
                                <CustomSelect label="Riskin Etkisi" required placeholder="Seçin" value={String(s.impact ?? '')} onChange={v => yaz(s.id, { impact: Number(v) })} options={PUANLAR} />
                            </div>
                            <FormTextarea label="Açıklama" required={!!s.rating && s.rating !== 'ETKIN'} rows={2} maxLength={4000} placeholder={s.rating && s.rating !== 'ETKIN' ? 'Kontrol neden tam işlemiyor?' : undefined} value={s.justification ?? ''} onChange={e => yaz(s.id, { justification: e.target.value })} />
                        </>
                    ) : (
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
                                <span className="flex items-center gap-2">Değerlendirme: <StatusBadge value={s.rating && SONUC_ADI[s.rating]} /></span>
                                {s.likelihood && s.impact && <span className="flex items-center gap-2">Kalan risk: <StatusBadge type="risk" value={riskSeviyesi(s.likelihood, s.impact)} /></span>}
                            </div>
                            {s.justification && <p className="text-sm text-slate-700 whitespace-pre-line">{s.justification}</p>}
                        </div>
                    )}
                </section>
            ))}

            {acik && (
                <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-lg">
                    <p className="text-sm text-slate-600">{satirlar.length} kontrolden {biten} tanesi tamamlandı</p>
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" disabled={!degisti || bekliyor} onClick={() => kaydet(false)}>Taslak Kaydet</Button>
                        <Button disabled={biten < satirlar.length || bekliyor} onClick={() => setOnay(true)}>Gönder</Button>
                    </div>
                </div>
            )}
            <ConfirmModal
                isOpen={onay} onClose={() => setOnay(false)} onConfirm={() => kaydet(true)} title="Öz Değerlendirmeyi Gönder" confirmText="Gönder" variant="info" isLoading={bekliyor}
                message="Gönderdikten sonra cevaplarınızı değiştiremezsiniz. Düzeltme gerekirse İç Kontrol değerlendirmeyi size iade eder."
            />
        </div>
    );
}

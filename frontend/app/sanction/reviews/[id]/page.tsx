'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AlertOctagon, FileSearch, History, Paperclip, Plus, UserRound } from 'lucide-react';
import IncelemeFormu from '@/components/sanction/inceleme/IncelemeFormu';
import IncelemeIslemleri from '@/components/sanction/inceleme/IncelemeIslemleri';
import MusteriKunyesi from '@/components/sanction/MusteriKunyesi';
import NotListesi from '@/components/sanction/NotListesi';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import KanitEkleModal from '@/components/shared/kanit/KanitEkleModal';
import KanitListesi from '@/components/shared/kanit/KanitListesi';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import KaydetCubugu from '@/components/ui/KaydetCubugu';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import LoadingState from '@/components/ui/LoadingState';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useAyrilmaUyarisi from '@/hooks/useAyrilmaUyarisi';
import useUrlTab from '@/hooks/useUrlTab';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import { INCELEME_ADI, incelemeApi, NEDEN, RISK_SEVIYESI, SONUC, type IncelemeDetayi, type IncelemeIcerigi } from '@/lib/inceleme-api';

const ADIMLAR = Object.keys(INCELEME_ADI) as (keyof typeof INCELEME_ADI)[];
const icerik = ({ neden, sorumluId, bilgiler, kaynaklar }: IncelemeIcerigi): IncelemeIcerigi => ({ neden, sorumluId, bilgiler, kaynaklar });

export default function MusteriIncelemesiSayfasi() {
    const { id } = useParams<{ id: string }>();
    const { showToast } = useToast();
    const [i, setI] = useState<IncelemeDetayi | null>(null);
    const [form, setForm] = useState<IncelemeIcerigi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [bekliyor, setBekliyor] = useState(false);
    const [belge, setBelge] = useState(false);
    const [sekme, setSekme] = useUrlTab(['details', 'customer', 'documents', 'history'] as const, 'details');
    const yerlestir = (yeni: IncelemeDetayi) => { setI(yeni); setForm(icerik(yeni)); };
    const yukle = useCallback(async () => {
        try {
            yerlestir(await incelemeApi.getir(id));
        } catch (e) {
            setI(null);
            showToast(getUserErrorMessage(e, 'İnceleme okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(i?.no, i?.musteri.ad_soyad);
    const degisti = !!i && !!form && i.duzenlenir && JSON.stringify(form) !== JSON.stringify(icerik(i));
    useAyrilmaUyarisi(degisti);

    if (yukleniyor) return <LoadingState message="İnceleme yükleniyor..." />;
    if (!i || !form) return <EmptyState icon={AlertOctagon} title="İnceleme bulunamadı" description="Kayıt yok ya da görme yetkiniz yok." />;

    const yaz = async () => { if (degisti) yerlestir(await incelemeApi.kaydet(i.id, form, i.updated_at)); };
    const kaydet = async () => {
        setBekliyor(true);
        try {
            await yaz();
            showToast('İnceleme kaydedildi.', 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İnceleme kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const kisi = (k: { displayName: string } | null, tarih: string | null) => (k ? kimNeZaman(k.displayName, tarih) : '-');

    return (
        <div className="space-y-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <WorkflowStepper steps={ADIMLAR.map(a => INCELEME_ADI[a])} currentIndex={ADIMLAR.indexOf(i.durum)} />

            <div className="flex flex-wrap items-start justify-between gap-4 border-t border-slate-100 pt-5">
                <div className="min-w-0 flex-1 basis-80 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <CodeBadge code={i.no} />
                        <StatusBadge value={INCELEME_ADI[i.durum]} />
                    </div>
                    <p className="text-xl font-bold text-slate-900">{i.musteri.ad_soyad}</p>
                    <p className="whitespace-pre-line text-sm text-slate-600">{i.aciklama}</p>
                </div>
                <IncelemeIslemleri inceleme={i} kaydet={yaz} onDegisti={yukle} />
            </div>

            <SegmentedTabs
                activeTab={sekme} onChange={s => setSekme(s as typeof sekme)}
                tabs={[
                    { id: 'details', label: 'İnceleme', icon: FileSearch }, { id: 'customer', label: 'Müşteri', icon: UserRound },
                    { id: 'documents', label: 'Belgeler', icon: Paperclip, count: i.belgeler.length }, { id: 'history', label: 'Geçmiş', icon: History },
                ]}
            />

            {sekme === 'details' && (
                <div className="space-y-6">
                    <DetailMetaGrid columns={4} items={[
                        { label: 'Risk Seviyesi', value: i.risk ? <span className="inline-flex items-center gap-2"><StatusBadge type="risk" value={RISK_SEVIYESI[i.risk.seviye]} />{i.risk.puan} puan</span> : '-' },
                        ...(i.risk?.nedenler.length ? [{ label: 'Puanın Nedeni', value: i.risk.nedenler.map(n => `${n.ad}${n.puan ? ` +${n.puan}` : ''}`).join(', '), colSpan: 2 as const }] : []),
                        { label: 'Açılış', value: kimNeZaman(i.baslatan?.displayName ?? null, i.created_at) },
                        ...(i.duzenlenir ? [] : [{ label: 'Neden', value: NEDEN[i.neden] }, { label: 'Sorumlu', value: i.sorumlu?.displayName ?? 'Atanmadı' }]),
                        ...(i.sonuc ? [{ label: i.durum === 'ONAYDA' ? 'Önerilen Sonuç' : 'Sonuç', value: SONUC[i.sonuc] }] : []),
                        ...(i.sonrakiTarih ? [{ label: 'Yeniden İnceleme Günü', value: formatDate(i.sonrakiTarih) }] : []),
                        ...(i.oneren ? [{ label: 'Öneren', value: kisi(i.oneren, i.oneriTarihi) }] : []),
                        ...(i.kararVeren ? [{ label: 'Onaylayan', value: kisi(i.kararVeren, i.kararTarihi) }] : []),
                    ]} />
                    <IncelemeFormu inceleme={i} form={form} degistir={i.duzenlenir ? setForm : undefined} />
                    <NotListesi baslik="Değerlendirmeler" notlar={i.notlar} />
                    {i.digerleri.length > 0 && (
                        <section className="space-y-2">
                            <p className="text-sm font-bold text-slate-800">Müşterinin Öteki İncelemeleri</p>
                            <ul className="space-y-2">
                                {i.digerleri.map(d => <li key={d.id} className="flex flex-wrap items-center gap-3 text-sm text-slate-600"><KayitBaglantisi href={`/sanction/reviews/${d.id}`} ad={d.no} /><StatusBadge value={INCELEME_ADI[d.durum]} /><span>{[d.sonuc && SONUC[d.sonuc], formatDate(d.created_at)].filter(Boolean).join(' · ')}</span></li>)}
                            </ul>
                        </section>
                    )}
                    {degisti && <KaydetCubugu bekliyor={bekliyor} onVazgec={() => setForm(icerik(i))} onKaydet={kaydet} />}
                </div>
            )}
            {sekme === 'customer' && <MusteriKunyesi musteri={i.musteri} />}
            {sekme === 'documents' && (
                <div className="space-y-4">
                    {i.duzenlenir && <div className="flex justify-end"><Button size="sm" variant="secondary" leftIcon={<Plus size={14} />} onClick={() => setBelge(true)}>Belge Ekle</Button></div>}
                    <KanitListesi kanitlar={i.belgeler} bosMetin="İncelemeye belge eklenmedi." onDegisti={yukle} kararYetkisi="SANCTION:MATCH_APPROVE" kararVerilebilir={false} silinebilir={i.duzenlenir} />
                </div>
            )}
            {sekme === 'history' && <HistoryTimeline logs={i.history} emptyMessage="Bu incelemede henüz bir işlem yapılmamış." />}

            {belge && <KanitEkleModal altBaslik={`${i.no} ${i.musteri.ad_soyad}`} onClose={() => setBelge(false)} yukle={(d, b) => incelemeApi.belge(i.id, d, b)} onEklendi={yukle} />}
        </div>
    );
}

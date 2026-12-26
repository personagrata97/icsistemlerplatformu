'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { AlertOctagon, Eye, FileText, History, RotateCcw } from 'lucide-react';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import AyarSatiri from '@/components/settings/AyarSatiri';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import EmptyState from '@/components/ui/EmptyState';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import KaydetCubugu from '@/components/ui/KaydetCubugu';
import LoadingState from '@/components/ui/LoadingState';
import SectionCard from '@/components/ui/SectionCard';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useAyrilmaUyarisi from '@/hooks/useAyrilmaUyarisi';
import { epostaApi, type MetinDetayi, type MetinIcerigi, type Onizleme } from '@/lib/eposta-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { ayarModulu } from '@/lib/navigation';

const icerik = ({ konu, metin, acik }: MetinIcerigi): MetinIcerigi => ({ konu, metin, acik });

export default function MetinSayfasi() {
    const { kod } = useParams<{ kod: string }>();
    const { showToast } = useToast();
    const [veri, setVeri] = useState<MetinDetayi | null>(null);
    const [form, setForm] = useState<MetinIcerigi | null>(null);
    const [onizleme, setOnizleme] = useState<Onizleme | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [bekliyor, setBekliyor] = useState(false);
    const konu = useRef<HTMLInputElement>(null), metin = useRef<HTMLTextAreaElement>(null), sonAlan = useRef<'konu' | 'metin'>('metin');
    const yukle = useCallback(async () => {
        try {
            const yeni = await epostaApi.metin(kod);
            setVeri(yeni);
            setForm(icerik(yeni));
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Metin okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [kod, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(veri?.ad, veri ? ayarModulu(veri.modul) : undefined);
    const degisti = !!veri && !!form && JSON.stringify(form) !== JSON.stringify(icerik(veri));
    useAyrilmaUyarisi(degisti);

    // Yazarken sunucuya her harfte gidilmez.
    useEffect(() => {
        if (!form?.konu.trim() || !form.metin.trim()) return;
        let gecerli = true;
        const t = setTimeout(() => epostaApi.onizle(kod, form).then(o => { if (gecerli) setOnizleme(eski => (o.hata && eski ? { ...eski, hata: o.hata } : o)); }).catch(() => undefined), 400);
        return () => { gecerli = false; clearTimeout(t); };
    }, [kod, form]);

    if (yukleniyor) return <LoadingState message="Metin yükleniyor..." />;
    if (!veri || !form) return <EmptyState icon={AlertOctagon} title="Metin bulunamadı" description="Bu metni ilgili modülün yöneticisi düzenler." />;

    /** Alan, imlecin son durduğu yere yazılır. */
    const alanEkle = (ad: string) => {
        const kutu = sonAlan.current === 'konu' ? konu.current : metin.current, eklenen = `{${ad}}`;
        if (!kutu) return;
        const bas = kutu.selectionStart ?? kutu.value.length, son = kutu.selectionEnd ?? bas;
        setForm({ ...form, [sonAlan.current]: kutu.value.slice(0, bas) + eklenen + kutu.value.slice(son) });
        requestAnimationFrame(() => { kutu.focus(); kutu.setSelectionRange(bas + eklenen.length, bas + eklenen.length); });
    };
    const kaydet = async () => {
        setBekliyor(true);
        try {
            await epostaApi.kaydet(kod, form);
            await yukle();
            showToast('Metin kaydedildi. Bundan sonra gönderilenlerde kullanılır.', 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Metin kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const varsayilanda = form.konu === veri.varsayilan.konu && form.metin === veri.varsayilan.metin;
    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
                <SectionCard
                    title="Metin" subtitle={veri.aciklama} icon={<FileText size={16} />} compact
                    actions={!varsayilanda && <Button size="sm" variant="secondary" leftIcon={<RotateCcw size={14} />} onClick={() => setForm({ ...form, ...veri.varsayilan })}>Varsayılana Dön</Button>}
                >
                    <div className="space-y-4">
                        {veri.tur === 'EPOSTA' && !veri.kapanmaz && <AyarSatiri ad="Bu e-posta gönderilsin" aciklama="Kapatılırsa bu konuda e-posta çıkmaz" acik={form.acik} onDegis={acik => setForm({ ...form, acik })} />}
                        {onizleme?.hata && <Alert variant="error" size="sm" title={onizleme.hata} />}
                        <FormInput ref={konu} label="Konu" required maxLength={200} value={form.konu} onFocus={() => { sonAlan.current = 'konu'; }} onChange={e => setForm({ ...form, konu: e.target.value })} />
                        <FormTextarea ref={metin} label="Metin" required rows={16} maxLength={10000} value={form.metin} onFocus={() => { sonAlan.current = 'metin'; }} onChange={e => setForm({ ...form, metin: e.target.value })} />
                        <CustomSelect label="Alan Ekle" placeholder="İmlecin olduğu yere eklenecek alanı seçin" value="" showSearch options={veri.alanlar.map(a => ({ value: a, label: a }))} onChange={v => alanEkle(v as string)} />
                    </div>
                </SectionCard>
                <SectionCard title="Önizleme" subtitle="Alanlar örnek bilgilerle doldurulur" icon={<Eye size={16} />} compact>
                    {!onizleme || (!onizleme.html && !onizleme.yazi) ? <LoadingState message="Önizleme hazırlanıyor..." /> : (
                        <div className="space-y-3">
                            <p className="text-sm text-slate-700"><span className="text-slate-500">Konu:</span> <span className="font-semibold">{onizleme.konu}</span></p>
                            {onizleme.html
                                ? <iframe title="E-postanın görünüşü" sandbox="allow-same-origin" srcDoc={onizleme.html} className="h-[560px] w-full rounded-xl border border-slate-200 bg-parlak" />
                                : <div className="max-h-[560px] overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 p-4 text-sm leading-6 text-slate-800">{onizleme.yazi}</div>}
                        </div>
                    )}
                </SectionCard>
            </div>
            <SectionCard title="Geçmiş" icon={<History size={16} />} compact><HistoryTimeline logs={veri.gecmis} emptyMessage="Bu metin değiştirilmedi." /></SectionCard>
            {degisti && <KaydetCubugu bekliyor={bekliyor} onVazgec={() => setForm(icerik(veri))} onKaydet={kaydet} />}
        </div>
    );
}

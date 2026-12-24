'use client';

import React, { useState } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import SectionCard from '@/components/ui/SectionCard';
import { useAuth } from '@/context/AuthContext';
import { useBackgroundTasks } from '@/context/BackgroundTaskContext';
import { getUserErrorMessage } from '@/lib/error-utils';
import { sanctionApi } from '@/lib/sanction-api';
import { dogumYaz, ESLESME_TURU, KAYIT_TURU, type SorguKaydi } from '@/lib/yaptirim';

const adet = (n: number) => n.toLocaleString('tr-TR');

export default function MusteriTarama() {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const { runTrackedJob } = useBackgroundTasks();
    const [aranan, setAranan] = useState('');
    const [dogum, setDogum] = useState('');
    const [sorgu, setSorgu] = useState<{ aranan: string; kayitSayisi: number; sonuclar: SorguKaydi[] } | null>(null);
    const [sorgulaniyor, setSorgulaniyor] = useState(false);
    const [onay, setOnay] = useState(false);
    const [taraniyor, setTaraniyor] = useState(false);

    const sorgula = async (e: React.FormEvent) => {
        e.preventDefault();
        const metin = aranan.trim();
        if (metin.length < 3) return showToast('Ad ya da kimlik numarası girin.', 'warning');
        setSorgulaniyor(true);
        try {
            setSorgu({ aranan: metin, ...(await sanctionApi.query(metin, dogum)) });
        } catch (hata) {
            showToast(getUserErrorMessage(hata, 'Sorgu yapılamadı.'), 'error');
        } finally {
            setSorgulaniyor(false);
        }
    };

    const tumunuTara = async () => {
        setOnay(false);
        setTaraniyor(true);
        await runTrackedJob({
            title: 'Müşteri taraması', initialStage: 'Müşteriler listelerle karşılaştırılıyor',
            execute: () => sanctionApi.screenPortfolio(),
            onSuccess: s => showToast(s.eslesmeSayisi ? `${adet(s.tarananKayitSayisi)} müşteri tarandı, ${adet(s.eslesmeSayisi)} yeni eşleşme bulundu.` : `${adet(s.tarananKayitSayisi)} müşteri tarandı, yeni eşleşme yok.`, s.eslesmeSayisi ? 'warning' : 'success'),
        });
        setTaraniyor(false);
    };

    return (
        <div className="space-y-6">
            <SectionCard title="Ad ya da Kimlik Sorgusu" compact>
                <form onSubmit={sorgula} className="flex flex-col gap-4 md:flex-row md:items-end">
                    <div className="flex-1"><FormInput label="Ad, ünvan ya da kimlik no" required maxLength={200} leftIcon={<Search size={16} />} value={aranan} onChange={e => setAranan(e.target.value)} /></div>
                    <div className="md:w-56"><DatePicker label="Doğum tarihi" value={dogum} onChange={setDogum} /></div>
                    <Button type="submit" yetki="SANCTION:SCREEN" isLoading={sorgulaniyor} leftIcon={<Search size={16} />}>Sorgula</Button>
                </form>
            </SectionCard>

            {sorgu && (
                <div className="space-y-4">
                    <Alert
                        variant={sorgu.sonuclar.length ? 'warning' : 'success'}
                        title={sorgu.sonuclar.length ? `${sorgu.aranan} için ${adet(sorgu.sonuclar.length)} benzer kayıt bulundu` : `${sorgu.aranan} için benzer kayıt yok`}
                        description={`${adet(sorgu.kayitSayisi)} liste kaydına bakıldı.`}
                    />
                    {sorgu.sonuclar.length > 0 && (
                        <DataTable<SorguKaydi>
                            data={sorgu.sonuclar} rowKey="id" paginated itemsPerPage={20} itemUnit="kayıt" emptyIcon={ShieldCheck}
                            columns={[
                                { key: 'ad', header: 'Listedeki Ad', sortable: true, width: '260px', align: 'left', render: k => <div className="min-w-[200px] text-sm"><span className="font-semibold text-slate-900">{k.ad}</span>{k.eslesenAd !== k.ad && <span className="block text-xs text-slate-500">Diğer adı: {k.eslesenAd}</span>}<span className="block text-xs text-slate-500">{k.liste}</span></div> },
                                { key: 'tur', header: 'Tür', sortable: true, width: '130px', render: k => <span className="whitespace-nowrap text-sm text-slate-600">{KAYIT_TURU[k.tur] ?? k.tur}</span> },
                                { key: 'dogumTarihleri', header: 'Doğum Tarihi', sortable: false, width: '140px', render: k => <span className="text-sm tabular-nums text-slate-600">{dogumYaz(k.dogumTarihleri.slice(0, 2)) || '-'}{k.dogumTarihleri.length > 2 && ` (+${k.dogumTarihleri.length - 2})`}</span> },
                                { key: 'uyruk', header: 'Uyruk', sortable: false, width: '130px', render: k => <span className="text-sm text-slate-600">{k.uyruk || '-'}</span> },
                                { key: 'aciklama', header: 'Açıklama', sortable: false, grow: true, align: 'left', render: k => <span className="line-clamp-2 text-sm text-slate-600">{k.aciklama || '-'}</span> },
                                { key: 'eslesmeTuru', header: 'Eşleşen Bilgi', sortable: true, width: '150px', render: k => <span className="whitespace-nowrap text-sm text-slate-600">{ESLESME_TURU[k.eslesmeTuru] ?? k.eslesmeTuru}</span> },
                                { key: 'skor', header: 'Benzerlik', sortable: true, width: '110px', align: 'right', render: k => <span className="text-sm tabular-nums text-slate-700">{k.skor}</span> },
                            ]}
                        />
                    )}
                </div>
            )}

            {yetkili('SANCTION:SCREEN') && (
                <SectionCard title="Bütün Müşteriler" subtitle="Müşteriler her gece kendiliğinden taranır" compact actions={<Button variant="secondary" isLoading={taraniyor} onClick={() => setOnay(true)}>Şimdi Tara</Button>}>
                    <p className="text-sm text-slate-600">Bulunan eşleşmeler Tarama Sonuçları ekranına düşer. Yanlış olduğuna karar verilen eşleşme, listedeki kayıt değişmedikçe yeniden açılmaz.</p>
                </SectionCard>
            )}
            <ConfirmModal isOpen={onay} onClose={() => setOnay(false)} onConfirm={tumunuTara} title="Bütün Müşterileri Tara" message="Bütün müşteriler yüklü listelerle karşılaştırılacak. Tarama arka planda sürer." confirmText="Taramayı Başlat" variant="primary" />
        </div>
    );
}

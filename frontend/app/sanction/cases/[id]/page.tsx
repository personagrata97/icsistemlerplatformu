'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AlertOctagon, Download, FileCheck, FileText, History, MessageSquarePlus, Paperclip, Plus, ShieldAlert, UserRound } from 'lucide-react';
import BildirimDosyasi from '@/components/sanction/vaka/BildirimDosyasi';
import VakaIslemleri from '@/components/sanction/vaka/VakaIslemleri';
import MusteriKunyesi from '@/components/sanction/MusteriKunyesi';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import KanitEkleModal from '@/components/shared/kanit/KanitEkleModal';
import KanitListesi from '@/components/shared/kanit/KanitListesi';
import KalanSure from '@/components/shared/KalanSure';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import FormTextarea from '@/components/ui/FormTextarea';
import KaydetCubugu from '@/components/ui/KaydetCubugu';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import MoneyText from '@/components/ui/MoneyText';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useAyrilmaUyarisi from '@/hooks/useAyrilmaUyarisi';
import useUrlTab from '@/hooks/useUrlTab';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import { VAKA_ADI, vakaApi, type BildirimDosyasi as Dosya, type FormTanimi, type VakaDetayi } from '@/lib/vaka-api';
import { ONCE_KAYDEDIN, yazin } from '@/lib/kapali';

export default function VakaSayfasi() {
    const { id } = useParams<{ id: string }>();
    const { showToast } = useToast();
    const [v, setV] = useState<VakaDetayi | null>(null);
    const [dosya, setDosya] = useState<Dosya | null>(null);
    const [tanim, setTanim] = useState<FormTanimi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [bekliyor, setBekliyor] = useState(false);
    const [pencere, setPencere] = useState<'not' | 'belge' | null>(null);
    const [sekme, setSekme] = useUrlTab(['details', 'customer', 'dossier', 'documents', 'history'] as const, 'details');
    const yerlestir = (yeni: VakaDetayi) => { setV(yeni); setDosya(yeni.dosya); };
    const yukle = useCallback(async () => {
        try {
            const [vaka, form] = await Promise.all([vakaApi.getir(id), vakaApi.formTanimi()]);
            setTanim(form);
            yerlestir(vaka);
        } catch (e) {
            setV(null);
            showToast(getUserErrorMessage(e, 'Vaka okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(v?.no, v?.konu);
    const degisti = !!v && v.durum === 'HAZIRLIK' && JSON.stringify(dosya) !== JSON.stringify(v.dosya);
    useAyrilmaUyarisi(degisti);

    if (yukleniyor) return <LoadingState message="Vaka yükleniyor..." />;
    if (!v || !tanim) return <EmptyState icon={AlertOctagon} title="Vaka bulunamadı" description="Kayıt yok ya da görme yetkiniz yok." />;

    const kapandi = v.durum === 'KAPANDI';
    const adimlar = ['INCELEMEDE', 'KARARDA', ...(kapandi ? ['KAPANDI'] : ['HAZIRLIK', 'HAZIR', 'BILDIRILDI'])] as (keyof typeof VAKA_ADI)[];
    const duzenlenir = v.durum === 'HAZIRLIK' && v.calisabilir;
    const dosyayiKaydet = async () => { if (degisti && dosya) yerlestir(await vakaApi.dosya(v.id, dosya, v.updated_at)); };
    const kaydet = async () => {
        setBekliyor(true);
        try {
            await dosyayiKaydet();
            showToast('Bildirim dosyası kaydedildi.', 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Bildirim dosyası kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const indir = async (is: () => Promise<void>) => {
        try { await is(); } catch (e) { showToast(getUserErrorMessage(e, 'Belge indirilemedi.'), 'error'); }
    };
    const eksik = v.sorunlar.filter(s => s.engel).length;
    const kisi = (k: { displayName: string } | null, tarih?: string | null) => (k ? kimNeZaman(k.displayName, tarih ?? null) : '-');

    return (
        <div className="space-y-6">
            <div className="kayit-karti space-y-6">
                <WorkflowStepper steps={adimlar.map(a => VAKA_ADI[a])} currentIndex={adimlar.indexOf(v.durum)} />

                <div className="flex flex-wrap items-start justify-between gap-4 border-t border-slate-100 pt-5">
                    <div className="min-w-0 flex-1 basis-80 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <CodeBadge code={v.no} kopyala="Vaka No" />
                            <StatusBadge value={VAKA_ADI[v.durum]} />
                        </div>
                        <p className="text-xl font-bold text-slate-900">{v.konu}</p>
                        {v.ilkVaka && <p className="text-sm text-slate-600">İlk bildirim: <KayitBaglantisi href={`/sanction/cases/${v.ilkVaka.id}`} ad={v.ilkVaka.no} /></p>}
                    </div>
                    <VakaIslemleri vaka={v} dosyayiKaydet={dosyayiKaydet} onDegisti={yukle} />
                </div>

                {v.sure?.durum === 'GECIKTI' && <Alert variant="error" title={`Bildirim süresi ${formatDate(v.sure.sonGun)} günü doldu.`} description="Bildirilecekse hemen bildirin ve gecikmenin nedenini vakaya not olarak yazın." />}
                {v.ertelemeSonu && <Alert title={`İşlem ${formatDate(v.ertelemeSonu)} gününe kadar bekletilir.`} description="MASAK bu süre içinde karar bildirmezse işlem olağan akışında sürer." />}

                <SegmentedTabs
                    activeTab={sekme} onChange={s => setSekme(s as typeof sekme)}
                    tabs={[
                        { id: 'details', label: 'Vaka', icon: ShieldAlert },
                        ...(v.musteri ? [{ id: 'customer', label: 'Müşteri', icon: UserRound }] : []),
                        ...(v.dosya ? [{ id: 'dossier', label: 'Bildirim Dosyası', icon: FileCheck, count: eksik || undefined }] : []),
                        { id: 'documents', label: 'Belgeler', icon: Paperclip, count: v.belgeler.length + (v.alindiVar ? 1 : 0) },
                        { id: 'history', label: 'Geçmiş', icon: History },
                    ]}
                />

                {(sekme === 'details' || (sekme === 'customer' && !v.musteri) || (sekme === 'dossier' && !v.dosya)) && (
                    <div className="space-y-6">
                        <DetailMetaGrid columns={4} items={[
                            { label: 'Sorumlu', value: v.sorumlu?.displayName ?? 'Atanmadı' },
                            { label: 'Şüphenin Oluştuğu Gün', value: formatDate(v.supheTarihi ?? v.created_at) },
                            ...(v.sure ? [{ label: 'Bildirim Süresi', value: <KalanSure sure={v.sure} /> }] : []),
                            { label: 'Vakanın Açılışı', value: kimNeZaman(null, v.created_at) },
                            ...(v.oneren ? [{ label: 'Öneren', value: kisi(v.oneren, v.oneriTarihi) }] : []),
                            ...(v.kararVeren ? [{ label: 'Karar Veren', value: kisi(v.kararVeren, v.kararTarihi) }] : []),
                            ...(v.hazirlayan ? [{ label: 'Dosyayı Hazırlayan', value: kisi(v.hazirlayan, v.hazirTarihi) }] : []),
                            ...(v.bildirimNo ? [{ label: 'MASAK Kayıt No', value: v.bildirimNo }, { label: 'Bildirim Tarihi', value: formatDate(v.bildirimTarihi) }, { label: 'Bildirimi Kaydeden', value: v.bildiren?.displayName }] : []),
                        ]} />

                        <section className="space-y-3">
                            <p className="text-sm font-bold text-slate-800">Uyarılar</p>
                            <DataTable
                                data={v.uyarilar} rowKey="id"
                                columns={[
                                    { key: 'ad', header: 'Neden', width: '220px', align: 'left', render: u => <div className="min-w-[170px] text-sm"><span className="font-semibold text-slate-900">{u.ad}</span>{u.olusturan && <span className="block text-xs text-slate-500">{u.olusturan.displayName}</span>}</div> },
                                    { key: 'aciklama', header: 'Açıklama', grow: true, align: 'left', render: u => <span className="whitespace-pre-line text-sm text-slate-700">{u.aciklama}</span> },
                                    { key: 'islemTarihi', header: 'İşlem Tarihi', width: '130px', type: 'date' },
                                    { key: 'tutar', header: 'Tutar', width: '150px', align: 'right', render: u => (u.tutar ? <MoneyText value={u.tutar} /> : '-') },
                                    { key: 'created_at', header: 'Eklenme', width: '160px', type: 'datetime' },
                                ]}
                            />
                        </section>

                        {v.tipler.length > 0 && (
                            <section className="space-y-2">
                                <p className="text-sm font-bold text-slate-800">Şüpheli İşlem Tipleri</p>
                                <ul className="space-y-2">
                                    {v.tipler.map(t => <li key={t} className="flex items-start gap-3 text-sm text-slate-700"><span className="shrink-0"><CodeBadge code={t} /></span><span className="min-w-0 pt-0.5">{tanim.tipler.find(x => x.kod === t)?.ad}</span></li>)}
                                </ul>
                            </section>
                        )}

                        <section className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <p className="text-sm font-bold text-slate-800">Değerlendirmeler ve Notlar</p>
                                <Button size="sm" variant="secondary" leftIcon={<MessageSquarePlus size={14} />} onClick={() => setPencere('not')}>Not Ekle</Button>
                            </div>
                            {v.notlar.length === 0 ? <p className="text-sm text-slate-500">Henüz not yazılmadı.</p> : (
                                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                                    {v.notlar.map(n => (
                                        <li key={n.id} className="space-y-1 p-4">
                                            <p className="text-xs text-slate-500">{n.islem && <span className="font-semibold text-slate-700">{n.islem} · </span>}{kisi(n.yazan, n.created_at)}</p>
                                            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{n.metin}</p>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>

                        {v.digerleri.length > 0 && (
                            <section className="space-y-2">
                                <p className="text-sm font-bold text-slate-800">Aynı Kişinin Öteki Vakaları</p>
                                <ul className="space-y-2">
                                    {v.digerleri.map(d => <li key={d.id} className="flex flex-wrap items-center gap-3 text-sm text-slate-600"><KayitBaglantisi href={`/sanction/cases/${d.id}`} ad={d.no} /><StatusBadge value={VAKA_ADI[d.durum]} /><span>{formatDate(d.created_at)}</span></li>)}
                                </ul>
                            </section>
                        )}
                    </div>
                )}
                {sekme === 'customer' && v.musteri && <MusteriKunyesi musteri={v.musteri} />}
                {sekme === 'dossier' && dosya && (
                    <div className="space-y-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <p className="max-w-3xl text-sm text-slate-600">
                                {duzenlenir ? 'Bölümler MASAK.Online’daki sıradadır. Turuncu satırlar giderilmeden dosya tamamlanmaz. Gri satırları biliyorsanız doldurun.'
                                    : v.durum === 'HAZIR' ? 'MASAK.Online’da formu bu sırayla doldurun. Satırın yanındaki düğme değeri kopyalar. Gönderdikten sonra Bildirimi Kaydet ile alındıyı ekleyin.'
                                        : v.durum === 'BILDIRILDI' ? 'MASAK’a gönderilen bildirimin içeriği. Değiştirilemez.' : null}
                            </p>
                            {['HAZIRLIK', 'HAZIR', 'BILDIRILDI'].includes(v.durum) && <Button size="sm" variant="secondary" leftIcon={<Download size={14} />} disabled={degisti && ONCE_KAYDEDIN} onClick={() => indir(() => vakaApi.pdf(v.id))}>PDF İndir</Button>}
                        </div>
                        {!v.kurulusKodu && ['HAZIRLIK', 'HAZIR'].includes(v.durum) && <Alert title="Kuruluş kodu girilmemiş." description="MASAK’ın kuruma verdiği kodu Uyum Kuralları’ndan girin, bildirim dosyasında yazması gerekiyor." />}
                        <BildirimDosyasi tanim={tanim} dosya={dosya} sorunlar={v.sorunlar} olgular={v.olgular} degistir={duzenlenir ? setDosya : undefined} />
                        {degisti && <KaydetCubugu bekliyor={bekliyor} onVazgec={() => setDosya(v.dosya)} onKaydet={kaydet} />}
                    </div>
                )}
                {sekme === 'documents' && (
                    <div className="space-y-4">
                        {v.acik && v.calisabilir && <div className="flex justify-end"><Button size="sm" variant="secondary" leftIcon={<Plus size={14} />} onClick={() => setPencere('belge')}>Belge Ekle</Button></div>}
                        {v.alindiVar && (
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                                <div className="flex min-w-0 items-center gap-3">
                                    <FileText size={18} className="shrink-0 text-slate-500" />
                                    <div className="min-w-0"><p className="break-words text-sm font-semibold text-slate-900">{v.alindiAdi}</p><p className="text-xs text-slate-500">MASAK alındı belgesi</p></div>
                                </div>
                                <Button size="sm" variant="secondary" leftIcon={<Download size={14} />} onClick={() => indir(() => vakaApi.alindi(v.id))}>İndir</Button>
                            </div>
                        )}
                        <KanitListesi kanitlar={v.belgeler} bosMetin="Vakaya belge eklenmedi." onDegisti={yukle} kararYetkisi="SANCTION:CASE_DECIDE" kararVerilebilir={v.acik} silinebilir={v.acik} />
                    </div>
                )}
                {sekme === 'history' && <HistoryTimeline logs={v.history} emptyMessage="Bu vakada henüz bir işlem yapılmamış." />}
            </div>

            {pencere === 'not' && <NotPenceresi v={v} onClose={() => setPencere(null)} onEklendi={yukle} />}
            {pencere === 'belge' && <KanitEkleModal altBaslik={`${v.no} ${v.konu}`} onClose={() => setPencere(null)} yukle={(d, b) => vakaApi.belge(v.id, d, b)} onEklendi={yukle} />}
        </div>
    );
}

function NotPenceresi({ v, onClose, onEklendi }: { v: VakaDetayi; onClose: () => void; onEklendi: () => void }) {
    const { showToast } = useToast();
    const [metin, setMetin] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const kaydet = async () => {
        setBekliyor(true);
        try {
            await vakaApi.not(v.id, metin.trim());
            showToast('Not eklendi.', 'success');
            onClose();
            onEklendi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Not eklenemedi.'), 'error');
            setBekliyor(false);
        }
    };
    return (
        <Modal isOpen onClose={onClose} title="Not Ekle" altBaslik={`${v.no} ${v.konu}`} size="md" isBusy={bekliyor} footer={<ModalFooter onCancel={onClose} onSubmit={kaydet} loading={bekliyor} disabled={yazin(metin, 'Notu', 3)} />}>
            <FormTextarea label="Not" required rows={6} maxLength={10000} helperText="Eklenen not değişmez ve silinmez." value={metin} onChange={e => setMetin(e.target.value)} />
        </Modal>
    );
}

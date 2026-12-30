'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AlertOctagon, FileText, History, MessageSquare, MessageSquarePlus, Paperclip, StickyNote } from 'lucide-react';
import EtikEkleri from '@/components/audit/ethics/EtikEkleri';
import EtikIslemleri, { etikAdi } from '@/components/audit/ethics/EtikIslemleri';
import Yazisma from '@/components/audit/ethics/Yazisma';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import KalanSure from '@/components/shared/KalanSure';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import FormTextarea from '@/components/ui/FormTextarea';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import LoadingState from '@/components/ui/LoadingState';
import MetinBolumu from '@/components/ui/MetinBolumu';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useUrlTab from '@/hooks/useUrlTab';
import { getUserErrorMessage } from '@/lib/error-utils';
import { EK_SINIRI, ETIK_DURUMU, etikApi, type EtikDetayi } from '@/lib/etik-api';
import { formatDate, formatPhone, kimNeZaman } from '@/lib/format-utils';
import { yazin } from '@/lib/kapali';

/** İncelenmeden kapatılan bildirim beyan ve inceleme aşamalarından geçmez. */
function asamalar(v: EtikDetayi) {
    const { YENI, BEYANDA, INCELENIYOR, ONAYDA, KAPANDI } = ETIK_DURUMU;
    const yol = v.assignee || (v.status !== ONAYDA && v.status !== KAPANDI) ? [YENI, BEYANDA, INCELENIYOR, ONAYDA, KAPANDI] : [YENI, ONAYDA, KAPANDI];
    const alt = {
        [YENI]: formatDate(v.gelis), [BEYANDA]: kimNeZaman(v.assignee?.displayName, v.assignedAt), [INCELENIYOR]: v.assignee?.displayName, [ONAYDA]: v.sonuc && kimNeZaman(v.sonuc.sunan?.displayName, v.sonuc.sunulma), [KAPANDI]: kimNeZaman(v.kapatan?.displayName, v.closedAt),
    };
    const simdi = yol.indexOf(v.status);
    return { adimlar: yol.map((label, i) => ({ label, alt: i <= simdi ? alt[label] : undefined })), simdi };
}

export default function EtikBildirimSayfasi() {
    const { id } = useParams<{ id: string }>();
    const { showToast } = useToast();
    const [v, setV] = useState<EtikDetayi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [notAcik, setNotAcik] = useState(false);
    const [sekme, setSekme] = useUrlTab(['details', 'messages', 'notes', 'documents', 'history'] as const, 'details');
    const yukle = useCallback(async () => {
        try {
            setV(await etikApi.getir(id));
        } catch (e) {
            setV(null);
            showToast(getUserErrorMessage(e, 'Bildirim okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(v?.recordNo, v?.type);

    if (yukleniyor) return <LoadingState message="Bildirim yükleniyor..." />;
    if (!v) return <EmptyState icon={AlertOctagon} title="Bildirim bulunamadı" description="Kayıt yok ya da görme yetkiniz yok." />;

    const { adimlar, simdi } = asamalar(v), s = v.sonuc;
    const acikSekme = v.icerikAcik ? sekme : 'details';

    return (
        <div className="space-y-6">
            <div className="kayit-karti space-y-6">
                <WorkflowStepper steps={adimlar} currentIndex={simdi} />

                <div className="flex flex-wrap items-start justify-between gap-4 border-t border-slate-100 pt-5">
                    <div className="min-w-0 flex-1 basis-80 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                            {v.recordNo && <CodeBadge code={v.recordNo} kopyala="Kayıt No" />}
                            <StatusBadge value={v.status} />
                            <StatusBadge type="risk" value={v.priority} />
                        </div>
                        <p className="text-xl font-bold text-slate-900">{v.type}</p>
                    </div>
                    <EtikIslemleri kayit={v} onDegisti={yukle} />
                </div>

                {v.sure?.durum === 'GECIKTI' && <Alert variant="error" title={`İnceleme süresi ${formatDate(v.sure.sonGun)} günü doldu.`} />}
                {!v.icerikAcik && <Alert title="Bildirimin içeriği kapalı." description="Çıkar çatışması beyanınızı verince açılır." />}

                {v.icerikAcik && (
                    <SegmentedTabs
                        activeTab={sekme} onChange={x => setSekme(x as typeof sekme)}
                        tabs={[
                            { id: 'details', label: 'Bildirim', icon: FileText },
                            { id: 'messages', label: 'Yazışma', icon: MessageSquare, count: v.mesajlar.length || undefined },
                            { id: 'notes', label: 'İnceleme Notları', icon: StickyNote, count: v.notlar.length || undefined },
                            { id: 'documents', label: 'Dosyalar', icon: Paperclip, count: v.ekler.length || undefined },
                            { id: 'history', label: 'Geçmiş', icon: History },
                        ]}
                    />
                )}

                {acikSekme === 'details' && (
                    <div className="space-y-6">
                        <DetailMetaGrid columns={4} items={[
                            { label: 'Geliş Yolu', value: v.source },
                            { label: 'Geliş Tarihi', value: formatDate(v.gelis) },
                            { label: 'İnceleyen', value: v.assignee?.displayName ?? 'Seçilmedi' },
                            ...(v.sure ? [{ label: 'İnceleme Süresi', value: <KalanSure sure={v.sure} birim="gün" /> }] : []),
                            ...(v.icerikAcik ? [{ label: 'Bildirim Sahibi', value: v.anonymous ? 'Anonim' : v.name || 'Adını yazmadı' }] : []),
                            ...(v.email ? [{ label: 'E-posta', value: v.email }] : []),
                            ...(v.phone ? [{ label: 'Telefon', value: formatPhone(v.phone) }] : []),
                            ...(v.gizlenenler.length ? [{ label: 'Bildirimi Göremeyenler', value: v.gizlenenler.map(k => k.displayName).join(', '), colSpan: 2 as const }] : []),
                        ]} />
                        {s?.gecerli && (
                            <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                                <MetinBolumu baslik={`Sonuç: ${s.ad}`} alt={`${kimNeZaman(s.sunan?.displayName, s.sunulma)} onaya sundu`}>{s.ozet}</MetinBolumu>
                                {(s.disiplin.oneri || s.disiplin.aciklama) && <MetinBolumu baslik={`Disiplin Önerisi: ${s.disiplin.oneri ?? 'Yok'}`}>{s.disiplin.aciklama || 'Açıklama yazılmadı.'}</MetinBolumu>}
                                {(v.denetimler.length > 0 || v.bulgu) && (
                                    <section className="space-y-1">
                                        <p className="text-sm font-bold text-slate-800">Bağlı Kayıtlar</p>
                                        <ul className="space-y-1 text-sm">
                                            {v.denetimler.map(d => <li key={d.id}><KayitBaglantisi href={`/audit/audits/${d.id}`} kod={d.auditCode ?? undefined} ad={d.title} /></li>)}
                                            {v.bulgu && <li><KayitBaglantisi href={`/audit/findings/${v.bulgu.id}`} kod={v.bulgu.code ?? undefined} ad={v.bulgu.title} /></li>}
                                        </ul>
                                    </section>
                                )}
                            </div>
                        )}
                        {v.adiGecenler && <MetinBolumu baslik="Bildirimde Adı Geçenler">{v.adiGecenler}</MetinBolumu>}
                        {v.description && <MetinBolumu baslik="Bildirimin İçeriği">{v.description}</MetinBolumu>}
                    </div>
                )}
                {acikSekme === 'messages' && (
                    <Yazisma
                        mesajlar={v.mesajlar.map(m => ({ id: m.id, metin: m.metin, benden: !m.sahibinden, yazan: m.sahibinden ? 'Bildirim sahibi' : m.yazan?.displayName ?? 'Kurum', tarih: m.created_at }))} bosMetin="Bildirim sahibiyle yazışma yok"
                        gonder={v.yazabilir ? metin => etikApi.mesaj(v.id, metin) : undefined} onGonderildi={yukle}
                        yardim={`Bildirim sahibi mesajı takip koduyla görür${v.epostasiVar ? ', mesaj e-posta adresine de gider' : ''}. Adınız görünmez.`}
                    />
                )}
                {acikSekme === 'notes' && (
                    <section className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="text-sm text-slate-600">Bildirim sahibi bu notları görmez.</p>
                            {v.yazabilir && <Button size="sm" variant="secondary" leftIcon={<MessageSquarePlus size={14} />} onClick={() => setNotAcik(true)}>Not Ekle</Button>}
                        </div>
                        {v.notlar.length === 0 ? <EmptyState variant="minimal" title="Not yok" /> : (
                            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                                {v.notlar.map(n => (
                                    <li key={n.id} className="space-y-1 p-4">
                                        <p className="text-xs text-slate-500">{kimNeZaman(n.yazan?.displayName, n.created_at)}</p>
                                        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700 [overflow-wrap:anywhere]">{n.metin}</p>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                )}
                {acikSekme === 'documents' && (
                    <EtikEkleri
                        ekler={v.ekler.map(e => ({ id: e.id, ad: e.ad, boyut: e.boyut, yukleyen: e.yukleyen?.displayName ?? 'Bildirim sahibi', tarih: e.created_at, oku: () => etikApi.ek(e.dosya) }))} bosMetin="Bildirime dosya eklenmedi." altBaslik={etikAdi(v)}
                        yukle={v.yazabilir ? d => etikApi.belge(v.id, d) : undefined} enBuyuk={EK_SINIRI.kurum} uyari="Eklediğiniz dosyayı bildirim sahibi görmez." onEklendi={yukle}
                    />
                )}
                {acikSekme === 'history' && <HistoryTimeline logs={v.gecmis} emptyMessage="Bu bildirimde henüz bir işlem yapılmamış." />}
            </div>
            {notAcik && <NotPenceresi v={v} onClose={() => setNotAcik(false)} onEklendi={yukle} />}
        </div>
    );
}

function NotPenceresi({ v, onClose, onEklendi }: { v: EtikDetayi; onClose: () => void; onEklendi: () => void }) {
    const { showToast } = useToast();
    const [metin, setMetin] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const kaydet = async () => {
        setBekliyor(true);
        try {
            await etikApi.not(v.id, metin.trim());
            showToast('Not eklendi.', 'success');
            onClose();
            onEklendi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Not eklenemedi.'), 'error');
            setBekliyor(false);
        }
    };
    return (
        <Modal isOpen onClose={onClose} title="Not Ekle" altBaslik={etikAdi(v)} size="md" isBusy={bekliyor} footer={<ModalFooter onCancel={onClose} onSubmit={kaydet} loading={bekliyor} disabled={yazin(metin, 'Notu', 2)} />}>
            <FormTextarea label="Not" required rows={6} maxLength={10000} helperText="Eklenen not değişmez ve silinmez." value={metin} onChange={e => setMetin(e.target.value)} />
        </Modal>
    );
}

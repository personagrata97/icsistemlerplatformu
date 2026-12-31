'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Download, Gavel, ListChecks, Mail, MessageSquare } from 'lucide-react';
import ItirazPenceresi from '@/components/audit/finding/ItirazPenceresi';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import FormTextarea from '@/components/ui/FormTextarea';
import MetinBolumu from '@/components/ui/MetinBolumu';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SectionCard from '@/components/ui/SectionCard';
import StatusBadge from '@/components/ui/StatusBadge';
import StructuredText from '@/components/ui/StructuredText';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { auditApi, type BirimMesaji, type ExtensionRequest, type Finding, type Itiraz } from '@/lib/audit-api';
import { formatDate, formatDateTime, kimNeZaman } from '@/lib/format-utils';
import { belgeIndir } from '@/lib/belgeler';
import { AKSIYON_DURUMU } from '@/lib/aksiyon';
import { BULGU, ITIRAZ_DURUMU, itirazBekliyor, SONUCLANMIS } from '@/lib/finding-status';
import { getUserErrorMessage } from '@/lib/error-utils';
import { yazin } from '@/lib/kapali';

interface Props {
    bulgu: Finding;
    onDegisti: () => void;
}

const BIRIM_GORUSU = { KATILIYOR: 'Birim bulguya katılıyor', KISMEN_KATILIYOR: 'Birim bulguya kısmen katılıyor', KATILMIYOR: 'Birim bulguya katılmıyor' };
const Bos = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-slate-500">{children}</p>;

/** Tebliğden sonra birimle yürütülen kısım: yanıt, itiraz, aksiyonlar, süre uzatma talepleri ve yazışma */
export default function BulguBirimSekmesi({ bulgu, onDegisti }: Props) {
    const { showToast } = useToast();
    const { user, yetkili } = useAuth();
    const [mesajlar, setMesajlar] = useState<BirimMesaji[]>([]);
    const [metin, setMetin] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const [karar, setKarar] = useState<{ talep: ExtensionRequest; sonuc: 'Onaylandı' | 'Reddedildi' } | null>(null);
    const [itiraz, setItiraz] = useState<Itiraz | null>(null);
    const [not, setNot] = useState('');
    const id = String(bulgu.id);

    const mesajlariOku = useCallback(async () => {
        try {
            setMesajlar(await auditApi.getConciliationMessages(id));
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Yazışmalar okunamadı.'), 'error');
        }
    }, [id, showToast]);

    useEffect(() => { if (bulgu.notificationDate) mesajlariOku(); }, [bulgu.notificationDate, mesajlariOku]);

    const talebiGeriCek = async (talepId: string) => {
        setBekliyor(true);
        try {
            await auditApi.withdrawExtensionRequest(talepId);
            showToast('Süre uzatma talebi geri çekildi.', 'success');
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Talep geri çekilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    const gonder = async () => {
        setBekliyor(true);
        try {
            await auditApi.addConciliationMessage(id, metin.trim());
            setMetin('');
            await mesajlariOku();
            showToast('Mesaj birime gönderildi.', 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Mesaj gönderilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    const kararVer = async () => {
        if (!karar) return;
        setBekliyor(true);
        try {
            await auditApi.handleExtensionRequest(karar.talep.id, karar.sonuc, not.trim());
            showToast(karar.sonuc === 'Onaylandı' ? 'Süre uzatma onaylandı, termin tarihi güncellendi.' : 'Süre uzatma talebi reddedildi.', 'success');
            setKarar(null);
            setNot('');
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Karar kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    if (!bulgu.notificationDate) {
        return <Alert size="sm" title="Bulgu henüz tebliğ edilmedi" description="Birimin yanıtı, itirazı ve süre uzatma talepleri tebliğden sonra burada görünür." />;
    }

    const aksiyonlar = bulgu.actions ?? [];
    const talepler = bulgu.extensionRequests ?? [];
    const itirazlar = bulgu.findingObjections ?? [];

    return (
        <div className="space-y-6">
            {bulgu.status === BULGU.TEBLIG_EDILDI && bulgu.yanitIadeGerekcesi && (
                <Alert
                    variant="warning" title="Birimden yeniden yanıt bekleniyor"
                    description={<><p className="whitespace-pre-line">{bulgu.yanitIadeGerekcesi}</p>{bulgu.yanitSonTarihi && <p className="mt-1">Yanıt için son tarih: {formatDate(bulgu.yanitSonTarihi)}</p>}</>}
                />
            )}
            <SectionCard
                title="Birim Yanıtı" icon={<MessageSquare />}
                subtitle={bulgu.birimGorusu && bulgu.responseDate ? kimNeZaman(bulgu.yanitlayan, bulgu.responseDate) : undefined}
                actions={
                    <Button variant="secondary" size="sm" leftIcon={<Download size={14} />} onClick={() => belgeIndir.mutabakat(String(bulgu.id)).catch(e => showToast(getUserErrorMessage(e, 'Form indirilemedi.'), 'error'))}>Mutabakat Formu</Button>
                }
            >
                {bulgu.departmentResponse || bulgu.isAgreed != null ? (
                    <div className="space-y-2">
                        {bulgu.isAgreed != null && <p className="text-sm font-bold text-slate-900">{bulgu.birimGorusu && BIRIM_GORUSU[bulgu.birimGorusu]}</p>}
                        <StructuredText text={bulgu.departmentResponse || bulgu.disagreementReason || undefined} emptyText="Açıklama yazılmamış." />
                        {bulgu.yanitDegerlendirmesi && <MetinBolumu baslik="Teftiş Kurulunun Görüşü">{bulgu.yanitDegerlendirmesi}</MetinBolumu>}
                    </div>
                ) : <Bos>Birim henüz yanıt vermedi.</Bos>}
            </SectionCard>

            {itirazlar.length > 0 && (
                <SectionCard
                    title="Birimin İtirazı" icon={<Gavel />}
                >
                    <ul className="divide-y divide-slate-100">
                        {itirazlar.map(i => (
                            <li key={i.id} className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-xs text-slate-500">{kimNeZaman(i.itirazEden?.displayName, i.itirazTarihi)}</p>
                                    <p className="text-sm text-slate-800 whitespace-pre-line">{i.itirazGerekce}</p>
                                    {i.kararGerekce && <p className="text-xs text-slate-600 mt-1"><b>Karar gerekçesi:</b> {i.kararGerekce}</p>}
                                </div>
                                <div className="flex items-center gap-2">
                                    <StatusBadge value={ITIRAZ_DURUMU[i.durum] ?? i.durum} />
                                    {itirazBekliyor(i.durum) && yetkili('AUDIT:EDIT', 'AUDIT:FINDING_APPROVE') && <Button size="sm" variant="secondary" onClick={() => setItiraz(i)}>Değerlendir</Button>}
                                </div>
                            </li>
                        ))}
                    </ul>
                </SectionCard>
            )}

            <SectionCard title="Aksiyonlar" icon={<ListChecks />}>
                {aksiyonlar.length === 0 ? <Bos>Birim henüz aksiyon bildirmedi.</Bos> : (
                    <ul className="divide-y divide-slate-100">
                        {aksiyonlar.map(a => (
                            <li key={a.id} className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-sm text-slate-800 whitespace-pre-line">{a.action}</p>
                                    <p className="text-xs text-slate-500 mt-1">{[a.dueDate && `Termin: ${formatDate(a.dueDate)}`, a.responsible && `Sorumlu: ${a.responsible}`].filter(Boolean).join(' · ')}</p>
                                </div>
                                {a.status && <StatusBadge value={AKSIYON_DURUMU[a.status] ?? a.status} />}
                            </li>
                        ))}
                    </ul>
                )}
            </SectionCard>

            {talepler.length > 0 && (
                <SectionCard title="Süre Uzatma Talepleri" icon={<CalendarClock />}>
                    <ul className="divide-y divide-slate-100">
                        {talepler.map(t => (
                            <li key={t.id} className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-slate-800">{formatDate(t.currentDeadline)} yerine {formatDate(t.requestedDeadline)}</p>
                                    <p className="text-xs text-slate-500">{kimNeZaman(t.requestorName, t.createdAt)}</p>
                                    <p className="text-sm text-slate-700 whitespace-pre-line mt-1">{t.reason}</p>
                                    {t.ustOnaylayan && <p className="text-xs text-slate-600 mt-1"><b>Onaylayan üst yönetici:</b> {t.ustOnaylayan}. Onay belgesi Kanıtlar ve Dayanaklar sekmesinde.</p>}
                                    {t.notes && <p className="text-xs text-slate-600 mt-1"><b>Karar notu:</b> {t.notes}</p>}
                                </div>
                                {t.status === 'Beklemede' && yetkili('AUDIT:FINDING_APPROVE') && t.requestorId !== user?.id ? (
                                    <div className="flex items-center gap-2">
                                        <Button size="sm" variant="secondary" onClick={() => setKarar({ talep: t, sonuc: 'Reddedildi' })}>Reddet</Button>
                                        <Button size="sm" onClick={() => setKarar({ talep: t, sonuc: 'Onaylandı' })}>Onayla</Button>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2">
                                        <StatusBadge value={t.status} />
                                        {t.status === 'Beklemede' && t.requestorId === user?.id && yetkili('AUDIT:EDIT') && (
                                            <Button size="sm" variant="secondary" bekle={bekliyor} onClick={() => talebiGeriCek(t.id)}>Geri Çek</Button>
                                        )}
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                </SectionCard>
            )}

            <SectionCard title="Birimle Yazışma" icon={<Mail />}>
                <div className="space-y-4">
                    {mesajlar.length === 0 ? <Bos>Henüz mesaj yok.</Bos> : (
                        <ul className="divide-y divide-slate-100">
                            {mesajlar.map(m => (
                                <li key={m.id} className="py-3 first:pt-0 last:pb-0">
                                    <p className="text-xs text-slate-500">{m.senderName} ({m.senderRole === 'Auditor' ? 'Teftiş Kurulu' : 'Birim'}) · {formatDateTime(m.created_at)}</p>
                                    <p className="text-sm text-slate-800 whitespace-pre-line mt-0.5">{m.message}</p>
                                </li>
                            ))}
                        </ul>
                    )}
                    {yetkili('AUDIT:EDIT') && !SONUCLANMIS.includes(bulgu.status) && (
                        <div className="space-y-2">
                            <FormTextarea label="Birime mesaj" rows={3} maxLength={4000} value={metin} onChange={e => setMetin(e.target.value)} helperText="Birim bu mesajı bulguyu açtığında görür." />
                            <div className="flex justify-end"><Button size="sm" disabled={yazin(metin, 'Mesajınızı')} isLoading={bekliyor && !karar} onClick={gonder}>Gönder</Button></div>
                        </div>
                    )}
                </div>
            </SectionCard>

            {itiraz && (
                <ItirazPenceresi itiraz={itiraz} bulgu={[bulgu.code, bulgu.title].filter(Boolean).join(' · ')} onClose={() => setItiraz(null)} onKaydedildi={() => { setItiraz(null); onDegisti(); }} />
            )}
            {karar && (
                <Modal
                    isOpen size="md" isBusy={bekliyor} onClose={() => { setKarar(null); setNot(''); }}
                    title={karar.sonuc === 'Onaylandı' ? 'Süre Uzatmayı Onayla' : 'Süre Uzatmayı Reddet'}
                    footer={
                        <ModalFooter
                            onCancel={() => { setKarar(null); setNot(''); }} loading={bekliyor} onSubmit={kararVer}
                            submitText={karar.sonuc === 'Onaylandı' ? 'Onayla' : 'Reddet'} submitVariant={karar.sonuc === 'Onaylandı' ? 'primary' : 'danger'}
                            disabled={karar.sonuc === 'Reddedildi' && yazin(not, 'Ret gerekçesini')}
                        />
                    }
                >
                    <div className="space-y-4">
                        <p className="text-sm text-slate-600">İstenen yeni termin: <b>{formatDate(karar.talep.requestedDeadline)}</b></p>
                        <FormTextarea label={karar.sonuc === 'Onaylandı' ? 'Karar notu' : 'Ret gerekçesi'} required={karar.sonuc === 'Reddedildi'} rows={3} maxLength={2000} value={not} onChange={e => setNot(e.target.value)} />
                    </div>
                </Modal>
            )}
        </div>
    );
}

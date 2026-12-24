'use client';
import FormTextarea from '@/components/ui/FormTextarea';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import StatCard from '@/components/ui/StatCard';
import PageToolbar from '@/components/ui/PageToolbar';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageTabs from '@/components/shared/PageTabs';
import LoadingState from '@/components/ui/LoadingState';
import { Scale, Clock, CheckCircle2, AlertOctagon, ExternalLink } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { formatDate } from '@/lib/audit-utils';
import { auditApi } from '@/lib/audit-api';

function ConciliationPageContent() {
    const router = useRouter();
    const { showToast } = useToast();
    const [selectedObjection, setSelectedObjection] = useState<any>(null);
    const [auditNote, setAuditNote] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [loading, setLoading] = useState(true);
    const [objections, setObjections] = useState<any[]>([]);

    const fetchObjections = async () => {
        setLoading(true);
        try {
            const data = await auditApi.getConciliationObjections({ page: 1, pageSize: 1000 });
            const items = data?.items || (Array.isArray(data) ? data : []);
            setObjections(items);
        } catch (error) {
            console.error('İtirazlar çekilemedi:', error);
            showToast(getUserErrorMessage(error, 'İtiraz ve uzlaşma verileri yüklenemedi.'), 'error');
            setObjections([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchObjections();
    }, []);

    const handleSaveInspectorOpinion = async () => {
        if (!selectedObjection || !auditNote.trim()) {
            showToast('Değerlendirme notunuzu girin.', 'warning');
            return;
        }
        setSubmitting(true);
        try {
            await auditApi.addConciliationOpinion(selectedObjection.id, auditNote.trim());
            showToast('Müfettiş görüşü başarıyla kaydedildi.', 'success');
            await fetchObjections();
        } catch (error) {
            console.error('Görüş kaydedilemedi:', error);
            showToast(getUserErrorMessage(error, 'Müfettiş görüşü kaydedilirken hata oluştu.'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleConfirmDecision = async (decisionType: 'KABUL_EDILDI' | 'REDDEDILDI') => {
        if (!selectedObjection) return;
        setSubmitting(true);
        try {
            await auditApi.decideConciliationObjection(selectedObjection.id, {
                durum: decisionType,
                kararGerekce: auditNote || 'Gözetim değerlendirmesi tamamlandı.',
            });
            showToast(`İtiraz kararı (${decisionType === 'KABUL_EDILDI' ? 'Kabul Edildi - Risk Kabulü Yapıldı' : 'Reddedildi - Bulgu Korundu'}) başarıyla kaydedildi.`, 'success');
            setSelectedObjection(null);
            setAuditNote('');
            await fetchObjections();
        } catch (error) {
            console.error('Karar kaydedilemedi:', error);
            showToast(getUserErrorMessage(error, 'İtiraz kararı kaydedilirken hata oluştu.'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const liste = useListe(objections, {
        ara: { bulguNo: i => i.finding?.code, bulgu: i => i.finding?.title, birim: i => i.itirazEden?.department || i.finding?.department, gerekce: i => i.itirazGerekce },
        suzgec: { durum: { deger: i => i.durum, secenekler: secenekler({ BEKLEMEDE: 'Beklemede', KABUL_EDILDI: 'Kabul Edildi', REDDEDILDI: 'Reddedildi' }) } },
        yenile: () => fetchObjections(),
    });

    return (
        <div className="space-y-6">
            <PageTabs sekmeler="bulgular" />

            {/* StatCards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam İtiraz"
                    value={objections.length}
                    icon={Scale}
                    tone="warning"
                    {...liste.kart('durum', [])}
                />
                <StatCard
                    title="Bekleyen İtirazlar"
                    value={liste.say('durum', ['BEKLEMEDE'])}
                    icon={Clock}
                    tone="warning"
                    infoTooltip="Gözetim sorumlusunun kararını bekleyen itirazlar"
                    {...liste.kart('durum', ['BEKLEMEDE'])}
                />
                <StatCard
                    title="Kabul Edilen İtirazlar"
                    value={liste.say('durum', ['KABUL_EDILDI'])}
                    icon={CheckCircle2}
                    tone="success"
                    {...liste.kart('durum', ['KABUL_EDILDI'])}
                />
                <StatCard
                    title="Reddedilen İtirazlar"
                    value={liste.say('durum', ['REDDEDILDI'])}
                    icon={AlertOctagon}
                    tone="danger"
                    {...liste.kart('durum', ['REDDEDILDI'])}
                />
            </div>

            <PageToolbar cubuk={liste.cubuk} />

            {loading ? (
                <LoadingState message="Tebliğ ve mutabakat verileri yükleniyor..." />
            ) : (
                <DataTable
                    data={liste.satirlar}
                    columns={[
                        {
                            key: 'id',
                            header: 'Bulgu No',
                            width: '160px',
                            render: (item: any) => <CodeBadge code={item.finding?.code ?? '-'} />
                        },
                        {
                            key: 'konu',
                            header: 'Bulgu ve İtiraz Detayı',
                            sortable: true,
                            render: (item: any) => (
                                <div>
                                    <div className="font-bold text-slate-900 text-sm">{item.finding?.title || 'Bulgu Başlığı'}</div>
                                    <div className="text-xs text-slate-500 mt-1">
                                        İtiraz Eden: {item.itirazEden?.displayName || 'Belirtilmemiş'} • İtiraz Tarihi: {formatDate(item.itirazTarihi)}
                                    </div>
                                </div>
                            )
                        },
                        {
                            key: 'durum',
                            header: 'Durum',
                            width: '180px',
                            render: (item: any) => <StatusBadge value={item.durum} type="status" />
                        },
                        {
                            key: 'actions',
                            header: 'İşlemler',
                            width: '150px',
                            align: 'center',
                            render: (item: any) => (
                                <TableActions items={[
                                    { islem: 'degerlendir', onClick: () => { setSelectedObjection(item); setAuditNote(item.mufettisGorusu || item.kararGerekce || ''); } },
                                ]} />
                            )
                        }
                    ]}
                    rowKey="id"
                    paginated={true}
                    itemsPerPage={20}
                    {...liste.tablo}
                />
            )}

            {selectedObjection && (
                <Modal
                    isOpen={!!selectedObjection}
                    onClose={() => setSelectedObjection(null)}
                    title="İtiraz Değerlendirmesi"
                altBaslik={selectedObjection.finding?.title}
                    size="lg"
                    footer={
                        ['BEKLEMEDE', 'INCELEMEDE'].includes(selectedObjection.durum) ? (
                            <ModalFooter
                                onCancel={() => setSelectedObjection(null)}
                                extraLeft={<Button yetki="AUDIT:EDIT" variant="secondary" onClick={handleSaveInspectorOpinion} isLoading={submitting}>Görüşü Kaydet</Button>}
                                submitYetki="AUDIT:FINDING_APPROVE" submitText="İtirazı Kabul Et" onSubmit={() => handleConfirmDecision('KABUL_EDILDI')} loading={submitting}
                            >
                                <Button yetki="AUDIT:FINDING_APPROVE" variant="danger" onClick={() => handleConfirmDecision('REDDEDILDI')} disabled={submitting}>İtirazı Reddet</Button>
                            </ModalFooter>
                        ) : <ModalFooter onCancel={() => setSelectedObjection(null)} />
                    }
                >
                    <div className="space-y-4 text-xs text-slate-700">
                        <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-start justify-between gap-3">
                            <div className="space-y-1">
                                <div className="font-bold text-slate-900 text-sm">{selectedObjection.finding?.title}</div>
                                <div><strong>İtiraz Eden:</strong> {selectedObjection.itirazEden?.displayName || 'Belirtilmemiş'} ({selectedObjection.itirazEden?.department || 'Birim'})</div>
                                <div><strong>İtiraz Tarihi:</strong> {formatDate(selectedObjection.itirazTarihi)}</div>
                            </div>
                            {selectedObjection.findingId && (
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    leftIcon={<ExternalLink size={13} />}
                                    onClick={() => router.push(`/audit/findings/${selectedObjection.findingId}`)}
                                >
                                    Bulguya Git
                                </Button>
                            )}
                        </div>

                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                            <div className="font-bold text-slate-900">Birim İtiraz Gerekçesi:</div>
                            <p className="text-slate-700 leading-relaxed">{selectedObjection.itirazGerekce}</p>
                        </div>

                        {selectedObjection.kararGerekce && (
                            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
                                <div className="font-bold text-emerald-900">Mevcut Karar Gerekçesi ({selectedObjection.durum}):</div>
                                <p className="text-emerald-800 leading-relaxed">{selectedObjection.kararGerekce}</p>
                            </div>
                        )}

                        <div className="space-y-1">
                            <FormTextarea label="Müfettiş ve Gözetim Değerlendirme Notu:"
                                rows={3}
                                placeholder="İtiraza ilişkin müfettiş görüşü veya gözetim karar gerekçesini girin..."
                                value={auditNote}
                                onChange={(e) => setAuditNote(e.target.value)}
                            />
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}

import { getUserErrorMessage } from '@/lib/error-utils';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { secenekler } from '@/lib/alanlar';

export default function ConciliationPage() {
    return (
        <Suspense fallback={<LoadingState message="Uzlaşma & Tebliğ Yükleniyor..." />}>
            <ConciliationPageContent />
        </Suspense>
    );
}

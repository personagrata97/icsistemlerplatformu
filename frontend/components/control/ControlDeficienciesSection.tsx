'use client';
import FormTextarea from '@/components/ui/FormTextarea';

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import Button from '@/components/ui/Button';
import DateDisplay from '@/components/ui/DateDisplay';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StructuredText from '@/components/ui/StructuredText';
import { AlertOctagon, CheckCircle2, Clock, Sliders, RefreshCw } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { controlApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { gunu, RISK_DUZEYLERI, secenekler } from '@/lib/alanlar';

const BITEN = ['Kapalı', 'Kapatıldı', 'İptal'];
const SUREN = ['Taslak', 'Açık', 'Mutabakata Gönderildi', 'Uzlaşıldı', 'Uyuşmazlık', 'Üst Yönetim Değerlendirmesinde', 'Tebliğ Edildi', 'Aksiyonda', 'Gecikmiş'];
const YAKLASAN_GUN = 15;
const terminDurumu = (e: any) => {
    if (!e.dueDate || BITEN.includes(e.status)) return null;
    const bugun = gunu(new Date()), termin = gunu(e.dueDate);
    return termin < bugun ? 'Geciken' : termin <= gunu(Date.now() + YAKLASAN_GUN * 86_400_000) ? 'Yaklaşan' : null;
};

export default function ControlDeficienciesSection() {
    const { showToast } = useToast();
    const adres = useSearchParams();
    const adresten = (ad: string) => adres.get(ad)?.split(',').filter(Boolean) ?? [];
    const istenen = adres.get('id');
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [deficienciesList, setDeficienciesList] = useState<any[]>([]);
    const [selectedDeficiency, setSelectedDeficiency] = useState<any>(null);
    const [actionPlanInput, setActionPlanInput] = useState('');

    const loadDeficiencies = async () => {
        setLoading(true);
        try {
            const data = await controlApi.getDeficiencies({ page: 1, pageSize: 1000 });
            setDeficienciesList(data.items || (Array.isArray(data) ? data : []));
        } catch (error) {
            console.error('Kontrol eksiklikleri yükleme hatası:', error);
            showToast(getUserErrorMessage(error, 'Kontrol eksiklikleri yüklenirken hata oluştu'), 'error');
            setDeficienciesList([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadDeficiencies();
    }, []);

    const handleUpdateStatus = async (status: string) => {
        if (!selectedDeficiency) return;
        setSubmitting(true);
        try {
            await controlApi.updateDeficiencyStatus(selectedDeficiency.id, status, actionPlanInput);
            showToast(`Kontrol eksikliği durumu (${status}) güncellendi`, 'success');
            setSelectedDeficiency(null);
            setActionPlanInput('');
            await loadDeficiencies();
        } catch (error) {
            console.error('Güncelleme hatası:', error);
            showToast(getUserErrorMessage(error, 'İşlem başarısız'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    // Bildirimden gelinen eksiklik bir kez açılır
    useEffect(() => {
        const kayit = istenen && deficienciesList.find(e => e.id === istenen);
        if (kayit) { setSelectedDeficiency(kayit); setActionPlanInput(kayit.actionPlan || ''); }
    }, [istenen, deficienciesList]);

    const liste = useListe(deficienciesList, {
        ara: { eksiklikNo: e => e.code, eksiklik: e => e.title || e.description, birim: e => e.responsibleUnit || e.control?.department },
        suzgec: { durum: { deger: e => e.status, secenekler: secenekler([...SUREN, ...BITEN]), acilis: adresten('durum') }, riskSeviyesi: { deger: e => e.severity, secenekler: secenekler(RISK_DUZEYLERI), acilis: adresten('risk') }, termin: { deger: terminDurumu, secenekler: secenekler(['Geciken', 'Yaklaşan']), acilis: adresten('termin') }, kanit: { deger: e => (e.evidences?.some((k: any) => k.approvalStatus === 'BEKLEMEDE') ? 'İnceleme Bekleyen' : null), secenekler: secenekler(['İnceleme Bekleyen']), acilis: adresten('kanit') } },
        yenile: () => loadDeficiencies(),
    });

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Kontrol Eksikliği"
                    value={deficienciesList.length}
                    icon={AlertOctagon}
                    {...liste.kart('durum', [])}
                />
                <StatCard
                    title="Süren Eksiklikler"
                    value={liste.say('durum', SUREN)}
                    icon={Clock}
                    {...liste.kart('durum', SUREN)}
                />
                <StatCard
                    title="Kapatılan Eksiklikler"
                    value={liste.say('durum', BITEN)}
                    icon={CheckCircle2}
                    tone="success"
                    {...liste.kart('durum', BITEN)}
                />
                <StatCard
                    title="Kritik ve Yüksek"
                    value={liste.say('riskSeviyesi', ['Kritik', 'Yüksek'])}
                    icon={Sliders}
                    tone="danger"
                    {...liste.kart('riskSeviyesi', ['Kritik', 'Yüksek'])}
                />
            </div>

            <PageToolbar cubuk={liste.cubuk} />

            <DataTable
                loading={loading}
                data={liste.satirlar}
                columns={[
                    { key: 'code', header: 'Eksiklik No', width: '150px', render: (item: any) => <CodeBadge code={item.code || item.id} /> },
                    {
                        key: 'title', header: 'Eksiklik', sortable: true, render: (item: any) => (
                            <div>
                                <div className="font-bold text-slate-900">{item.title}</div>
                                <div className="text-xs text-slate-500 font-medium">Birim: {item.responsibleUnit || item.control?.department} • Kontrol: {item.control?.code || 'N/A'}</div>
                            </div>
                        )
                    },
                    {
                        key: 'severity', header: 'Risk Seviyesi', width: '130px', render: (item: any) => (
                            <StatusBadge value={item.severity || 'Orta'} type="risk" size="sm" />
                        )
                    },
                    { key: 'status', header: 'Durum', width: '140px', render: (item: any) => <StatusBadge value={item.status} type="status" /> },
                    { key: 'dueDate', header: 'Hedef Termin', width: '150px', render: (item: any) => <DateDisplay date={item.dueDate} className="text-xs text-slate-700" /> },
                    {
                        key: 'actions', header: 'İşlemler', width: '100px', render: (item: any) => (
                            <TableActions items={[
                                { islem: 'incele', onClick: () => { setSelectedDeficiency(item); setActionPlanInput(item.actionPlan || ''); } },
                            ]} />
                        )
                    }
                ]}
                rowKey="id"
                paginated={true}
                itemsPerPage={10}
                {...liste.tablo}
            />

            {selectedDeficiency && (
                <Modal
                    isOpen={!!selectedDeficiency}
                    onClose={() => setSelectedDeficiency(null)}
                    title="Kontrol Eksikliği Detayı"
                altBaslik={selectedDeficiency.code || selectedDeficiency.id}
                    size="lg"
                    footer={
                        <ModalFooter onCancel={() => setSelectedDeficiency(null)} submitYetki="CONTROL:DEFICIENCY_DECIDE" submitText="Eksikliği Kapat" onSubmit={() => handleUpdateStatus('Kapalı')} loading={submitting}>
                            <Button yetki="CONTROL:EDIT" variant="secondary" onClick={() => handleUpdateStatus('Aksiyonda')} disabled={submitting}>Aksiyona Al</Button>
                        </ModalFooter>
                    }
                >
                    <div className="space-y-4 text-xs text-slate-700">
                        <div className="p-3 bg-red-50 border border-red-200 rounded-xl space-y-1">
                            <div className="font-bold text-slate-900 text-sm">{selectedDeficiency.title}</div>
                            <div><strong>Sorumlu Birim:</strong> {selectedDeficiency.responsibleUnit || selectedDeficiency.control?.department}</div>
                            <div><strong>Risk Seviyesi:</strong> {selectedDeficiency.severity}</div>
                        </div>

                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                            <div className="font-bold text-slate-900">Eksiklik Açıklaması:</div>
                            <StructuredText text={selectedDeficiency.description} />
                        </div>

                        {selectedDeficiency.rootCause && (
                            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5">
                                <div className="font-bold text-amber-900">Kök Neden Analizi:</div>
                                <StructuredText text={selectedDeficiency.rootCause} />
                            </div>
                        )}

                        <div className="space-y-1">
                            <FormTextarea label="Düzeltici Aksiyon Planı:"
                                className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                rows={3}
                                placeholder="Düzeltici aksiyon planı ve çözüm adımlarını girin..."
                                value={actionPlanInput}
                                onChange={(e) => setActionPlanInput(e.target.value)}
                            />
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}

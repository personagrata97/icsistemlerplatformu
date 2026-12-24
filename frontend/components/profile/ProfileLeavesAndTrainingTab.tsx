'use client';

import React, { useState } from 'react';
import {
    Calendar,
    Plus,
    Trash2,
    UserCheck,
    GraduationCap,
    Award,
    Clock,
    CheckCircle2,
} from 'lucide-react';
import StatCard from '@/components/ui/StatCard';
import SectionHeader from '@/components/ui/SectionHeader';
import DataTable from '@/components/ui/DataTable';
import TableActions from '@/components/ui/TableActions';
import StatusBadge from '@/components/ui/StatusBadge';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import ConfirmModal from '@/components/ConfirmModal';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import CustomSelect from '@/components/ui/CustomSelect';
import { DateDisplay } from '@/components/ui/DateDisplay';
import { useToast } from '@/components/Toast';
import { profileApi, type ProfileModuleKey, type ProfileWorkspaceData } from '@/lib/profile-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { useAuth } from '@/context/AuthContext';
import EkipIzinleri from '@/components/shared/EkipIzinleri';
import IzinPenceresi from '@/components/shared/IzinPenceresi';
import PersonCell from '@/components/ui/PersonCell';
import TruncatedText from '@/components/ui/TruncatedText';
import { IZIN_YONETICISI, izinApi, izinBekliyor, type Izin, type IzinModulu } from '@/lib/izin-api';

export function ProfileLeavesTab({ workspace, module, onRefresh }: { workspace: ProfileWorkspaceData; module: IzinModulu; onRefresh: () => Promise<void> }) {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const [yeni, setYeni] = useState(false);
    const [cekilen, setCekilen] = useState<string | null>(null);
    const ls = workspace.leaveSummary;

    const geriCek = async () => {
        if (!cekilen) return;
        try {
            await izinApi.geriCek(cekilen);
            showToast('İzin talebi geri çekildi.', 'success');
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'İzin talebi geri çekilemedi.'), 'error');
        } finally {
            setCekilen(null);
        }
    };

    return (
        <div className="space-y-5">
            {yetkili(IZIN_YONETICISI[module]) && <EkipIzinleri modul={module} />}

            <div className="grid grid-cols-2 gap-4">
                <StatCard title={`${ls.year} Onaylı Yıllık İzin`} value={`${ls.approvedDays} iş günü`} icon={CheckCircle2} tone="success" />
                <StatCard title="Onay Bekleyen" value={`${ls.pendingDays} iş günü`} icon={Clock} tone="warning" />
            </div>

            <DataTable
                title="İzinlerim" icon={Calendar} data={ls.leaves as Izin[]} rowKey="id" paginated itemsPerPage={10} emptyTitle="İzin kaydınız yok" emptyDescription=""
                rightElement={<Button size="sm" leftIcon={<Plus size={14} />} onClick={() => setYeni(true)}>İzin Talebi</Button>}
                columns={[
                    { key: 'type', header: 'İzin Türü', sortable: true, align: 'left', render: i => i.type },
                    { key: 'startDate', header: 'Tarih', sortable: true, render: i => <DateDisplay value={i.startDate} endDate={i.endDate} /> },
                    { key: 'workdays', header: 'İş Günü', sortable: true, render: i => i.workdays },
                    { key: 'proxyUser', header: 'Vekil', render: i => i.proxyUser?.displayName ?? '-' },
                    { key: 'status', header: 'Durum', sortable: true, render: i => <StatusBadge value={i.status} size="sm" /> },
                    { key: 'managerNote', header: 'Yönetici Notu', render: i => <TruncatedText text={i.managerNote ?? '-'} /> },
                    { key: 'actions', render: i => <TableActions items={[{ islem: 'geriCek', hidden: !izinBekliyor(i.status), onClick: () => setCekilen(i.id) }]} /> },
                ]}
            />

            {ls.proxyAssignments.length > 0 && (
                <DataTable
                    title="Vekâletlerim" icon={UserCheck} data={ls.proxyAssignments} rowKey="id"
                    columns={[
                        { key: 'user', header: 'Vekâlet Edilen', align: 'left', render: (i: any) => <PersonCell name={i.user?.displayName} title={i.user?.title} size="sm" /> },
                        { key: 'startDate', header: 'Tarih', sortable: true, render: (i: any) => <DateDisplay value={i.startDate} endDate={i.endDate} /> },
                        { key: 'workdays', header: 'İş Günü', sortable: true, render: (i: any) => i.workdays },
                    ]}
                />
            )}

            {yeni && (
                <IzinPenceresi
                    talep vekiller={workspace.colleagues} onKapat={() => setYeni(false)}
                    kaydet={async izin => { await izinApi.talepEt(module, izin); showToast('İzin talebiniz gönderildi.', 'success'); await onRefresh(); }}
                />
            )}
            <ConfirmModal isOpen={!!cekilen} onClose={() => setCekilen(null)} onConfirm={geriCek} title="İzin Talebini Geri Çek" message="İzin talebiniz geri çekilecek." confirmText="Geri Çek" type="danger" />
        </div>
    );
}

export function ProfileTrainingTab({
    workspace,
    module = 'audit',
    onRefresh,
}: {
    workspace: ProfileWorkspaceData;
    module?: ProfileModuleKey;
    onRefresh: () => Promise<void>;
}) {
    const isAudit = module === 'audit';
    const isSanction = module === 'sanction';
    const isRisk = module === 'risk';
    const { showToast } = useToast();
    const [showTrainingModal, setShowTrainingModal] = useState(false);
    const [showCertModal, setShowCertModal] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [tForm, setTForm] = useState({
        name: '',
        provider: '',
        startDate: new Date().toISOString().split('T')[0],
        endDate: new Date().toISOString().split('T')[0],
        hours: '8',
        status: 'Tamamlandı',
        description: '',
    });
    const [cForm, setCForm] = useState({ name: '', provider: '', date: '' });

    const ts = workspace.trainingSummary;

    const handleAddTraining = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        try {
            await profileApi.createTraining({
                name: tForm.name,
                provider: tForm.provider || undefined,
                startDate: tForm.startDate,
                endDate: tForm.endDate || tForm.startDate,
                hours: Number(tForm.hours) || 0,
                status: tForm.status,
                description: tForm.description || undefined,
            });
            showToast(isAudit ? 'Eğitim / CPE kaydınız başarıyla eklendi.' : 'Eğitim kaydınız başarıyla eklendi.', 'success');
            setShowTrainingModal(false);
            setTForm({ name: '', provider: '', startDate: new Date().toISOString().split('T')[0], endDate: new Date().toISOString().split('T')[0], hours: '8', status: 'Tamamlandı', description: '' });
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Eğitim kaydı eklenemedi.'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleAddCert = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        try {
            await profileApi.createCertificate(cForm);
            showToast('Mesleki sertifikanız profile eklendi.', 'success');
            setShowCertModal(false);
            setCForm({ name: '', provider: '', date: '' });
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Sertifika eklenemedi.'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDeleteTraining = async (id: string) => {
        try {
            await profileApi.deleteTraining(id);
            showToast('Eğitim kaydı silindi.', 'success');
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Eğitim kaydı silinemedi.'), 'error');
        }
    };

    const handleDeleteCert = async (id: string) => {
        try {
            await profileApi.deleteCertificate(id);
            showToast('Sertifika silindi.', 'success');
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Sertifika silinemedi.'), 'error');
        }
    };

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard
                    title={
                        isAudit
                            ? `${ts.year} Tamamlanan CPE`
                            : isSanction
                              ? `${ts.year} Uyum & MASAK Eğitimi`
                              : `${ts.year} Tamamlanan Eğitim`
                    }
                    value={isAudit ? `${ts.cpeCompletedHours} / ${ts.cpeTargetHours} saat` : `${ts.cpeCompletedHours} saat`}
                    subtext={isAudit ? `Hedefin %${ts.cpeProgressPercent}'i` : 'Yıl içi tamamlanan eğitim toplamı'}
                    icon={GraduationCap}
                />
                <StatCard title="Planlanan Eğitim" value={`${ts.cpePlannedHours} saat`} subtext="Takvimdeki eğitimler" icon={Clock} />
                <StatCard
                    title="Mesleki Sertifikalarım"
                    value={ts.certificates.length}
                    subtext={
                        isAudit
                            ? 'CIA, CISA, CFE, CRMA vb.'
                            : isRisk
                              ? 'FRM, SPL, CFA vb.'
                              : isSanction
                                ? 'CAMS, SPL, MASAK vb.'
                                : 'CICA, CRMA, SPL vb.'
                    }
                    icon={Award}
                />
            </div>

            <DataTable
                title={isAudit ? 'Eğitimler ve CPE' : isSanction ? 'Uyum & MASAK Eğitimleri' : 'Mesleki Eğitimler'}
                description={isAudit ? 'Katılınan eğitimler ve yıllık CPE saatleri' : 'Katılınan eğitim kayıtları ve toplam eğitim saatleri'}
                icon={GraduationCap}
                rightElement={
                    <Button type="button" variant="primary" size="sm" leftIcon={<Plus size={14} />} onClick={() => setShowTrainingModal(true)}>
                        {'Yeni Eğitim'}
                    </Button>
                }
                data={ts.trainings}
                rowKey={(r: any) => r.id}
                emptyTitle="Henüz kayıtlı eğitim bulunmuyor."
                emptyDescription={isAudit ? 'Katıldığınız eğitimleri eklediğinizde yıllık CPE saatiniz otomatik hesaplanır.' : 'Katıldığınız eğitimleri eklediğinizde yıllık toplam eğitim saatiniz otomatik hesaplanır.'}
                paginated
                itemsPerPage={10}
                columns={[
                    { key: 'name', header: 'Eğitim Adı', sortable: true, align: 'left', render: (r: any) => <span className="text-xs font-semibold text-slate-800">{r.name}</span> },
                    { key: 'provider', header: 'Kurum / Sağlayıcı', sortable: true, render: (r: any) => <span className="text-xs text-slate-600">{r.provider || '-'}</span> },
                    { key: 'startDate', header: 'Tarih', sortable: true, render: (r: any) => <DateDisplay date={r.startDate} /> },
                    { key: 'hours', header: isAudit ? 'CPE Saati' : 'Süre (Saat)', width: '105px', sortable: true, render: (r: any) => <span className="text-xs font-bold text-primary tabular-nums">{r.hours || 0} saat</span> },
                    { key: 'status', header: 'Durum', sortable: true, render: (r: any) => <StatusBadge value={r.status} size="sm" /> },
                    {
                        key: 'actions',
                        render: (r: any) =>
                            !r.batchId ? (
                                <div className="flex justify-end">
                                    <TableActions
                                        items={[
                                            {
                                                islem: 'sil',
                                                onClick: () => handleDeleteTraining(r.id),
                                            },
                                        ]}
                                    />
                                </div>
                            ) : (
                                <span className="text-2xs text-slate-400">Kurum ataması</span>
                            ),
                    },
                ]}
            />

            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <SectionHeader
                    title="Mesleki Sertifikalar"
                    icon={Award}
                    rightContent={
                        <Button type="button" variant="secondary" size="sm" leftIcon={<Plus size={14} />} onClick={() => setShowCertModal(true)}>
                            Yeni Sertifika
                        </Button>
                    }
                />
                <div className="p-4">
                    {ts.certificates.length === 0 ? (
                        <p className="text-xs text-slate-400 text-center py-6">Henüz sertifika kaydı eklenmemiş.</p>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                            {ts.certificates.map((c: any) => (
                                <div key={c.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-start justify-between gap-2">
                                    <div>
                                        <div className="text-xs font-bold text-slate-800">{c.name}</div>
                                        <div className="text-2xs text-slate-500 mt-0.5">{c.provider || 'Kurum belirtilmedi'}</div>
                                        {c.date && <div className="text-2xs text-primary font-semibold mt-1">{c.date}</div>}
                                    </div>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleDeleteCert(c.id)}
                                        aria-label="Sertifika Sil"
                                        className="!px-2 text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                                    >
                                        <Trash2 size={14} />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Eğitim Ekle Modalı */}
            <Modal
                isOpen={showTrainingModal}
                onClose={() => setShowTrainingModal(false)}
                title="Yeni Eğitim"
                size="md"
                footer={<ModalFooter onCancel={() => setShowTrainingModal(false)} submitType="submit" submitForm="profile-training-form" submitText="Kaydet" loading={submitting} />}
            >
                <form id="profile-training-form" onSubmit={handleAddTraining} className="space-y-4">
                    <FormInput
                        label="Eğitim Adı"
                        value={tForm.name}
                        onChange={(e) => setTForm({ ...tForm, name: e.target.value })}
                        placeholder={
                            isAudit
                                ? 'Örn: IIA 2024 Küresel İç Denetim Standartları'
                                : isRisk
                                  ? 'Örn: Tasarruf Finansman Likidite ve Stres Testi Eğitimi'
                                  : 'Örn: MASAK Uyum ve İç Kontrol Eğitimi'
                        }
                        required
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormInput
                            label="Eğitim Kurumu"
                            value={tForm.provider}
                            onChange={(e) => setTForm({ ...tForm, provider: e.target.value })}
                            placeholder="Örn: TİDE, BDDK, MASAK"
                        />
                        <FormInput
                            label={isAudit ? 'CPE / Eğitim Saati' : 'Eğitim Saati'}
                            type="number"
                            min="1"
                            max="200"
                            value={tForm.hours}
                            onChange={(e) => setTForm({ ...tForm, hours: e.target.value })}
                            required
                        />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormInput
                            label="Başlangıç Tarihi"
                            type="date"
                            value={tForm.startDate}
                            onChange={(e) => setTForm({ ...tForm, startDate: e.target.value })}
                            required
                        />
                        <FormInput
                            label="Bitiş Tarihi"
                            type="date"
                            value={tForm.endDate}
                            onChange={(e) => setTForm({ ...tForm, endDate: e.target.value })}
                        />
                    </div>
                    <CustomSelect
                        label="Durum"
                        value={tForm.status}
                        onChange={(v) => setTForm({ ...tForm, status: String(v) })}
                        options={[
                            { value: 'Tamamlandı', label: 'Tamamlandı' },
                            { value: 'Planlandı', label: 'Planlandı' },
                        ]}
                    />
                </form>
            </Modal>

            {/* Sertifika Ekle Modalı */}
            <Modal
                isOpen={showCertModal}
                onClose={() => setShowCertModal(false)}
                title="Yeni Sertifika"
                size="sm"
                footer={<ModalFooter onCancel={() => setShowCertModal(false)} submitType="submit" submitForm="profile-cert-form" submitText="Ekle" loading={submitting} />}
            >
                <form id="profile-cert-form" onSubmit={handleAddCert} className="space-y-4">
                    <FormInput
                        label="Sertifika Adı"
                        value={cForm.name}
                        onChange={(e) => setCForm({ ...cForm, name: e.target.value })}
                        placeholder="Örn: CIA, CISA, CRMA, SPL Düzey 3"
                        required
                    />
                    <FormInput
                        label="Veren Kurum"
                        value={cForm.provider}
                        onChange={(e) => setCForm({ ...cForm, provider: e.target.value })}
                        placeholder="Örn: IIA, ISACA, SPL"
                    />
                    <FormInput
                        label="Alınma / Geçerlilik Tarihi"
                        value={cForm.date}
                        onChange={(e) => setCForm({ ...cForm, date: e.target.value })}
                        placeholder="Örn: 2025 veya 15.05.2025"
                    />
                </form>
            </Modal>
        </div>
    );
}

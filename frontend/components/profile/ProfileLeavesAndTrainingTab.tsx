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
import ConfirmModal from '@/components/ConfirmModal';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import CustomSelect from '@/components/ui/CustomSelect';
import { DateDisplay } from '@/components/ui/DateDisplay';
import { useToast } from '@/components/Toast';
import { profileApi, type ProfileModuleKey, type ProfileWorkspaceData } from '@/lib/profile-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { STAFF_LEAVE_TYPE_OPTIONS } from '@/lib/leave-types';

export function ProfileLeavesTab({
    workspace,
    module = 'audit',
    onRefresh,
    externalOpenCreate,
    onCloseExternalCreate,
}: {
    workspace: ProfileWorkspaceData;
    module?: ProfileModuleKey;
    onRefresh: () => Promise<void>;
    externalOpenCreate?: boolean;
    onCloseExternalCreate?: () => void;
}) {
    const { showToast } = useToast();
    const [showCreate, setShowCreate] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [cancelId, setCancelId] = useState<string | null>(null);
    const [form, setForm] = useState({
        type: 'Yıllık İzin',
        startDate: new Date().toISOString().split('T')[0],
        endDate: new Date().toISOString().split('T')[0],
        proxyUserId: '',
        description: '',
    });

    const isModalOpen = showCreate || Boolean(externalOpenCreate);
    const closeModal = () => {
        setShowCreate(false);
        onCloseExternalCreate?.();
    };

    const handleCreateLeave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        try {
            await profileApi.createLeave({
                type: form.type,
                startDate: form.startDate,
                endDate: form.endDate,
                proxyUserId: form.proxyUserId || undefined,
                description: form.description || undefined,
                module,
            });
            showToast('İzin talebiniz başarıyla oluşturuldu ve onay kuyruğuna iletildi.', 'success');
            closeModal();
            setForm((prev) => ({ ...prev, description: '', proxyUserId: '' }));
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'İzin talebi oluşturulamadı.'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleCancelLeave = async () => {
        if (!cancelId) return;
        try {
            await profileApi.cancelLeave(cancelId);
            showToast('İzin talebiniz iptal edildi.', 'success');
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'İzin talebi iptal edilemedi.'), 'error');
        } finally {
            setCancelId(null);
        }
    };

    const ls = workspace.leaveSummary;

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard title={`${ls.year} Yıllık İzin Hakkım`} value={`${ls.entitledDays} gün`} subtext={`Kıdem: ${workspace.profile.seniorityLabel}`} icon={Calendar} tone="info" />
                <StatCard title="Kullanılan İzin" value={`${ls.usedDays} gün`} subtext="Onaylanan yıllık izin" icon={CheckCircle2} tone="warning" />
                <StatCard title="Onay Bekleyen" value={`${ls.pendingDays} gün`} subtext="Değerlendirmede" icon={Clock} tone="planned" />
                <StatCard title="Kalan Yıllık İzin" value={`${ls.remainingDays} gün`} subtext="Kullanılabilir bakiye" icon={Calendar} tone="success" />
            </div>

            <DataTable
                title="İzin Talepleri"
                description="Kişisel yıllık izin ve görevlendirme talepleriniz (kurum geneli özlük bakiyeniz)"
                icon={Calendar}
                rightElement={
                    <Button type="button" variant="primary" size="sm" leftIcon={<Plus size={14} />} onClick={() => setShowCreate(true)}>
                        Yeni İzin Talebi
                    </Button>
                }
                data={ls.leaves}
                rowKey={(r: any) => r.id}
                emptyTitle="Henüz izin kaydınız bulunmuyor."
                emptyDescription="Yeni izin veya geçici görevlendirme talebi oluşturduğunuzda burada listelenecektir."
                paginated
                itemsPerPage={10}
                columns={[
                    { key: 'type', header: 'Kayıt Türü', sortable: true, align: 'left', render: (r: any) => <span className="text-xs font-semibold text-slate-800">{r.type}</span> },
                    {
                        key: 'startDate',
                        header: 'Tarih Aralığı',
                        sortable: true,
                        render: (r: any) => (
                            <span className="text-xs text-slate-700 inline-flex items-center gap-1.5 tabular-nums">
                                <DateDisplay date={r.startDate} /> - <DateDisplay date={r.endDate} />
                            </span>
                        ),
                    },
                    { key: 'workdays', header: 'İş Günü', width: '100px', sortable: true, render: (r: any) => <span className="text-xs font-bold text-slate-800 tabular-nums">{r.workdays} gün</span> },
                    { key: 'proxy', header: 'Vekil', render: (r: any) => <span className="text-xs text-slate-600">{r.proxyUser?.displayName || '-'}</span> },
                    { key: 'status', header: 'Durum', sortable: true, render: (r: any) => <StatusBadge value={r.status} size="sm" /> },
                    {
                        key: 'actions',
                        header: 'İşlemler',
                        align: 'right',
                        width: '100px',
                        render: (r: any) =>
                            r.status === 'Beklemede' || r.status === 'Planlandı' ? (
                                <div className="flex justify-end">
                                    <TableActions
                                        items={[
                                            {
                                                label: 'İptal Et',
                                                icon: Trash2,
                                                variant: 'danger',
                                                onClick: () => setCancelId(r.id),
                                            },
                                        ]}
                                    />
                                </div>
                            ) : (
                                <span className="text-[11px] text-slate-400">Salt okunur</span>
                            ),
                    },
                ]}
            />

            {ls.proxyAssignments.length > 0 && (
                <DataTable
                    title="Üzerimdeki Vekaletler"
                    description="İzinde olan çalışma arkadaşlarınız adına vekaleten görevlendirildiğiniz dönemler"
                    icon={UserCheck}
                    data={ls.proxyAssignments}
                    rowKey={(r: any) => r.id}
                    columns={[
                        { key: 'user', header: 'İzinli Çalışan', align: 'left', render: (r: any) => <span className="text-xs font-semibold text-slate-800">{r.user?.displayName || '-'} ({r.user?.title || '-'})</span> },
                        { key: 'startDate', header: 'Vekalet Dönemi', sortable: true, render: (r: any) => <span className="text-xs text-slate-700 tabular-nums"><DateDisplay date={r.startDate} /> - <DateDisplay date={r.endDate} /></span> },
                        { key: 'workdays', header: 'Süre', sortable: true, render: (r: any) => <span className="text-xs font-semibold tabular-nums">{r.workdays} iş günü</span> },
                        { key: 'status', header: 'Durum', sortable: true, render: (r: any) => <StatusBadge value={r.status} size="sm" /> },
                    ]}
                />
            )}

            <Modal
                isOpen={isModalOpen}
                onClose={closeModal}
                title="Yeni İzin veya Geçici Görevlendirme Talebi"
                size="md"
                footer={
                    <div className="flex justify-end gap-2 w-full">
                        <Button type="button" variant="secondary" onClick={closeModal}>Vazgeç</Button>
                        <Button type="submit" form="profile-leave-form" variant="primary" isLoading={submitting}>Talebi Gönder</Button>
                    </div>
                }
            >
                <form id="profile-leave-form" onSubmit={handleCreateLeave} className="space-y-4">
                    <CustomSelect
                        label="Kayıt Türü (İzin / Geçici Görevlendirme)"
                        required
                        value={form.type}
                        onChange={(v) => setForm({ ...form, type: String(v) })}
                        options={STAFF_LEAVE_TYPE_OPTIONS}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormInput
                            label="Başlangıç Tarihi"
                            type="date"
                            value={form.startDate}
                            onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                            required
                        />
                        <FormInput
                            label="Bitiş Tarihi"
                            type="date"
                            value={form.endDate}
                            onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                            required
                        />
                    </div>
                    <CustomSelect
                        label="Vekil Kişi (Opsiyonel)"
                        value={form.proxyUserId}
                        onChange={(v) => setForm({ ...form, proxyUserId: String(v) })}
                        placeholder="Vekil seçiniz..."
                        options={[
                            { value: '', label: 'Vekil atanmayacak' },
                            ...workspace.colleagues.map((c) => ({
                                value: c.id,
                                label: `${c.displayName}${c.title ? ` (${c.title})` : ''}`,
                            })),
                        ]}
                    />
                    <FormTextarea
                        label="Açıklama"
                        rows={3}
                        placeholder="İzin gerekçesi veya devir notu..."
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                    />
                </form>
            </Modal>

            <ConfirmModal
                isOpen={Boolean(cancelId)}
                onClose={() => setCancelId(null)}
                onConfirm={handleCancelLeave}
                title="İzin Talebini İptal Et"
                message="Bu izin talebini geri çekmek istediğinizden emin misiniz?"
                confirmText="Talebi İptal Et"
                type="danger"
            />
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
                    color="emerald"
                />
                <StatCard title="Planlanan Eğitim" value={`${ts.cpePlannedHours} saat`} subtext="Takvimdeki eğitimler" icon={Clock} tone="warning" />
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
                    tone="planned"
                />
            </div>

            <DataTable
                title={isAudit ? 'Eğitimler ve CPE' : isSanction ? 'Uyum & MASAK Eğitimleri' : 'Mesleki Eğitimler'}
                description={isAudit ? 'Katılınan eğitimler ve yıllık CPE saatleri' : 'Katılınan eğitim kayıtları ve toplam eğitim saatleri'}
                icon={GraduationCap}
                rightElement={
                    <Button type="button" variant="primary" size="sm" leftIcon={<Plus size={14} />} onClick={() => setShowTrainingModal(true)}>
                        {isAudit ? 'Eğitim / CPE Ekle' : 'Eğitim Ekle'}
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
                        key: 'del',
                        header: 'İşlemler',
                        align: 'right',
                        width: '100px',
                        render: (r: any) =>
                            !r.batchId ? (
                                <div className="flex justify-end">
                                    <TableActions
                                        items={[
                                            {
                                                label: 'Sil',
                                                icon: Trash2,
                                                variant: 'danger',
                                                onClick: () => handleDeleteTraining(r.id),
                                            },
                                        ]}
                                    />
                                </div>
                            ) : (
                                <span className="text-[11px] text-slate-400">Kurum ataması</span>
                            ),
                    },
                ]}
            />

            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <SectionHeader
                    title="Mesleki Sertifikalar"
                    subtitle="Kayıtlı sertifikalar ve mesleki yeterlilikler"
                    icon={Award}
                    rightContent={
                        <Button type="button" variant="secondary" size="sm" leftIcon={<Plus size={14} />} onClick={() => setShowCertModal(true)}>
                            Sertifika Ekle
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
                                        <div className="text-[11px] text-slate-500 mt-0.5">{c.provider || 'Kurum belirtilmedi'}</div>
                                        {c.date && <div className="text-[11px] text-primary font-semibold mt-1">{c.date}</div>}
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
                title={isAudit ? 'Yeni Eğitim / CPE Kaydı Ekle' : 'Yeni Eğitim Kaydı Ekle'}
                size="md"
                footer={
                    <div className="flex justify-end gap-2 w-full">
                        <Button type="button" variant="secondary" onClick={() => setShowTrainingModal(false)}>Vazgeç</Button>
                        <Button type="submit" form="profile-training-form" variant="primary" isLoading={submitting}>Kaydet</Button>
                    </div>
                }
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
                title="Yeni Mesleki Sertifika Ekle"
                size="sm"
                footer={
                    <div className="flex justify-end gap-2 w-full">
                        <Button type="button" variant="secondary" onClick={() => setShowCertModal(false)}>Vazgeç</Button>
                        <Button type="submit" form="profile-cert-form" variant="primary" isLoading={submitting}>Ekle</Button>
                    </div>
                }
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

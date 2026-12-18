'use client';

import React, { useState } from 'react';
import { Clock, Plus, Trash2, Calendar, Send } from 'lucide-react';
import StatCard from '@/components/ui/StatCard';
import SectionHeader from '@/components/ui/SectionHeader';
import DataTable from '@/components/ui/DataTable';
import TableActions from '@/components/ui/TableActions';
import Badge from '@/components/ui/Badge';
import StatusBadge from '@/components/ui/StatusBadge';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import CustomSelect from '@/components/ui/CustomSelect';
import { DateDisplay } from '@/components/ui/DateDisplay';
import { useToast } from '@/components/Toast';
import { profileApi, type ProfileWorkspaceData } from '@/lib/profile-api';
import { getUserErrorMessage } from '@/lib/error-utils';

function getActivityTypes(isAudit: boolean) {
    return [
        { value: 'Saha Çalışması', label: 'Saha Çalışması' },
        { value: 'Planlama', label: 'Planlama & Risk Analizi' },
        { value: 'Raporlama', label: 'Raporlama & Gözden Geçirme' },
        { value: 'Bulgu Takibi', label: 'Bulgu / Eksiklik Takibi' },
        { value: 'Eğitim / Gelişim', label: isAudit ? 'Eğitim / CPE' : 'Eğitim / Gelişim' },
        { value: 'İdari / Koordinasyon', label: 'İdari / Koordinasyon' },
    ];
}

export function ProfileTimesheetTab({
    workspace,
    onRefresh,
}: {
    workspace: ProfileWorkspaceData;
    onRefresh: () => Promise<void>;
}) {
    const { showToast } = useToast();
    const [showModal, setShowModal] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [form, setForm] = useState({
        date: new Date().toISOString().split('T')[0],
        hours: '8',
        activityType: 'Saha Çalışması',
        auditId: '',
        description: '',
    });

    const supportsTimesheet = workspace.module === 'audit' || workspace.module === 'control';
    const entries = workspace.timesheets.entries || [];
    const draftHours = entries.filter((e) => e.status === 'Taslak').reduce((s, e) => s + Number(e.hours || 0), 0);
    const approvedHours = entries.filter((e) => e.status === 'Onaylandı').reduce((s, e) => s + Number(e.hours || 0), 0);

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        try {
            await profileApi.createTimesheet({
                date: form.date,
                hours: Number(form.hours),
                activityType: form.activityType,
                auditId: form.auditId || undefined,
                description: form.description || undefined,
            });
            showToast('Efor kaydınız eklendi.', 'success');
            setShowModal(false);
            setForm((prev) => ({ ...prev, description: '' }));
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Efor kaydı eklenemedi.'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id: string) => {
        try {
            await profileApi.deleteTimesheet(id);
            showToast('Taslak efor kaydı silindi.', 'success');
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Efor kaydı silinemedi.'), 'error');
        }
    };

    const handleSubmitForApproval = async (id: string) => {
        try {
            await profileApi.submitTimesheet(id);
            showToast('Efor kaydınız yönetici onayına gönderildi.', 'success');
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Efor kaydı onaya gönderilemedi.'), 'error');
        }
    };

    return (
        <div className="space-y-5">
            {supportsTimesheet && (
                <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <StatCard title="Bu Yıl Toplam Efor" value={`${workspace.timesheets.yearlyHours} saat`} subtext="Kayıtlı çalışma süresi" icon={Clock} color="emerald" />
                        <StatCard title="Onaylanan Efor" value={`${approvedHours} saat`} subtext="Yönetici onaylı" icon={Clock} color="blue" />
                        <StatCard title="Taslak Efor" value={`${draftHours} saat`} subtext="Onaya gönderilebilir" icon={Clock} color="amber" />
                    </div>

                    <DataTable
                        title="Efor Çizelgesi"
                        description="Günlük ve görev bazlı çalışma saatleri"
                        icon={Clock}
                        rightElement={
                            <Button type="button" variant="primary" size="sm" leftIcon={<Plus size={14} />} onClick={() => setShowModal(true)}>
                                Efor Girişi Yap
                            </Button>
                        }
                        data={entries}
                        rowKey={(r: any) => r.id}
                        emptyTitle="Henüz efor kaydınız bulunmuyor."
                        emptyDescription="Günlük çalışma saatlerinizi kaydettiğinizde burada listelenecektir."
                        paginated
                        itemsPerPage={10}
                        columns={[
                            { key: 'date', header: 'Tarih', width: '115px', sortable: true, render: (r: any) => <DateDisplay date={r.date} /> },
                            { key: 'activityType', header: 'Aktivite', sortable: true, align: 'left', render: (r: any) => <span className="text-xs font-semibold text-slate-800">{r.activityType}</span> },
                            { key: 'audit', header: 'İlgili Görev', align: 'left', render: (r: any) => <span className="text-xs text-slate-600">{r.audit ? `${r.audit.auditCode || ''} ${r.audit.title}` : 'Genel / İdari'}</span> },
                            { key: 'hours', header: 'Süre', width: '95px', sortable: true, render: (r: any) => <span className="text-xs font-bold text-primary tabular-nums">{r.hours} saat</span> },
                            { key: 'status', header: 'Durum', sortable: true, render: (r: any) => <StatusBadge value={r.status} size="sm" /> },
                            {
                                key: 'del',
                                header: 'İşlemler',
                                align: 'right',
                                width: '100px',
                                render: (r: any) =>
                                    r.status !== 'Onaylandı' ? (
                                        <div className="flex justify-end">
                                            <TableActions
                                                items={[
                                                    {
                                                        label: 'Onaya Gönder',
                                                        icon: Send,
                                                        variant: 'success',
                                                        hidden: r.status !== 'Taslak',
                                                        onClick: () => handleSubmitForApproval(r.id),
                                                    },
                                                    {
                                                        label: 'Sil',
                                                        icon: Trash2,
                                                        variant: 'danger',
                                                        onClick: () => handleDelete(r.id),
                                                    },
                                                ]}
                                            />
                                        </div>
                                    ) : (
                                        <span className="text-[11px] text-slate-400">Onaylı</span>
                                    ),
                            },
                        ]}
                    />
                </>
            )}

            {/* Tüm Modüller için Kişisel Takvim Özeti (Görev Vadeleri + İzinler) */}
            <DataTable
                title="Takvim ve Vadeler"
                description="Yaklaşan terminler ve izin tarihleri"
                icon={Calendar}
                data={[
                    ...workspace.leaveSummary.leaves.slice(0, 10).map((l: any) => ({
                        id: `lv-${l.id}`,
                        kind: 'İzin',
                        title: `${l.type} (${l.workdays} iş günü)`,
                        date: l.startDate,
                        status: l.status,
                    })),
                    ...workspace.moduleData.findings
                        .filter((f: any) => f.dueDate)
                        .slice(0, 15)
                        .map((f: any) => ({
                            id: `fd-${f.id}`,
                            kind: 'Termin',
                            title: `${f.code} - ${f.title}`,
                            date: f.dueDate,
                            status: f.status,
                        })),
                ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())}
                rowKey={(r: any) => r.id}
                emptyTitle="Takvimde yaklaşan bir kayıt bulunmuyor."
                emptyDescription="İzin tarihleri ve yaklaşan görev vadeleri burada görünecektir."
                paginated
                itemsPerPage={10}
                columns={[
                    { key: 'kind', header: 'Tür', width: '95px', sortable: true, render: (r: any) => <Badge variant={r.kind === 'İzin' ? 'info' : 'warning'} size="sm">{r.kind}</Badge> },
                    { key: 'title', header: 'Etkinlik / Kayıt', sortable: true, align: 'left', render: (r: any) => <span className="text-xs font-semibold text-slate-800">{r.title}</span> },
                    { key: 'date', header: 'Tarih', width: '125px', sortable: true, render: (r: any) => <DateDisplay date={r.date} /> },
                    { key: 'status', header: 'Durum', sortable: true, render: (r: any) => <StatusBadge value={r.status} size="sm" /> },
                ]}
            />

            <Modal
                isOpen={showModal}
                onClose={() => setShowModal(false)}
                title="Yeni Efor Kaydı Ekle"
                size="md"
                footer={
                    <div className="flex justify-end gap-2 w-full">
                        <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>Vazgeç</Button>
                        <Button type="submit" form="profile-ts-form" variant="primary" isLoading={submitting}>Kaydet</Button>
                    </div>
                }
            >
                <form id="profile-ts-form" onSubmit={handleCreate} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormInput
                            label="Tarih"
                            type="date"
                            value={form.date}
                            onChange={(e) => setForm({ ...form, date: e.target.value })}
                            required
                        />
                        <FormInput
                            label="Süre (Saat)"
                            type="number"
                            step="0.5"
                            min="0.5"
                            max="24"
                            value={form.hours}
                            onChange={(e) => setForm({ ...form, hours: e.target.value })}
                            required
                        />
                    </div>
                    <CustomSelect
                        label="Aktivite Türü"
                        required
                        value={form.activityType}
                        onChange={(v) => setForm({ ...form, activityType: String(v) })}
                        options={getActivityTypes(workspace.module === 'audit')}
                    />
                    {workspace.module === 'audit' && (workspace.moduleData.availableAudits?.length || 0) > 0 && (
                        <CustomSelect
                            label="İlgili Denetim (Opsiyonel)"
                            value={form.auditId}
                            onChange={(v) => setForm({ ...form, auditId: String(v) })}
                            options={[
                                { value: '', label: 'Genel / Denetim Dışı' },
                                ...(workspace.moduleData.availableAudits || []).map((a) => ({ value: a.id, label: a.title })),
                            ]}
                        />
                    )}
                    <FormTextarea
                        label="Açıklama"
                        rows={3}
                        placeholder="Yapılan çalışmanın kısa özeti..."
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                    />
                </form>
            </Modal>
        </div>
    );
}

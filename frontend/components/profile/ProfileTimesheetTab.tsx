'use client';

import React, { useState } from 'react';
import { Clock, Plus, Calendar } from 'lucide-react';
import StatCard from '@/components/ui/StatCard';
import DataTable from '@/components/ui/DataTable';
import TableActions from '@/components/ui/TableActions';
import Badge from '@/components/ui/Badge';
import StatusBadge from '@/components/ui/StatusBadge';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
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
                        <StatCard title="Bu Yıl Toplam Efor" value={`${workspace.timesheets.yearlyHours} saat`} subtext="Kayıtlı çalışma süresi" icon={Clock} />
                        <StatCard title="Onaylanan Efor" value={`${approvedHours} saat`} subtext="Yönetici onaylı" icon={Clock} tone="success" />
                        <StatCard title="Taslak Efor" value={`${draftHours} saat`} subtext="Onaya gönderilebilir" icon={Clock} tone="neutral" />
                    </div>

                    <DataTable
                        title="Efor Çizelgesi"
                        description="Günlük ve görev bazlı çalışma saatleri"
                        icon={Clock}
                        rightElement={
                            <Button type="button" variant="primary" size="sm" leftIcon={<Plus size={14} />} onClick={() => setShowModal(true)}>
                                Yeni Efor Kaydı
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
                                key: 'actions',
                                header: 'İşlemler',
                                align: 'right',
                                width: '100px',
                                render: (r: any) =>
                                    r.status !== 'Onaylandı' ? (
                                        <div className="flex justify-end">
                                            <TableActions
                                                items={[
                                                    {
                                                        islem: 'onayaGonder',
                                                        hidden: r.status !== 'Taslak',
                                                        onClick: () => handleSubmitForApproval(r.id),
                                                    },
                                                    {
                                                        islem: 'sil',
                                                        onClick: () => handleDelete(r.id),
                                                    },
                                                ]}
                                            />
                                        </div>
                                    ) : (
                                        <span className="text-2xs text-slate-400">Onaylı</span>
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
                    ...workspace.leaveSummary.leaves.map((l: any) => ({
                        id: `lv-${l.id}`,
                        kind: 'İzin',
                        title: `${l.type} (${l.workdays} iş günü)`,
                        date: l.startDate,
                        status: l.status,
                    })),
                    ...workspace.moduleData.findings
                        .filter((f: any) => f.dueDate)
                        .map((f: any) => ({
                            id: `fd-${f.id}`,
                            kind: 'Termin',
                            title: `${f.code} - ${f.title}`,
                            date: f.dueDate,
                            status: f.status,
                        })),
                ]
                    .filter(k => k.date && new Date(k.date).getTime() >= new Date().setHours(0, 0, 0, 0))
                    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())}
                rowKey={(r: any) => r.id}
                emptyTitle="Yaklaşan kayıt yok"
                emptyDescription="İzinleriniz ve bulgu terminleri burada görünür."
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
                title="Yeni Efor Kaydı"
                size="md"
                footer={<ModalFooter onCancel={() => setShowModal(false)} submitType="submit" submitForm="profile-ts-form" submitText="Kaydet" loading={submitting} />}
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

'use client';
import PageHeader from '@/components/ui/PageHeader';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import React, { useState, useEffect, useCallback } from 'react';
import StatCard from '@/components/ui/StatCard';
import PageToolbar from '@/components/ui/PageToolbar';
import FormInput from '@/components/ui/FormInput';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import Badge from '@/components/ui/Badge';
import UnitBadge from '@/components/ui/UnitBadge';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import ConfirmModal from '@/components/ConfirmModal';
import TableActions from '@/components/ui/TableActions';
import LoadingState from '@/components/ui/LoadingState';
import { Users, Award, ShieldCheck, Activity, UserPlus, Edit3, Trash2, Eye } from 'lucide-react';
import { useToast } from '@/components/Toast';
import RequireRole from '@/components/auth/RequireRole';
import { MODULE_TERMS } from '@/lib/terminology';
import { riskApi } from '@/lib/risk-api';
import { useAuth } from '@/context/AuthContext';
import { checkRole, ROLES } from '@/lib/auth-constants';

const RISK_DEPARTMENTS = [
    { value: 'Risk Yönetimi Müdürlüğü', label: 'Risk Yönetimi Müdürlüğü' },
    { value: 'İç Kontrol ve Uyum Müdürlüğü', label: 'İç Kontrol ve Uyum Müdürlüğü' },
    { value: 'Hazine ve Fon Yönetimi', label: 'Hazine ve Fon Yönetimi' },
    { value: 'Bilgi Teknolojileri Müdürlüğü', label: 'Bilgi Teknolojileri Müdürlüğü' },
];

interface RiskStaffMember {
    id: string;
    registrationNumber: string;
    displayName: string;
    username: string;
    title: string;
    department: string;
    email: string;
    phone: string;
    status: string;
    hireDate: string;
    cpeHours: number;
    certifications: string[];
}

const RISK_TITLES = MODULE_TERMS.risk.unvanlar;

function parseCerts(raw: any): string[] {
    if (Array.isArray(raw)) return raw.filter(Boolean);
    if (typeof raw === 'string' && raw.trim()) {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed.filter(Boolean);
        } catch {
            return raw.split(',').map((s) => s.trim()).filter(Boolean);
        }
    }
    return [];
}

function RiskStaffPageContent() {
    const { showToast } = useToast();
    const { hasRole } = useAuth();
    const isManager = checkRole(hasRole, ROLES.RISK_MANAGER);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [deptFilter, setDeptFilter] = useState<string[]>([]);
    const [selectedStaff, setSelectedStaff] = useState<RiskStaffMember | null>(null);
    const [detailStaff, setDetailStaff] = useState<RiskStaffMember | null>(null);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
    const [staffList, setStaffList] = useState<RiskStaffMember[]>([]);

    const [formData, setFormData] = useState({
        displayName: '',
        username: '',
        title: RISK_TITLES[1] || 'Risk Yönetimi Uzmanı',
        department: 'Risk Yönetimi Müdürlüğü',
        email: '',
        phone: '',
        registerNumber: '',
        hireDate: new Date().toISOString().split('T')[0],
        certificationsText: 'FRM',
    });

    const loadStaff = useCallback(async () => {
        setLoading(true);
        try {
            const raw = await riskApi.getStaff();
            const list = Array.isArray(raw) ? raw : ((raw as any)?.items || []);
            const mapped: RiskStaffMember[] = list.map((u: any) => ({
                id: u.id,
                registrationNumber: u.registerNumber || u.registrationNumber || u.username || '-',
                displayName: u.displayName || u.name || u.username || '-',
                username: u.username || '',
                title: u.title || 'Risk Yönetimi Uzmanı',
                department: u.department || 'Risk Yönetimi Müdürlüğü',
                email: u.email || '-',
                phone: u.phoneNumber || u.phone || '-',
                status: u.isActive === false ? 'Pasif' : 'Aktif',
                hireDate: u.jobStartDate || u.created_at || '',
                cpeHours: Number(u.cpeHours || (Array.isArray(u.trainings) ? u.trainings.reduce((s: number, t: any) => s + (Number(t.hours) || 0), 0) : 0)),
                certifications: parseCerts(u.certifications),
            }));
            setStaffList(mapped);
        } catch (err: any) {
            showToast(err?.message || 'Personel listesi yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadStaff();
    }, [loadStaff]);

    const handleOpenAdd = () => {
        setIsEditing(false);
        setSelectedStaff(null);
        setFormData({
            displayName: '',
            username: '',
            title: RISK_TITLES[1] || 'Risk Yönetimi Uzmanı',
            department: 'Risk Yönetimi Müdürlüğü',
            email: '',
            phone: '',
            registerNumber: '',
            hireDate: new Date().toISOString().split('T')[0],
            certificationsText: 'FRM',
        });
        setIsAddModalOpen(true);
    };

    const handleOpenEdit = (staff: RiskStaffMember) => {
        setIsEditing(true);
        setSelectedStaff(staff);
        setFormData({
            displayName: staff.displayName,
            username: staff.username,
            title: staff.title,
            department: staff.department,
            email: staff.email === '-' ? '' : staff.email,
            phone: staff.phone === '-' ? '' : staff.phone,
            registerNumber: staff.registrationNumber === '-' ? '' : staff.registrationNumber,
            hireDate: staff.hireDate ? String(staff.hireDate).slice(0, 10) : '',
            certificationsText: staff.certifications.join(', '),
        });
        setIsAddModalOpen(true);
    };

    const handleSaveStaff = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.displayName.trim()) {
            showToast('Lütfen ad soyad giriniz.', 'warning');
            return;
        }
        setSaving(true);
        try {
            const certs = formData.certificationsText.split(',').map((s) => s.trim()).filter(Boolean);
            const payload: any = {
                displayName: formData.displayName.trim(),
                name: formData.displayName.trim(),
                title: formData.title,
                department: formData.department,
                email: formData.email.trim() || undefined,
                phoneNumber: formData.phone.trim() || undefined,
                registerNumber: formData.registerNumber.trim() || undefined,
                jobStartDate: formData.hireDate || undefined,
                certifications: JSON.stringify(certs),
            };
            if (isEditing && selectedStaff) {
                await riskApi.updateStaff(selectedStaff.id, payload);
                showToast(`${formData.displayName} bilgileri veritabanında güncellendi.`, 'success');
            } else {
                const autoUsername = formData.username.trim() || formData.displayName.trim().toLocaleLowerCase('tr-TR').replace(/[^a-z0-9]/g, '_');
                await riskApi.createStaff({ ...payload, username: autoUsername, roleCode: 'RISK_UZMANI' });
                showToast(`Yeni Risk Yönetimi personeli (${formData.displayName}) veritabanına eklendi.`, 'success');
            }
            setIsAddModalOpen(false);
            await loadStaff();
        } catch (err: any) {
            showToast(err?.message || 'Personel kaydı yapılamadı.', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteStaff = async (id: string) => {
        try {
            await riskApi.updateStaff(id, { isActive: false });
            setDeleteConfirmId(null);
            showToast('Personel kaydı pasife alındı.', 'success');
            await loadStaff();
        } catch (err: any) {
            showToast(err?.message || 'Silme işlemi başarısız oldu.', 'error');
        }
    };

    const filtered = staffList.filter((s) => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        const matchesSearch = !q ||
            s.displayName.toLocaleLowerCase('tr-TR').includes(q) ||
            s.department.toLocaleLowerCase('tr-TR').includes(q) ||
            s.title.toLocaleLowerCase('tr-TR').includes(q) ||
            s.registrationNumber.toLocaleLowerCase('tr-TR').includes(q);
        const matchesStatus = statusFilter.length === 0 || statusFilter.includes(s.status);
        const matchesDept = deptFilter.length === 0 || deptFilter.includes(s.department);
        return matchesSearch && matchesStatus && matchesDept;
    });

    const totalCerts = staffList.reduce((acc, s) => acc + s.certifications.length, 0);
    const totalCpe = staffList.reduce((acc, s) => acc + s.cpeHours, 0);

    return (
        <div className="space-y-6">
            <PageHeader title="Risk Yönetimi Kadrosu & Yetkinlik" subtitle="Risk Yönetimi Müdürlüğü personel envanteri, mesleki sertifikalar ve eğitim takibi" />

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Personel"
                    value={staffList.length}
                    icon={Users}
                    color="blue"
                    active={statusFilter.length === 0}
                    onClick={() => setStatusFilter([])}
                />
                <StatCard
                    title="Aktif Kadro"
                    value={staffList.filter((s) => s.status === 'Aktif').length}
                    icon={ShieldCheck}
                    color="emerald"
                    active={statusFilter.length === 1 && statusFilter[0] === 'Aktif'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'Aktif' ? [] : ['Aktif'])}
                />
                <StatCard title="Mesleki Sertifikalar" value={totalCerts} icon={Award} color="purple" />
                <StatCard title="Toplam Eğitim Saati" value={`${totalCpe} Saat`} icon={Activity} color="amber" />
            </div>

            <PageToolbar
                searchPlaceholder="Personel adı, sicil veya birim ile ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadStaff}
                filters={
                    <DataFilterPanel
                        data={staffList}
                        onClear={() => { setStatusFilter([]); setDeptFilter([]); setSearchTerm(''); }}
                        fields={[
                            { id: 'status', label: 'Durum', accessor: 'status', value: statusFilter, onChange: setStatusFilter },
                            { id: 'department', label: 'Birim', accessor: 'department', value: deptFilter, onChange: setDeptFilter },
                        ]}
                    />
                }
                rightActions={
                    isManager ? (
                        <Button variant="primary" leftIcon={<UserPlus size={16} />} onClick={handleOpenAdd}>
                            Yeni Personel Ekle
                        </Button>
                    ) : undefined
                }
            />

            {loading ? (
                <LoadingState message="Risk Yönetimi kadrosu yükleniyor..." />
            ) : (
                <DataTable
                    columns={[
                        { key: 'registrationNumber', header: 'Sicil No', width: '120px', render: (item: RiskStaffMember) => <CodeBadge code={item.registrationNumber}/> },
                        { key: 'displayName', header: 'Ad Soyad & Ünvan', sortable: true, render: (item: RiskStaffMember) => (
                            <div>
                                <div className="font-bold text-slate-900 text-xs">{item.displayName}</div>
                                <div className="text-[11px] text-slate-500">{item.title}</div>
                            </div>
                        ) },
                        { key: 'department', header: 'Birim', render: (item: RiskStaffMember) => <UnitBadge name={item.department} /> },
                        { key: 'certifications', header: 'Sertifikalar', render: (item: RiskStaffMember) => (
                            <div className="flex flex-wrap gap-1.5">
                                {item.certifications.length > 0 ? item.certifications.map((c) => (
                                    <Badge key={c} variant="success" size="sm">{c}</Badge>
                                )) : <span className="text-xs text-slate-400">-</span>}
                            </div>
                        ) },
                        { key: 'cpeHours', header: 'Eğitim', width: '90px', render: (item: RiskStaffMember) => <span className="tabular-nums text-xs font-bold text-slate-800">{item.cpeHours}s</span> },
                        { key: 'status', header: 'Durum', width: '110px', render: (item: RiskStaffMember) => <StatusBadge value={item.status} type="status" /> },
                        { key: 'actions', header: 'İşlem', width: '90px', align: 'right', render: (item: RiskStaffMember) => (
                            <TableActions items={[
                                { label: 'Detay', icon: Eye, onClick: () => setDetailStaff(item) },
                                ...(isManager ? [
                                    { label: 'Düzenle', icon: Edit3, onClick: () => handleOpenEdit(item) },
                                    { label: 'Sil', icon: Trash2, onClick: () => setDeleteConfirmId(item.id), variant: 'danger' as const },
                                ] : []),
                            ]} />
                        ) },
                    ]}
                    data={filtered}
                    searchTerm={searchTerm}
                    hasActiveFilters={statusFilter.length > 0 || deptFilter.length > 0}
                    onClearFilters={() => { setStatusFilter([]); setDeptFilter([]); setSearchTerm(''); }}
                    rowKey="id"
                    paginated
                    itemsPerPage={10}
                />
            )}

            <Modal
                isOpen={!!detailStaff}
                onClose={() => setDetailStaff(null)}
                title={detailStaff ? `Personel Detayı - ${detailStaff.displayName}` : ''}
                size="md"
                footer={<ModalFooter onCancel={() => setDetailStaff(null)} cancelText="Kapat" />}
            >
                {detailStaff && (
                    <DetailMetaGrid
                        columns={2}
                        items={[
                            { label: 'Sicil No', value: detailStaff.registrationNumber },
                            { label: 'Ünvan', value: detailStaff.title },
                            { label: 'Birim', value: detailStaff.department },
                            { label: 'E-Posta', value: detailStaff.email },
                            { label: 'Telefon', value: detailStaff.phone },
                            { label: 'Eğitim Saati', value: `${detailStaff.cpeHours} Saat` },
                        ]}
                    />
                )}
            </Modal>

            <Modal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                title={isEditing ? 'Personel Bilgilerini Düzenle' : 'Yeni Risk Yönetimi Personeli'}
                size="lg"
                footer={
                    <ModalFooter
                        onCancel={() => setIsAddModalOpen(false)}
                        submitType="submit"
                        submitForm="risk-staff-form"
                        submitText={saving ? 'Kaydediliyor...' : 'Kaydet'}
                        loading={saving}
                    />
                }
            >
                <form id="risk-staff-form" onSubmit={handleSaveStaff} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <FormInput label="Ad Soyad" required value={formData.displayName} onChange={(e) => setFormData({ ...formData, displayName: e.target.value })} />
                        {!isEditing && (
                            <FormInput label="Kullanıcı Adı" placeholder="Örn: ayse_risk" value={formData.username} onChange={(e) => setFormData({ ...formData, username: e.target.value })} />
                        )}
                        <CustomSelect
                            label="Ünvan"
                            options={RISK_TITLES.map((t) => ({ value: t, label: t }))}
                            value={formData.title}
                            onChange={(val) => setFormData({ ...formData, title: val as string })}
                        />
                        <CustomSelect
                            label="Birim"
                            options={RISK_DEPARTMENTS}
                            value={formData.department}
                            onChange={(val) => setFormData({ ...formData, department: val as string })}
                        />
                        <FormInput label="Kurumsal E-Posta" placeholder="ad.soyad@emlakkatilimtfs.com.tr" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
                        <FormInput label="Telefon" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
                        <FormInput label="Sicil No" value={formData.registerNumber} onChange={(e) => setFormData({ ...formData, registerNumber: e.target.value })} />
                        <FormInput label="Sertifikalar (virgülle ayırın)" value={formData.certificationsText} onChange={(e) => setFormData({ ...formData, certificationsText: e.target.value })} />
                    </div>
                </form>
            </Modal>

            <ConfirmModal
                isOpen={!!deleteConfirmId}
                onClose={() => setDeleteConfirmId(null)}
                onConfirm={() => deleteConfirmId && handleDeleteStaff(deleteConfirmId)}
                title="Personeli Kadrodan Çıkar"
                message="Bu personel kaydını pasife almak istediğinize emin misiniz?"
                confirmText="Evet, Pasife Al"
                cancelText="Vazgeç"
                variant="danger"
            />
        </div>
    );
}

export default function RiskStaffPage() {
    return (
        <RequireRole allowedRoles={['RISK_ADMIN', 'RISK_MANAGER', 'RISK_ANALYST', 'RISK_YONETICISI', 'RISK_UZMANI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <RiskStaffPageContent />
        </RequireRole>
    );
}

'use client';
import UnitBadge from '@/components/ui/UnitBadge';
import PageHeader from '@/components/ui/PageHeader';
import RequireRole from '@/components/auth/RequireRole';
import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit2, Trash2, Users, Award, ShieldCheck, Clock, Eye } from 'lucide-react';
import PageToolbar from '@/components/ui/PageToolbar';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import { useToast } from '@/components/Toast';
import ConfirmModal from '@/components/ConfirmModal';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import Button from '@/components/ui/Button';
import TableActions from '@/components/ui/TableActions';
import FormInput from '@/components/ui/FormInput';
import PersonCell from '@/components/ui/PersonCell';
import CodeBadge from '@/components/ui/CodeBadge';
import Badge from '@/components/ui/Badge';
import CustomSelect from '@/components/ui/CustomSelect';
import StatusBadge from '@/components/ui/StatusBadge';
import StatCard from '@/components/ui/StatCard';
import ControlStaffTabs from '@/components/control/ControlStaffTabs';
import { controlApi } from '@/lib/control-api';

const formatPhone = (phone?: string) => {
    if (!phone) return '-';
    const digits = phone.replace(/\D/g, '');
    if (digits.length === 10) return `0 (${digits.slice(0, 3)}) ${digits.slice(3, 6)} ${digits.slice(6, 8)} ${digits.slice(8)}`;
    if (digits.length === 11 && digits.startsWith('0')) return `0 (${digits.slice(1, 4)}) ${digits.slice(4, 7)} ${digits.slice(7, 9)} ${digits.slice(9)}`;
    return phone;
};

interface ControlStaffMember {
    id: string;
    registrationNumber: string;
    title: string;
    displayName: string;
    username: string;
    email: string;
    phone: string;
    department: string;
    status: 'Aktif' | 'Pasif';
    hireDate: string;
    cpeHours: number;
    certificates: string[];
}

const CONTROL_TITLES = [
    'İç Kontrol ve Uyum Müdürü',
    'Kıdemli İç Kontrolör',
    'İç Kontrolör',
    'İç Kontrol Uzman Yardımcısı',
    'Uyum Görevlisi',
    'Birim Kontrol Sorumlusu (BKS)',
];

const CONTROL_DEPARTMENTS = [
    'İç Kontrol ve Uyum Müdürlüğü',
    'Uyum',
    'Teftiş Kurulu Müdürlüğü',
    'Risk Yönetimi Müdürlüğü',
    'Operasyon Direktörlüğü',
    'Bilgi Teknolojileri',
];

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

function ControlStaffPageContent() {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [titleFilter, setTitleFilter] = useState<string[]>([]);
    const [deptFilter, setDeptFilter] = useState<string[]>([]);
    const [statusFilter, setStatusFilter] = useState<string[]>([]);

    const [staffMembers, setStaffMembers] = useState<ControlStaffMember[]>([]);
    const [selectedStaff, setSelectedStaff] = useState<ControlStaffMember | null>(null);
    const [editingStaff, setEditingStaff] = useState<ControlStaffMember | null>(null);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

    const [form, setForm] = useState({
        displayName: '',
        username: '',
        registrationNumber: '',
        title: 'İç Kontrolör',
        department: 'İç Kontrol ve Uyum Müdürlüğü',
        email: '',
        phone: '',
        hireDate: new Date().toISOString().split('T')[0],
        certificatesText: '',
    });

    const loadStaff = useCallback(async () => {
        setLoading(true);
        try {
            const raw = await controlApi.getStaff();
            const list = Array.isArray(raw) ? raw : ((raw as any)?.items || []);
            const mapped: ControlStaffMember[] = list.map((u: any) => ({
                id: u.id,
                registrationNumber: u.registerNumber || u.registrationNumber || u.username || '-',
                title: u.title || 'İç Kontrolör',
                displayName: u.displayName || u.name || u.username || '-',
                username: u.username || '',
                email: u.email || '-',
                phone: u.phoneNumber || u.phone || '-',
                department: u.department || 'İç Kontrol ve Uyum Müdürlüğü',
                status: u.isActive === false ? 'Pasif' : 'Aktif',
                hireDate: u.jobStartDate || u.created_at || '',
                cpeHours: Number(u.cpeHours || (Array.isArray(u.trainings) ? u.trainings.reduce((s: number, tr: any) => s + (Number(tr.hours) || 0), 0) : 0)),
                certificates: parseCerts(u.certifications),
            }));
            setStaffMembers(mapped);
        } catch (err: any) {
            showToast(err?.message || 'Personel listesi yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadStaff();
    }, [loadStaff]);

    const openAdd = () => {
        setEditingStaff(null);
        setForm({
            displayName: '',
            username: '',
            registrationNumber: '',
            title: 'İç Kontrolör',
            department: 'İç Kontrol ve Uyum Müdürlüğü',
            email: '',
            phone: '',
            hireDate: new Date().toISOString().split('T')[0],
            certificatesText: '',
        });
        setIsAddModalOpen(true);
    };

    const openEdit = (staff: ControlStaffMember) => {
        setEditingStaff(staff);
        setForm({
            displayName: staff.displayName,
            username: staff.username,
            registrationNumber: staff.registrationNumber === '-' ? '' : staff.registrationNumber,
            title: staff.title,
            department: staff.department,
            email: staff.email === '-' ? '' : staff.email,
            phone: staff.phone === '-' ? '' : staff.phone,
            hireDate: staff.hireDate ? String(staff.hireDate).slice(0, 10) : '',
            certificatesText: staff.certificates.join(', '),
        });
        setIsAddModalOpen(true);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.displayName.trim()) {
            showToast('Lütfen ad soyad giriniz.', 'warning');
            return;
        }
        setSaving(true);
        try {
            const certs = form.certificatesText.split(',').map((s) => s.trim()).filter(Boolean);
            const payload: any = {
                displayName: form.displayName.trim(),
                name: form.displayName.trim(),
                title: form.title,
                department: form.department,
                email: form.email.trim() || undefined,
                phoneNumber: form.phone.trim() || undefined,
                registerNumber: form.registrationNumber.trim() || undefined,
                jobStartDate: form.hireDate || undefined,
                certifications: JSON.stringify(certs),
            };
            if (editingStaff) {
                await controlApi.updateStaff(editingStaff.id, payload);
                showToast(`${form.displayName} bilgileri veritabanında güncellendi.`, 'success');
            } else {
                const trMap: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', İ: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', Ö: 'o', Ş: 's', Ü: 'u' };
                const autoUsername = form.username.trim() || form.displayName.trim().split('').map((c) => trMap[c] || c).join('').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');
                await controlApi.createStaff({ ...payload, username: autoUsername, roleCode: 'CONTROL_OFFICER' });
                showToast(`Yeni İç Kontrol personeli (${form.displayName}) eklendi.`, 'success');
            }
            setIsAddModalOpen(false);
            await loadStaff();
        } catch (err: any) {
            showToast(err?.message || 'Personel kaydedilemedi.', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        try {
            await controlApi.updateStaff(id, { isActive: false });
            setDeleteConfirmId(null);
            showToast('Personel kaydı pasife alındı.', 'success');
            await loadStaff();
        } catch (err: any) {
            showToast(err?.message || 'İşlem başarısız oldu.', 'error');
        }
    };

    const filteredStaff = staffMembers.filter((m) => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        const matchesSearch = !q ||
            m.displayName.toLocaleLowerCase('tr-TR').includes(q) ||
            m.registrationNumber.toLocaleLowerCase('tr-TR').includes(q) ||
            m.department.toLocaleLowerCase('tr-TR').includes(q) ||
            m.title.toLocaleLowerCase('tr-TR').includes(q);
        const matchesTitle = titleFilter.length === 0 || titleFilter.includes(m.title);
        const matchesDept = deptFilter.length === 0 || deptFilter.includes(m.department);
        const matchesStatus = statusFilter.length === 0 || statusFilter.includes(m.status);
        return matchesSearch && matchesTitle && matchesDept && matchesStatus;
    });

    const totalCpe = staffMembers.reduce((s, m) => s + m.cpeHours, 0);
    const totalCerts = staffMembers.reduce((s, m) => s + m.certificates.length, 0);

    return (
        <div className="space-y-6">
            <PageHeader title="İç Kontrol Kadro Yönetimi" subtitle="İç Kontrol ve Uyum Müdürlüğü personel listesi, sicil, sertifika ve eğitim kayıtları" />
            <ControlStaffTabs />

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Personel"
                    value={staffMembers.length}
                    icon={Users}
                    color="blue"
                    active={statusFilter.length === 0}
                    onClick={() => setStatusFilter([])}
                />
                <StatCard
                    title="Aktif Kadro"
                    value={staffMembers.filter((m) => m.status === 'Aktif').length}
                    icon={ShieldCheck}
                    color="emerald"
                    active={statusFilter.length === 1 && statusFilter[0] === 'Aktif'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'Aktif' ? [] : ['Aktif'])}
                />
                <StatCard title="Toplam Sertifika" value={totalCerts} icon={Award} color="purple" />
                <StatCard title="Toplam Eğitim Saati" value={`${totalCpe} Saat`} icon={Clock} color="amber" />
            </div>

            <PageToolbar
                searchPlaceholder="Ad soyad, sicil no veya birim ile ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadStaff}
                filters={
                    <DataFilterPanel
                        data={staffMembers}
                        onClear={() => { setTitleFilter([]); setDeptFilter([]); setStatusFilter([]); setSearchTerm(''); }}
                        fields={[
                            { id: 'title', label: 'Ünvan', accessor: 'title', value: titleFilter, onChange: setTitleFilter },
                            { id: 'department', label: 'Birim', accessor: 'department', value: deptFilter, onChange: setDeptFilter },
                            { id: 'status', label: 'Durum', accessor: 'status', value: statusFilter, onChange: setStatusFilter },
                        ]}
                    />
                }
                rightActions={
                    <Button variant="primary" leftIcon={<Plus size={16} />} onClick={openAdd}>
                        Yeni Personel Ekle
                    </Button>
                }
            />

            {loading ? (
                <LoadingState message="İç kontrol personeli yükleniyor..." />
            ) : (
                <DataTable
                    columns={[
                        { key: 'registrationNumber', header: 'Sicil No', width: '120px', render: (item: ControlStaffMember) => <CodeBadge code={item.registrationNumber}/> },
                        { key: 'displayName', header: 'Personel', sortable: true, render: (item: ControlStaffMember) => <PersonCell name={item.displayName} title={item.title} /> },
                        { key: 'department', header: 'Birim', render: (item: ControlStaffMember) => <UnitBadge name={item.department} /> },
                        { key: 'phone', header: 'İletişim', render: (item: ControlStaffMember) => (
                            <div className="text-xs">
                                <div className="text-slate-700 font-medium">{item.email}</div>
                                <div className="text-slate-500 text-[11px]">{formatPhone(item.phone)}</div>
                            </div>
                        ) },
                        { key: 'cpeHours', header: 'Eğitim', width: '90px', render: (item: ControlStaffMember) => <span className="tabular-nums text-xs font-bold text-slate-800">{item.cpeHours}s</span> },
                        { key: 'status', header: 'Durum', width: '110px', render: (item: ControlStaffMember) => <StatusBadge value={item.status} type="status" /> },
                        { key: 'actions', header: 'İşlem', width: '90px', align: 'right', render: (item: ControlStaffMember) => (
                            <TableActions items={[
                                { label: 'Detay', icon: Eye, onClick: () => setSelectedStaff(item) },
                                { label: 'Düzenle', icon: Edit2, onClick: () => openEdit(item) },
                                { label: 'Pasife Al', icon: Trash2, onClick: () => setDeleteConfirmId(item.id), variant: 'danger' as const },
                            ]} />
                        ) },
                    ]}
                    data={filteredStaff}
                    searchTerm={searchTerm}
                    hasActiveFilters={titleFilter.length > 0 || deptFilter.length > 0 || statusFilter.length > 0}
                    onClearFilters={() => { setTitleFilter([]); setDeptFilter([]); setStatusFilter([]); setSearchTerm(''); }}
                    rowKey="id"
                    paginated
                    itemsPerPage={10}
                />
            )}

            <Modal
                isOpen={!!selectedStaff}
                onClose={() => setSelectedStaff(null)}
                title={selectedStaff ? `Personel Profili - ${selectedStaff.displayName}` : ''}
                size="md"
                footer={<ModalFooter onCancel={() => setSelectedStaff(null)} cancelText="Kapat" />}
            >
                {selectedStaff && (
                    <div className="space-y-3 text-xs">
                        <DetailMetaGrid
                            columns={2}
                            items={[
                                { label: 'Sicil No', value: selectedStaff.registrationNumber },
                                { label: 'Ünvan', value: selectedStaff.title },
                                { label: 'Birim', value: selectedStaff.department },
                                { label: 'E-Posta', value: selectedStaff.email },
                                { label: 'Telefon', value: formatPhone(selectedStaff.phone) },
                                { label: 'Eğitim Saati', value: `${selectedStaff.cpeHours} Saat` },
                            ]}
                        />
                        {selectedStaff.certificates.length > 0 && (
                            <div className="p-3 bg-white rounded-xl border border-slate-200">
                                <span className="text-slate-500 block mb-1.5 font-medium">Mesleki Sertifikalar</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {selectedStaff.certificates.map((c) => (
                                        <Badge key={c} variant="success" size="sm">{c}</Badge>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            <Modal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                title={editingStaff ? 'Personel Bilgilerini Düzenle' : 'Yeni İç Kontrol Personeli'}
                size="lg"
                footer={
                    <ModalFooter
                        onCancel={() => setIsAddModalOpen(false)}
                        submitType="submit"
                        submitForm="control-staff-form"
                        submitText={saving ? 'Kaydediliyor...' : 'Kaydet'}
                        loading={saving}
                    />
                }
            >
                <form id="control-staff-form" onSubmit={handleSave} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <FormInput label="Ad Soyad" required value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
                        {!editingStaff && (
                            <FormInput label="Kullanıcı Adı" placeholder="Örn: zeynep_kontrol" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
                        )}
                        <CustomSelect label="Ünvan" options={CONTROL_TITLES.map((t) => ({ value: t, label: t }))} value={form.title} onChange={(val) => setForm({ ...form, title: val as string })} />
                        <CustomSelect label="Birim" options={CONTROL_DEPARTMENTS.map((d) => ({ value: d, label: d }))} value={form.department} onChange={(val) => setForm({ ...form, department: val as string })} />
                        <FormInput label="Kurumsal E-Posta" placeholder="ad.soyad@emlakkatilimtfs.com.tr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                        <FormInput label="Telefon" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                        <FormInput label="Sicil No" value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} />
                        <FormInput label="Sertifikalar (virgülle ayırın)" value={form.certificatesText} onChange={(e) => setForm({ ...form, certificatesText: e.target.value })} />
                    </div>
                </form>
            </Modal>

            <ConfirmModal
                isOpen={!!deleteConfirmId}
                onClose={() => setDeleteConfirmId(null)}
                onConfirm={() => deleteConfirmId && handleDelete(deleteConfirmId)}
                title="Personeli Pasife Al"
                message="Bu personel kaydını pasife almak istediğinize emin misiniz?"
                confirmText="Evet, Pasife Al"
                cancelText="Vazgeç"
                variant="danger"
            />
        </div>
    );
}

export default function ControlStaffPage() {
    return (
        <RequireRole allowedRoles={['CONTROL_ADMIN', 'CONTROL_MANAGER', 'CONTROL_OFFICER', 'KONTROL_YONETICISI', 'KONTROL_UZMANI', 'COMPLIANCE_ADMIN', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlStaffPageContent />
        </RequireRole>
    );
}

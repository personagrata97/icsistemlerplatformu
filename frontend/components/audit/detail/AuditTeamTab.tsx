'use client';

import React, { useState } from 'react';
import { Users, Plus, Trash2, Edit2, Calendar, Clock, AlertCircle } from 'lucide-react';
import Button from '@/components/ui/Button';
import PersonCell from '@/components/ui/PersonCell';
import FormInput from '@/components/ui/FormInput';
import CustomSelect from '@/components/ui/CustomSelect';
import StatCard from '@/components/ui/StatCard';
import Modal from '@/components/ui/Modal';
import ConfirmModal from '@/components/ui/ConfirmModal';
import TableActions from '@/components/ui/TableActions';
import DataTable, { Column } from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import { auditApi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';

interface AuditTeamTabProps {
    auditId: string;
    teamMembers: any[];
    allStaff: any[];
    onRefresh: () => void;
    canManageTeam?: boolean;
}

const AuditTeamTab: React.FC<AuditTeamTabProps> = ({
    auditId,
    teamMembers = [],
    allStaff = [],
    onRefresh,
    canManageTeam = true
}) => {
    const { showToast } = useToast();
    const [showAddModal, setShowAddModal] = useState(false);
    const [selectedUserId, setSelectedUserId] = useState('');
    const [selectedRole, setSelectedRole] = useState('EKIP_UYESI');
    const [plannedDays, setPlannedDays] = useState(5);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    // Edit Member State
    const [editingMember, setEditingMember] = useState<any | null>(null);
    const [editRole, setEditRole] = useState('');
    const [editPlannedDays, setEditPlannedDays] = useState(0);
    const [editActualDays, setEditActualDays] = useState(0);
    const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string } | null>(null);

    const activeMembers = teamMembers.filter((m: any) => m.aktif !== false);
    const totalPlanned = activeMembers.reduce((acc: number, m: any) => acc + (m.planlananGun || 0), 0);
    const totalActual = activeMembers.reduce((acc: number, m: any) => acc + (m.gerceklesenGun || 0), 0);

    const handleAddMember = async () => {
        if (!selectedUserId) {
            showToast('Lütfen bir personel seçiniz', 'warning');
            return;
        }
        setIsSubmitting(true);
        setErrorMsg(null);
        try {
            await auditApi.assignTeamMember(auditId, {
                userId: selectedUserId,
                rol: selectedRole,
                planlananGun: Number(plannedDays) || 0
            });
            showToast('Ekip üyesi başarıyla atandı', 'success');
            setShowAddModal(false);
            setSelectedUserId('');
            onRefresh();
        } catch (err: any) {
            console.error(err);
            const msg = err.message || 'Ekip üyesi eklenirken hata oluştu.';
            setErrorMsg(msg);
            showToast(msg, 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleUpdateMember = async () => {
        if (!editingMember) return;
        setIsSubmitting(true);
        try {
            await auditApi.updateTeamMemberRole(auditId, editingMember.id, {
                rol: editRole,
                planlananGun: Number(editPlannedDays),
                gerceklesenGun: Number(editActualDays)
            });
            showToast('Ekip üyesi güncellendi', 'success');
            setEditingMember(null);
            onRefresh();
        } catch (err: any) {
            console.error(err);
            showToast(err.message || 'Güncelleme yapılamadı', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleRemoveMember = (memberId: string, name: string) => {
        setRemoveTarget({ id: memberId, name: name || 'Personel' });
    };

    const confirmRemoveMember = async () => {
        if (!removeTarget) return;
        try {
            await auditApi.removeTeamMember(auditId, removeTarget.id);
            showToast('Ekip üyesi ekipten çıkarıldı', 'info');
            setRemoveTarget(null);
            onRefresh();
        } catch (err: any) {
            showToast(err.message || 'Ekip üyesi çıkarıadı', 'error');
        }
    };

    const getRoleBadge = (rol: string) => {
        switch (rol) {
            case 'EKIP_BASKANI':
                return <span className="bg-purple-100 text-purple-800 border border-purple-200 px-2.5 py-0.5 rounded-full text-xs font-bold">Ekip Başkanı</span>;
            case 'GOZETIM':
                return <span className="bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full text-xs font-semibold">Gözetim Sorumlusu</span>;
            default:
                return <span className="bg-blue-100 text-blue-800 border border-blue-200 px-2.5 py-0.5 rounded-full text-xs font-medium">Ekip Üyesi</span>;
        }
    };

    return (
        <div className="space-y-5">
            {/* Workload Summary Cards (Merkezi StatCard) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard
                    title="Ekip Büyüklüğü"
                    value={`${activeMembers.length} Personel`}
                    icon={Users}
                    color="blue"
                    valueClassName="text-base font-bold text-slate-800 tracking-tight"
                />
                <StatCard
                    title="Planlanan Toplam Gün"
                    value={`${totalPlanned} Adam/Gün`}
                    icon={Calendar}
                    color="amber"
                    valueClassName="text-base font-bold text-slate-800 tracking-tight"
                />
                <StatCard
                    title="Gerçekleşen Gün"
                    value={`${totalActual} Adam/Gün`}
                    icon={Clock}
                    color="emerald"
                    valueClassName="text-base font-bold text-slate-800 tracking-tight"
                />
            </div>

            {/* Centralized DataTable with built-in SectionHeader */}
            <DataTable
                title="Atanmış Denetim Ekibi Üyeleri"
                description="Denetimde görevlendirilen müfettişler, roller ve planlanan/gerçekleşen eforlar"
                icon={Users}
                rightElement={
                    canManageTeam ? (
                        <Button size="sm" onClick={() => { setErrorMsg(null); setShowAddModal(true); }} leftIcon={<Plus size={15} />}>
                            Ekip Üyesi Ata
                        </Button>
                    ) : undefined
                }
                rowKey="id"
                data={activeMembers}
                paginated={false}
                emptyTitle="Ekip Üyesi Bulunamadı"
                emptyDescription="Henüz bu denetime ekip üyesi atanmamıştır."
                columns={[
                        {
                            key: 'personel',
                            header: 'Personel',
                            render: (member: any) => (
                                <PersonCell
                                    name={member.user?.displayName || member.name || 'Personel'}
                                    className="!w-auto"
                                />
                            )
                        },
                        {
                            key: 'rol',
                            header: 'Ekip Rolü',
                            render: (member: any) => getRoleBadge(member.rol)
                        },
                        {
                            key: 'planlananGun',
                            header: 'Planlanan (Gün)',
                            align: 'center',
                            render: (member: any) => (
                                <span className="font-semibold text-slate-700">{member.planlananGun || 0} Gün</span>
                            )
                        },
                        {
                            key: 'gerceklesenGun',
                            header: 'Gerçekleşen (Gün)',
                            align: 'center',
                            render: (member: any) => (
                                <span className="font-semibold text-slate-700">{member.gerceklesenGun || 0} Gün</span>
                            )
                        },
                        {
                            key: 'atanmaTarihi',
                            header: 'Atanma Tarihi',
                            align: 'center',
                            render: (member: any) => (
                                member.atanmaTarihi ? <DateDisplay date={member.atanmaTarihi} /> : <span className="text-slate-400">-</span>
                            )
                        },
                        ...(canManageTeam ? [{
                            key: 'actions',
                            header: 'İşlemler',
                            align: 'right' as const,
                            width: '90px',
                            render: (member: any) => (
                                <div className="flex justify-end">
                                    <TableActions
                                        variant="ghost"
                                        items={[
                                            {
                                                label: 'Düzenle',
                                                icon: Edit2,
                                                onClick: () => {
                                                    setEditingMember(member);
                                                    setEditRole(member.rol);
                                                    setEditPlannedDays(member.planlananGun || 0);
                                                    setEditActualDays(member.gerceklesenGun || 0);
                                                }
                                            },
                                            {
                                                label: 'Ekipten Çıkar',
                                                icon: Trash2,
                                                variant: 'danger' as const,
                                                onClick: () => handleRemoveMember(member.id, member.user?.displayName || member.name)
                                            }
                                        ]}
                                    />
                                </div>
                            )
                        }] : [])
                    ] as Column<any>[]}
                />

            {/* Add Member Modal (Merkezi Modal) */}
            <Modal
                isOpen={showAddModal}
                onClose={() => setShowAddModal(false)}
                title={
                    <span className="flex items-center gap-2 text-base font-bold text-slate-800">
                        <Users size={18} className="text-primary" /> Denetime Ekip Üyesi Ekle
                    </span>
                }
                size="md"
                footer={
                    <div className="flex justify-end gap-3 w-full">
                        <Button variant="secondary" onClick={() => setShowAddModal(false)}>
                            İptal
                        </Button>
                        <Button variant="primary" onClick={handleAddMember} disabled={isSubmitting}>
                            {isSubmitting ? 'Atanıyor...' : 'Ekibe Ata'}
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    {errorMsg && (
                        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-800 text-xs flex items-start gap-2">
                            <AlertCircle size={16} className="shrink-0 mt-0.5" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Personel Seçiniz *
                        </label>
                        <CustomSelect
                            value={selectedUserId}
                            onChange={(val) => setSelectedUserId(val as string)}
                            options={allStaff.map(s => ({
                                value: s.id,
                                label: `${s.name || s.displayName} (${s.role || s.title || 'Müfettiş'})`
                            }))}
                            placeholder="Personel ara / seç..."
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Ekip Rolü *
                        </label>
                        <CustomSelect
                            value={selectedRole}
                            onChange={(val) => setSelectedRole(val as string)}
                            options={[
                                { value: 'EKIP_BASKANI', label: 'Ekip Başkanı (Tek kişi olabilir)' },
                                { value: 'EKIP_UYESI', label: 'Ekip Üyesi' },
                                { value: 'GOZETIM', label: 'Gözetim Sorumlusu' }
                            ]}
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Planlanan İş Günü
                        </label>
                        <FormInput
                            type="number"
                            min={0}
                            value={plannedDays}
                            onChange={e => setPlannedDays(Number(e.target.value))}
                        />
                    </div>
                </div>
            </Modal>

            {/* Edit Member Modal (Merkezi Modal) */}
            <Modal
                isOpen={!!editingMember}
                onClose={() => setEditingMember(null)}
                title={
                    <span className="text-base font-bold text-slate-800">
                        Ekip Üyesi Düzenle: {editingMember?.user?.displayName || editingMember?.name}
                    </span>
                }
                size="md"
                footer={
                    <div className="flex justify-end gap-3 w-full">
                        <Button variant="secondary" onClick={() => setEditingMember(null)}>
                            İptal
                        </Button>
                        <Button variant="primary" onClick={handleUpdateMember} disabled={isSubmitting}>
                            Kaydet
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Ekip Rolü
                        </label>
                        <CustomSelect
                            value={editRole}
                            onChange={(val) => setEditRole(val as string)}
                            options={[
                                { value: 'EKIP_BASKANI', label: 'Ekip Başkanı' },
                                { value: 'EKIP_UYESI', label: 'Ekip Üyesi' },
                                { value: 'GOZETIM', label: 'Gözetim Sorumlusu' }
                            ]}
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Planlanan Adam/Gün
                        </label>
                        <FormInput
                            type="number"
                            min={0}
                            value={editPlannedDays}
                            onChange={e => setEditPlannedDays(Number(e.target.value))}
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Gerçekleşen Adam/Gün
                        </label>
                        <FormInput
                            type="number"
                            min={0}
                            value={editActualDays}
                            onChange={e => setEditActualDays(Number(e.target.value))}
                        />
                    </div>
                </div>
            </Modal>

            <ConfirmModal
                isOpen={!!removeTarget}
                onClose={() => setRemoveTarget(null)}
                onConfirm={confirmRemoveMember}
                title="Ekip Üyesini Çıkar"
                message={`${removeTarget?.name || 'Seçili'} isimli personeli denetim ekibinden çıkarmak istediğinize emin misiniz?`}
                confirmText="Ekipten Çıkar"
                variant="danger"
            />
        </div>
    );
};

export default AuditTeamTab;

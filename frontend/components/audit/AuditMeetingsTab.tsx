'use client';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import DatePicker from '@/components/ui/DatePicker';

import React, { useState, useEffect } from 'react';
import { Plus, Users, Calendar, MapPin, FileText, ChevronDown, Trash2 } from 'lucide-react';
import { auditApi } from '@/lib/audit-api';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import PageToolbar from '@/components/ui/PageToolbar';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import TableActions from '@/components/ui/TableActions';
import { Edit2 } from 'lucide-react';
import ConfirmModal from '@/components/ConfirmModal';

export default function AuditMeetingsTab({ auditId }: { auditId: string }) {
    const [meetings, setMeetings] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingMeeting, setEditingMeeting] = useState<any>(null);
    const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

    const [form, setForm] = useState({
        type: 'OPENING',
        title: '',
        meetingDate: '',
        location: '',
        agenda: '',
        minutes: '',
        attendees: '',
        status: 'Planlandı'
    });

    const loadMeetings = async () => {
        setLoading(true);
        try {
            const res = await auditApi.getAuditMeetings(auditId);
            setMeetings(res || []);
        } catch (e) {
            console.error('Toplantılar yüklenemedi', e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadMeetings();
    }, [auditId]);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingMeeting) {
                await auditApi.updateAuditMeeting(auditId, editingMeeting.id, form);
            } else {
                await auditApi.createAuditMeeting(auditId, form);
            }
            setIsModalOpen(false);
            loadMeetings();
        } catch (e) {
            console.error('Kaydetme hatası', e);
        }
    };

    const confirmDelete = async () => {
        if (deleteConfirm) {
            try {
                await auditApi.deleteAuditMeeting(auditId, deleteConfirm);
                loadMeetings();
            } catch (e) {
                console.error('Silme hatası', e);
            } finally {
                setDeleteConfirm(null);
            }
        }
    };

    const handleDelete = (id: string) => {
        setDeleteConfirm(id);
    };

    const openEdit = (meeting: any) => {
        setEditingMeeting(meeting);
        setForm({
            type: meeting.type || 'OPENING',
            title: meeting.title || '',
            meetingDate: meeting.meetingDate ? meeting.meetingDate.split('T')[0] : '',
            location: meeting.location || '',
            agenda: meeting.agenda || '',
            minutes: meeting.minutes || '',
            attendees: meeting.attendees || '',
            status: meeting.status || 'Planlandı'
        });
        setIsModalOpen(true);
    };

    const openCreate = () => {
        setEditingMeeting(null);
        setForm({
            type: 'OPENING',
            title: '',
            meetingDate: '',
            location: '',
            agenda: '',
            minutes: '',
            attendees: '',
            status: 'Planlandı'
        });
        setIsModalOpen(true);
    };

    const columns = [
        {
            key: 'type', header: 'Tür', sortable: true, render: (row: any) => {
                const val = row.type;
                const map: any = { 'OPENING': 'Açılış', 'CLOSING': 'Kapanış', 'INTERIM': 'Ara Toplantı' };
                return <span className="font-semibold text-gray-700">{map[val] || val}</span>;
            }
        },
        { key: 'title', header: 'Başlık', sortable: true },
        { key: 'meetingDate', header: 'Tarih', sortable: true },
        { key: 'location', header: 'Lokasyon / Link', sortable: true },
        { key: 'status', header: 'Durum', sortable: true, render: (row: any) => <StatusBadge value={row.status} /> },
        {
            key: 'actions', header: 'İşlemler', width: '80px',
            render: (_: any, row: any) => (
                <TableActions
                    items={[
                        { yetki: 'AUDIT:EDIT', label: 'Düzenle', icon: Edit2, onClick: () => openEdit(row) },
                        { yetki: 'AUDIT:EDIT', label: 'Sil', icon: Trash2, onClick: () => handleDelete(row.id), variant: 'danger' }
                    ]}
                />
            )
        }
    ];

    return (
        <div>
            <DataTable
                title="Toplantılar"
                description="Denetim kapsamında planlanan ve gerçekleştirilen toplantı kayıtları"
                icon={Users}
                rightElement={
                    <Button yetki="AUDIT:EDIT" size="sm" onClick={openCreate} leftIcon={<Plus size={16}/>}>
                        Yeni Toplantı
                    </Button>
                }
                columns={columns}
                data={meetings}
                loading={loading}
                rowKey="id"
                hoverable={true}
                striped={true}
                paginated
                itemsPerPage={10}
            />

            <ConfirmModal
                isOpen={!!deleteConfirm}
                onClose={() => setDeleteConfirm(null)}
                onConfirm={confirmDelete}
                title="Toplantıyı Sil"
                message="Bu toplantıyı silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
                confirmText="Evet, Sil"
                cancelText="İptal"
                type="danger"
            />


            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingMeeting ? "Toplantıyı Düzenle" : "Yeni Toplantı Planla"}
                size="md"
                footer={
                    <ModalFooter
                        onCancel={() => setIsModalOpen(false)}
                        submitText="Kaydet"
                        submitType="submit"
                        submitForm="audit-meeting-form"
                    />
                }
            >
                <form id="audit-meeting-form" onSubmit={handleSave} className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <CustomSelect
                            label="Toplantı Türü *"
                            options={[
                                { value: 'OPENING', label: 'Açılış Toplantısı' },
                                { value: 'INTERIM', label: 'Ara Toplantı' },
                                { value: 'CLOSING', label: 'Kapanış Toplantısı' }
                            ]}
                            value={form.type}
                            onChange={(val) => setForm({ ...form, type: val as string })}
                            placeholder="Tür Seçin"
                        />
                        <CustomSelect
                            label="Durum"
                            options={[
                                { value: 'Planlandı', label: 'Planlandı' },
                                { value: 'Gerçekleşti', label: 'Gerçekleşti' },
                                { value: 'İptal Edildi', label: 'İptal Edildi' }
                            ]}
                            value={form.status}
                            onChange={(val) => setForm({ ...form, status: val as string })}
                            placeholder="Durum"
                        />
                    </div>

                    <FormInput
                        label="Başlık"
                        required
                        type="text"
                        value={form.title}
                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                        placeholder="Zaruri Katılımlı Açılış Toplantısı vb."
                    />

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <DatePicker label="Tarih"
                                value={form.meetingDate}
                                onChange={(date) => setForm({ ...form, meetingDate: date })}
                            />
                        </div>
                        <FormInput
                            label="Lokasyon / Link"
                            type="text"
                            leftIcon={<MapPin size={16} />}
                            value={form.location}
                            onChange={(e) => setForm({ ...form, location: e.target.value })}
                            placeholder="Teams Linki / Kat X"
                        />
                    </div>

                    <FormTextarea
                        label="Katılımcılar"
                        rows={2}
                        value={form.attendees}
                        onChange={(e) => setForm({ ...form, attendees: e.target.value })}
                        placeholder="Örn: Ali Yılmaz, Ayşe Kaya"
                    />

                    <FormTextarea
                        label="Gündem / Notlar"
                        rows={3}
                        value={form.agenda}
                        onChange={(e) => setForm({ ...form, agenda: e.target.value })}
                        placeholder="Gündem maddeleri ve toplantı notları..."
                    />
                </form>
            </Modal>
        </div>
    );
}

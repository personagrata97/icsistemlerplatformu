import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable from '@/components/ui/DataTable';
import Button from '@/components/ui/Button';
import { useToast } from '@/components/Toast';
import { auditApi } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { Shield, Plus } from 'lucide-react';
import StatusBadge from '@/components/ui/StatusBadge';
import { SearchInput } from '@/components/ui/SearchInput';

interface ControlPickerModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAddControls: (selectedControls: any[]) => void;
    /** Verilirse yalnızca bu birimin kontrolleri listelenir */
    unitId?: string;
    /** Zaten eklenmiş kontroller listelenmez */
    haricIds?: string[];
    altBaslik?: string;
}

export default function ControlPickerModal({ isOpen, onClose, onAddControls, unitId, haricIds, altBaslik }: ControlPickerModalProps) {
    const [controls, setControls] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
    const [searchTerm, setSearchTerm] = useState('');
    const router = useRouter();
    const { showToast } = useToast();

    useEffect(() => {
        if (isOpen) {
            loadControls();
            setSelectedKeys(new Set());
            setSearchTerm('');
        }
    }, [isOpen]);

    const loadControls = async () => {
        setLoading(true);
        try {
            const data = await auditApi.getAllControls({ unitId });
            setControls((Array.isArray(data) ? data : []).filter(k => !haricIds?.includes(k.id)));
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Kontroller okunamadı.'), 'error');
            setControls([]);
        } finally {
            setLoading(false);
        }
    };

    const handleAdd = () => {
        const selectedControls = controls.filter(c => selectedKeys.has(c.id));
        onAddControls(selectedControls);
        onClose();
    };

    const aranan = searchTerm.trim().toLocaleLowerCase('tr-TR');
    const gorunen = controls.filter(k => [k.code, k.name, k.risk?.name, k.risk?.process?.name].some(x => String(x ?? '').toLocaleLowerCase('tr-TR').includes(aranan)));

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Kontrol Ekle"
            altBaslik={altBaslik}
            size="2xl"
            footer={
                <ModalFooter
                    extraLeft={
                        <Button variant="secondary" onClick={() => { onClose(); router.push('/audit/controls'); }} leftIcon={<Plus size={16} />}>
                            Yeni Kontrol
                        </Button>
                    }
                    onCancel={onClose}
                    onSubmit={handleAdd}
                    submitText={selectedKeys.size > 0 ? `${selectedKeys.size} Kontrolü Ekle` : 'Seçilenleri Ekle'}
                    disabled={selectedKeys.size === 0}
                />
            }
        >
            <div className="space-y-4">
                <SearchInput value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Kod, kontrol, süreç ya da risk ara" />
                
                <DataTable
                    data={gorunen}
                    loading={loading}
                    rowKey="id"
                    selectable={true}
                    selectedKeys={selectedKeys}
                    onSelectionChange={setSelectedKeys}
                    searchTerm={searchTerm}
                    onClearFilters={() => setSearchTerm('')}
                    paginated={true}
                    itemsPerPage={10}
                    columns={[
                        { key: 'code', header: 'Kod', sortable: true, render: (row: any) => <CodeBadge code={row.code || '-'} size="sm" /> },
                        { key: 'name', header: 'Kontrol', sortable: true, grow: true, align: 'left', render: (row: any) => <span className="font-medium text-slate-800">{row.name}</span> },
                        { key: 'process', header: 'Süreç', render: (row: any) => row.risk?.process?.name ?? '-' },
                        { key: 'risk', header: 'Risk', type: 'risk', render: (row: any) => (row.risk?.level ? <StatusBadge type="risk" value={row.risk.level} size="sm" /> : '-') },
                        { key: 'type', header: 'Tür', sortable: true },
                        { key: 'frequency', header: 'Sıklık', sortable: true }
                    ]}
                    emptyIcon={Shield}
                    emptyTitle="Eklenecek kontrol yok"
                    emptyDescription={unitId ? 'Denetlenen birimin risk ve kontrol matrisinde eklenmemiş kontrol bulunmuyor.' : 'Henüz kontrol tanımlanmadı.'}
                    className="border border-slate-200 rounded-lg shadow-sm"
                />
            </div>
        </Modal>
    );
}

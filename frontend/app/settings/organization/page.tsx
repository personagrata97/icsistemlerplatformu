'use client';
import RequireRole from '@/components/auth/RequireRole';
import PageHeader from '@/components/ui/PageHeader';


import { useState, useEffect } from 'react';
import { Settings, Save, Plus, Edit2, Trash2, Home, Network, ChevronRight, ChevronDown, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/components/Toast';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { organizationApi } from '@/lib/organization-api';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import CustomSelect from '@/components/ui/CustomSelect';
import Tooltip from '@/components/ui/Tooltip';
import EmptyState from '@/components/ui/EmptyState';
import ConfirmModal from '@/components/ConfirmModal';
import LoadingState from '@/components/ui/LoadingState';
import SectionCard from '@/components/ui/SectionCard';
import { getUserErrorMessage } from '@/lib/error-utils';

// Utility for tree manipulation
const generateId = () => Math.random().toString(36).substring(2, 9);

interface OrgNode {
    id: string;
    name: string;
    type: string;
    manager?: string;
    auditCycle?: string;
    riskScore?: number;
    isActive: boolean;
    children?: OrgNode[];
}

function OrganizationSettingsPageContent() {
    const { showToast } = useToast();

    const [hierarchy, setHierarchy] = useState<OrgNode[]>([]);
    const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
    const [isLoading, setIsLoading] = useState(true);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
    const [editingNode, setEditingNode] = useState<OrgNode | null>(null);
    const [parentNodeId, setParentNodeId] = useState<string | null>(null);
    const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
    const [formData, setFormData] = useState({
        name: '',
        code: '', // Yeni alan: Birim Kodu
        type: 'Departman',
        manager: '',
        riskScore: '',
        auditCycle: '1 Yıl',
        description: '' // Yeni alan: Açıklama
    });

    useEffect(() => {
        fetchHierarchy();
    }, []);

    const fetchHierarchy = async () => {
        setIsLoading(true);
        try {
            const data = await organizationApi.getTree();
            const safeData = Array.isArray(data) ? data : [];
            setHierarchy(safeData);
            // Expand all root nodes initially
            const rootIds = safeData.map((node: any) => node.id);
            setExpandedNodes(new Set(rootIds));
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Organizasyon yapısı yüklenemedi.'), 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const toggleExpand = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const newExpanded = new Set(expandedNodes);
        if (newExpanded.has(id)) {
            newExpanded.delete(id);
        } else {
            newExpanded.add(id);
        }
        setExpandedNodes(newExpanded);
    };

    const handleCreateRoot = () => {
        setModalMode('create');
        setParentNodeId(null);
        setEditingNode(null);
        setFormData({ name: '', code: '', type: 'Genel Müdürlük', manager: '', riskScore: '', auditCycle: '1 Yıl', description: '' });
        setIsModalOpen(true);
    };

    const handleAddChild = (parentId: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setModalMode('create');
        setParentNodeId(parentId);
        setEditingNode(null);
        setFormData({ name: '', code: '', type: 'Servis', manager: '', riskScore: '', auditCycle: '1 Yıl', description: '' });

        // Auto expand parent when adding child
        if (!expandedNodes.has(parentId)) {
            const newExpanded = new Set(expandedNodes);
            newExpanded.add(parentId);
            setExpandedNodes(newExpanded);
        }

        setIsModalOpen(true);
    };

    const handleEdit = (node: OrgNode, e: React.MouseEvent) => {
        e.stopPropagation();
        setModalMode('edit');
        setEditingNode(node);
        setFormData({
            name: node.name,
            code: (node as any).code || '',
            type: node.type || 'Servis',
            manager: node.manager || '',
            riskScore: node.riskScore ? String(node.riskScore) : '',
            auditCycle: node.auditCycle || '1 Yıl',
            description: (node as any).description || ''
        });
        setIsModalOpen(true);
    };

    const confirmDelete = async () => {
        if (deleteConfirm) {
            try {
                await organizationApi.deleteNode(deleteConfirm);
                showToast('Birim başarıyla silindi.', 'success');
                fetchHierarchy();
            } catch (err) {
                showToast(getUserErrorMessage(err, 'Birim silinemedi.'), 'error');
            } finally {
                setDeleteConfirm(null);
            }
        }
    };

    const handleDelete = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setDeleteConfirm(id);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            const payload = {
                name: formData.name.trim(),
                code: formData.code.trim(),
                type: formData.type,
                parentId: parentNodeId || undefined,
                manager: formData.manager,
                riskScore: formData.riskScore ? parseFloat(formData.riskScore) : undefined,
                auditCycle: formData.auditCycle,
                description: formData.description.trim()
            };

            if (modalMode === 'create') {
                await organizationApi.createNode(payload);
                showToast(parentNodeId ? 'Alt birim eklendi' : 'Ana birim eklendi', 'success');
            } else if (modalMode === 'edit' && editingNode) {
                // Ignore parent id for updating since we just edit properties from list view
                const { parentId, ...updatePayload } = payload;
                await organizationApi.updateNode(editingNode.id, updatePayload);
                showToast('Birim güncellendi', 'success');
            }
            fetchHierarchy();
            setIsModalOpen(false);
        } catch (err: any) {
            showToast(err.message || 'İşlem başarısız.', 'error');
        }
    };

    const renderTree = (nodes: OrgNode[], level = 0) => {
        return (
            <div className={`space-y-2 ${level > 0 ? 'mt-2 ml-6 pl-4 border-l-2 border-gray-100' : ''}`}>
                {nodes.map(node => {
                    const hasChildren = node.children && node.children.length > 0;
                    const isExpanded = expandedNodes.has(node.id);

                    return (
                        <div key={node.id} className="animate-in fade-in zoom-in-95 duration-200">
                            <div
                                className={`flex items-center justify-between p-3 bg-white border border-gray-100 rounded-xl hover:border-primary/30 hover:shadow-sm transition-all group ${hasChildren ? 'cursor-pointer' : ''}`}
                                onClick={hasChildren ? (e) => toggleExpand(node.id, e) : undefined}
                            >
                                <div className="flex items-center gap-3">
                                    {hasChildren ? (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="!w-6 !h-6 !p-0 bg-gray-50 text-gray-500 hover:bg-gray-200 hover:text-gray-900"
                                            aria-label={isExpanded ? 'Daralt' : 'Genişlet'}
                                        >
                                            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                        </Button>
                                    ) : (
                                        <div className="w-6 h-6" /> // Spacer
                                    )}
                                    <div className="flex flex-col">
                                        <div className="flex items-center gap-2">
                                            <Network size={16} className={level === 0 ? "text-primary" : "text-gray-400"} />
                                            <span className={`font-medium ${node.isActive === false ? 'text-gray-400 line-through' : level === 0 ? 'text-gray-900' : 'text-gray-700'}`}>
                                                {node.name}
                                            </span>
                                            <Badge variant="secondary" size="sm">
                                                {node.type}
                                            </Badge>
                                            {node.isActive === false && (
                                                <Badge variant="danger" size="sm">
                                                    Pasif
                                                </Badge>
                                            )}
                                        </div>
                                        {node.manager && (
                                            <div className="text-xs text-gray-500 ml-6 flex gap-3 mt-1">
                                                <span>Yönetici: {node.manager}</span>
                                                {node.riskScore && <span>• Risk: {node.riskScore}</span>}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Tooltip content="Alt Birim Ekle">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={(e) => handleAddChild(node.id, e)}
                                            className="!px-2 !h-7 text-blue-600 hover:!bg-blue-50 hover:!text-blue-700"
                                            aria-label="Alt Birim Ekle"
                                        >
                                            <Plus size={16} />
                                        </Button>
                                    </Tooltip>
                                    <Tooltip content="Düzenle">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={(e) => handleEdit(node, e)}
                                            className="!px-2 !h-7 text-gray-600 hover:!bg-gray-100"
                                            aria-label="Düzenle"
                                        >
                                            <Edit2 size={16} />
                                        </Button>
                                    </Tooltip>
                                    <Tooltip content="Sil">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={(e) => handleDelete(node.id, e)}
                                            className="!px-2 !h-7 text-red-600 hover:!bg-red-50 hover:!text-red-700"
                                            aria-label="Sil"
                                        >
                                            <Trash2 size={16} />
                                        </Button>
                                    </Tooltip>
                                </div>
                            </div>

                            {hasChildren && isExpanded && (
                                renderTree(node.children!, level + 1)
                            )}
                        </div>
                    );
                })}
            </div>
        );
    };

    return (
        <div className="space-y-6">
            <PageHeader
                title="Teşkilat Şeması & Birim Yönetimi"
                subtitle="Kurum içi genel müdürlük, başkanlık, müdürlük ve servis hiyerarşisini yönetin"
                icon={<Settings className="w-6 h-6 text-primary" />}
                actions={
                    <div className="flex items-center gap-3">
                        <Link href="/settings" className="btn btn-secondary gap-2">
                            <ArrowLeft size={16} /> Ayarlara Dön
                        </Link>
                        <Button onClick={handleCreateRoot} variant="primary" leftIcon={<Plus size={18} />}>
                            Kök Birim Ekle
                        </Button>
                    </div>
                }
            />

            <SectionCard
                title="Kurumsal Hiyerarşi Modeli"
                subtitle="Sistemdeki yetki devirleri, mutabakatlar ve kullanıcı atamaları bu ağaca göre çalışır."
                icon={<Network size={16} />}
                compact
            >
                <div className="bg-gray-50/50 rounded-xl p-5 border border-gray-100">
                    {isLoading ? (
                        <LoadingState message="Organizasyon yapısı yükleniyor..." />
                    ) : hierarchy.length === 0 ? (
                        <EmptyState
                            title="Sistemde kayıtlı organizasyon yapısı bulunmuyor"
                            description="Denetim evreninizi oluşturmak için hiyerarşi modelini kurmaya başlayın"
                            icon={Network}
                            action={{
                                label: "İlk Birimi Ekle",
                                onClick: handleCreateRoot
                            }}
                        />
                    ) : (
                        renderTree(hierarchy)
                    )}
                </div>
            </SectionCard>

            {/* Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={modalMode === 'create' ? (parentNodeId ? 'Alt Birim Ekle' : 'Ana Birim Ekle') : 'Birim Düzenle'}
                footer={
                    <ModalFooter
                        onCancel={() => setIsModalOpen(false)}
                        submitText={modalMode === 'create' ? 'Kaydet' : 'Güncelle'}
                        submitType="submit"
                        submitForm="org-unit-form"
                    />
                }
            >
                <form id="org-unit-form" onSubmit={handleSave} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormInput
                            label="Birim Kodu"
                            required
                            placeholder="Örn: BT-001"
                            value={formData.code}
                            onChange={e => setFormData({ ...formData, code: e.target.value })}
                        />

                        <FormInput
                            label="Birim Adı"
                            required
                            placeholder="Örn: Bilgi Teknolojileri Servisi"
                            value={formData.name}
                            onChange={e => setFormData({ ...formData, name: e.target.value })}
                        />

                        <div>
                            <CustomSelect
                                label="Birim Tipi"
                                value={formData.type}
                                onChange={(val) => setFormData({ ...formData, type: String(val) })}
                                options={[
                                    { value: 'Genel Müdürlük', label: 'Genel Müdürlük' },
                                    { value: 'Direktörlük', label: 'Direktörlük' },
                                    { value: 'Departman', label: 'Departman' },
                                    { value: 'Müdürlük', label: 'Müdürlük' },
                                    { value: 'Birim', label: 'Birim' },
                                    { value: 'Şube', label: 'Şube' },
                                    { value: 'Servis', label: 'Servis' }
                                ]}
                            />
                        </div>

                        <div>
                            <CustomSelect
                                label="Denetim Döngüsü"
                                value={formData.auditCycle}
                                onChange={(val) => setFormData({ ...formData, auditCycle: String(val) })}
                                options={[
                                    { value: '6 Ay', label: 'Her 6 Ayda Bir' },
                                    { value: '1 Yıl', label: 'Her Yıl Düzenli' },
                                    { value: '2 Yıl', label: '2 Yılda Bir' },
                                    { value: '3 Yıl', label: '3 Yılda Bir' },
                                ]}
                            />
                        </div>

                        <FormInput
                            label="Mevcut Risk Skoru"
                            type="number"
                            step="0.1"
                            placeholder="Örn: 8.5"
                            value={formData.riskScore}
                            onChange={e => setFormData({ ...formData, riskScore: e.target.value })}
                        />

                        <div className="md:col-span-2">
                            <FormTextarea
                                label="Birim Açıklaması / Misyonu (Opsiyonel)"
                                rows={3}
                                placeholder="Birimin görev alanını ve sorumluluklarını kısaca açıklayın..."
                                value={formData.description}
                                onChange={e => setFormData({ ...formData, description: e.target.value })}
                            />
                        </div>
                    </div>
                </form>
            </Modal>

            <ConfirmModal
                isOpen={!!deleteConfirm}
                onClose={() => setDeleteConfirm(null)}
                onConfirm={confirmDelete}
                title="Birimi Sil"
                message="Bu birimi ve ona bağlı tüm alt birimleri silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
                confirmText="Evet, Sil"
                cancelText="İptal"
                type="danger"
            />

        </div>
    );
}


export default function OrganizationSettingsPage() {
    return (
        <RequireRole allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
            <OrganizationSettingsPageContent />
        </RequireRole>
    );
}

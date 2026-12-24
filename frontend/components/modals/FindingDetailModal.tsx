'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Calendar, CheckCircle, FileText, History, Search, Shield, Tag, User } from 'lucide-react';
import BulguIcerigi, { BulguOnayNotlari } from '@/components/audit/finding/BulguIcerigi';
import BulguIslemleri from '@/components/audit/finding/BulguIslemleri';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SectionHeader from '@/components/ui/SectionHeader';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import { Finding } from '@/lib/audit-api';
import { formatDate } from '@/lib/audit-utils';

interface FindingDetailModalProps {
    isOpen: boolean;
    onClose: () => void;
    finding: Finding | null;
    /** İşlem yapıldıktan sonra çağrılır; listeyi tazeler */
    onDegisti: () => void;
    onEdit?: (finding: Finding) => void;
}

export default function FindingDetailModal({ isOpen, onClose, finding, onDegisti, onEdit }: FindingDetailModalProps) {
    const [activeTab, setActiveTab] = useState('details');

    if (!isOpen || !finding) return null;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Bulgu Detayı"
            size="2xl"
            footer={
                <ModalFooter
                    extraLeft={
                        <>
                            <Button variant="secondary" onClick={onClose}>Kapat</Button>
                            <Link href={`/audit/findings/${finding.id}`}>
                                <Button variant="secondary" leftIcon={<FileText size={16} />}>Tam Sayfada Aç</Button>
                            </Link>
                        </>
                    }
                >
                    <BulguIslemleri
                        bulgu={finding}
                        onDegisti={() => { onDegisti(); onClose(); }}
                        onDuzenle={onEdit && (() => onEdit(finding))}
                    />
                </ModalFooter>
            }
        >
            {/* Rich Header Content */}
            <div className="flex items-start gap-4 mb-6">
                <div className="bg-primary/5 p-3 rounded-xl border border-primary/10 shrink-0">
                    <FileText className="text-primary" size={28} />
                </div>
                <div>
                    <div className="flex items-center gap-3 mb-1">
                        {finding.code && <CodeBadge code={finding.code} />}
                        {finding.linkedEthicsReportId && (
                            <Link
                                href={`/audit/ethics?id=${finding.linkedEthicsReportId}`}
                                className="flex items-center gap-1 text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded border border-blue-200 hover:bg-blue-100 transition-colors tracking-tight"
                            >
                                <Search size={12} /> Etik Raporu Bağlantılı
                            </Link>
                        )}
                        <StatusBadge value={finding.status} size="sm" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900 leading-tight">
                        {finding.title}
                    </h2>
                </div>
            </div>

            {/* Tabs */}
            <div className="mb-6">
                <SegmentedTabs
                    tabs={[
                        { id: 'details', label: 'Detaylar', icon: FileText },
                        { id: 'history', label: 'Geçmiş', icon: History }
                    ]}
                    activeTab={activeTab}
                    onChange={setActiveTab}
                />
            </div>

            {/* Content */}
            <div className="custom-scrollbar">
                {activeTab === 'details' ? (
                    <div className="space-y-6">

                        {/* Summary Card */}
                        <div className="bg-white rounded-2xl p-6 border border-gray-200/60 shadow-sm flex flex-col md:flex-row gap-6 items-center justify-between">
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-4 w-full">
                                <div>
                                    <label className="text-xs font-semibold text-gray-400 mb-1">Denetim</label>
                                    <div className="font-medium text-gray-900 text-sm flex items-center gap-2">
                                        <Shield size={14} className="text-gray-400" />
                                        {finding.audit?.title || '-'}
                                    </div>
                                </div>
                                <div>
                                    <label className="text-xs font-semibold text-gray-400 mb-1">Müfettiş</label>
                                    <div className="font-medium text-gray-900 text-sm flex items-center gap-2">
                                        <User size={14} className="text-gray-400" />
                                        {(finding.assignedUser as any)?.displayName || 'Atanmamış'}
                                    </div>
                                </div>
                                <div>
                                    <label className="text-xs font-semibold text-gray-400 mb-1">Termin Tarihi</label>
                                    <div className="font-medium text-gray-900 text-sm flex items-center gap-2">
                                        <Calendar size={14} className="text-gray-400" />
                                        {formatDate(finding.dueDate)}
                                    </div>
                                </div>
                                <div>
                                    <label className="text-xs font-semibold text-gray-400 mb-1">Kategori</label>
                                    <div className="font-medium text-gray-900 text-sm flex items-center gap-2">
                                        <Tag size={14} className="text-gray-400" />
                                        {Array.isArray(finding.category) ? finding.category.join(', ') : finding.category || '-'}
                                    </div>
                                </div>
                            </div>
                            <div className="pl-6 border-l border-gray-100 hidden md:block text-center min-w-[120px]">
                                <label className="text-xs font-semibold text-gray-400 mb-2 block">Risk Seviyesi</label>
                                <StatusBadge type="risk" value={finding.riskLevel} className="px-4 py-1.5 text-sm w-full" />
                            </div>
                        </div>

                        <BulguOnayNotlari bulgu={finding} />

                        <BulguIcerigi bulgu={finding} />

                        {/* Additional Sections: Action Plan & Evidence */}
                        {finding.actionPlan && (
                            <div className="space-y-4 pt-6 border-t border-gray-200">
                                <SectionHeader variant="plain" title="Yanıt ve Aksiyonlar" icon={CheckCircle} />

                                <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
                                    <h4 className="text-sm font-bold text-emerald-700 mb-2">Birim Aksiyon Planı</h4>
                                    <p className="text-sm text-gray-700 whitespace-pre-line">{finding.actionPlan}</p>
                                </div>
                            </div>
                        )}

                    </div>
                ) : (
                    /* History Tab */
                    <div className="max-w-3xl mx-auto py-4">
                        <HistoryTimeline logs={finding.history} emptyMessage="Bu bulguda henüz bir işlem yapılmamış." />
                    </div>
                )}
            </div>
        </Modal>
    );
}

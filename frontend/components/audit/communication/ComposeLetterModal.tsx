'use client';

import React, { useState, useCallback } from 'react';
import { AlertCircle, Download } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import { ORG } from '@/lib/org-config';
import {
    buildAssignmentLetterText,
    buildOpeningScopeLetterText,
    exportAssignmentLetterPDF,
    exportOpeningScopeLetterPDF,
} from '@/lib/audit-official-letters';
import { getAuditCode } from '@/lib/audit-utils';

interface ComposeLetterModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: any) => Promise<void>;
    auditDetails: any;
    staffList?: any[];
    initialData?: any;
    defaultType?: string;
}

export default function ComposeLetterModal({
    isOpen,
    onClose,
    onSubmit,
    auditDetails,
    staffList = [],
    initialData,
    defaultType = 'ASSIGNMENT_LETTER',
}: ComposeLetterModalProps) {
    const [loading, setLoading] = useState(false);
    const [exportingPdf, setExportingPdf] = useState(false);

    const buildDefaultsForType = useCallback(
        (type: string) => {
            const auditTitle = auditDetails?.title || 'Denetim';
            const auditCode = getAuditCode(auditDetails, '');
            const codePrefix = auditCode && auditCode !== 'Kod Atanmamış' ? `${auditCode} — ` : '';

            if (type === 'ASSIGNMENT_LETTER') {
                return {
                    subject: `${codePrefix}${auditTitle} | Denetim Görevlendirme Yazısı`,
                    content: buildAssignmentLetterText(auditDetails, staffList),
                };
            }
            if (type === 'OPENING_SCOPE_LETTER' || type === 'NOTIFICATION') {
                return {
                    subject: `${auditTitle} | Denetim Başlangıç ve Kapsam Mektubu`,
                    content: buildOpeningScopeLetterText(auditDetails, staffList),
                };
            }
            if (type === 'DRAFT_REPORT') {
                return {
                    subject: `${codePrefix}${auditTitle} - Taslak Rapor Tebliği`,
                    content: `Sayın İlgili Yöneticiler,\n\nTamamlanan "${auditTitle}" çalışmamıza ilişkin bulguları içeren taslak denetim raporumuz mutabakat ve değerlendirme sürecine açılmıştır.\n\nRapor bulgularına ilişkin aksiyon planlarınızı ve mutabakat/itiraz durumlarınızı sisteme girmenizi rica ederiz.\n\nBilgi ve gereğini rica ederiz.\n${ORG.departmentName}`,
                };
            }
            if (type === 'FINAL_REPORT') {
                return {
                    subject: `${codePrefix}${auditTitle} - Kesinleşmiş Denetim Raporu`,
                    content: `Sayın İlgili Yöneticiler,\n\n"${auditTitle}" çalışmamızın nihai raporu yayınlanmıştır.\nBulgulara ilişkin periyodik aksiyon takip süreci resmi olarak başlamıştır.\n\nBilgi edinilmesini rica ederiz.\n${ORG.departmentName}`,
                };
            }
            return { subject: '', content: '' };
        },
        [auditDetails, staffList],
    );

    const [formData, setFormData] = useState({
        id: initialData?.id || undefined,
        type: initialData?.type || defaultType,
        subject: initialData?.subject || '',
        content: initialData?.content || '',
        status: initialData?.status || 'Gönderildi',
    });

    React.useEffect(() => {
        if (isOpen) {
            if (initialData) {
                setFormData({
                    id: initialData.id,
                    type: initialData.type || 'OPENING_SCOPE_LETTER',
                    subject: initialData.subject || '',
                    content: initialData.content || '',
                    status: initialData.status || 'Gönderildi',
                });
            } else {
                const defaults = buildDefaultsForType(defaultType);
                setFormData({
                    id: undefined,
                    type: defaultType,
                    subject: defaults.subject,
                    content: defaults.content,
                    status: 'Gönderildi',
                });
            }
        }
    }, [isOpen, initialData, defaultType, buildDefaultsForType]);

    const handleTypeChange = (type: string) => {
        const defaults = buildDefaultsForType(type);
        setFormData((prev) => ({
            ...prev,
            type,
            subject: defaults.subject,
            content: defaults.content,
        }));
    };

    const handleDownloadOfficialPdf = async () => {
        setExportingPdf(true);
        try {
            if (formData.type === 'ASSIGNMENT_LETTER') {
                await exportAssignmentLetterPDF(auditDetails, staffList);
            } else {
                await exportOpeningScopeLetterPDF(auditDetails, staffList);
            }
        } finally {
            setExportingPdf(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            await onSubmit(formData);
            onClose();
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const isOfficialPdfType =
        formData.type === 'ASSIGNMENT_LETTER' ||
        formData.type === 'OPENING_SCOPE_LETTER' ||
        formData.type === 'NOTIFICATION';

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Resmi Yazı / Bildirim Oluştur"
            size="lg"
            footer={
                <div className="flex flex-wrap justify-between items-center gap-3 w-full">
                    <div>
                        {isOfficialPdfType && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                isLoading={exportingPdf}
                                leftIcon={<Download size={15} />}
                                onClick={handleDownloadOfficialPdf}
                            >
                                {formData.type === 'ASSIGNMENT_LETTER'
                                    ? 'Görevlendirme Yazısı (PDF)'
                                    : 'Başlangıç & Kapsam Mektubu (PDF)'}
                            </Button>
                        )}
                    </div>
                    <div className="flex gap-3">
                        <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
                            İptal
                        </Button>
                        <Button type="submit" form="composeLetterForm" isLoading={loading}>
                            Gönder & Kaydet
                        </Button>
                    </div>
                </div>
            }
        >
            <form id="composeLetterForm" onSubmit={handleSubmit} className="space-y-5">
                <div className="bg-emerald-50/70 p-3 rounded-lg border border-emerald-200/80 flex items-start gap-3">
                    <AlertCircle className="text-primary shrink-0 mt-0.5" size={18} />
                    <p className="text-xs text-slate-700 leading-relaxed">
                        <strong>Denetim Görevlendirme Yazısı</strong> görevli müfettişlere iç yetkilendirme, <strong>Denetim Başlangıç ve Kapsam Mektubu</strong> ise denetlenen birime resmi bildirim olarak üretilir ve iletişim günlüğüne kaydedilir.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="form-group md:col-span-2">
                        <CustomSelect
                            label="Resmi Belge / İletişim Türü"
                            value={formData.type}
                            onChange={(val) => handleTypeChange(val as string)}
                            options={[
                                { value: 'ASSIGNMENT_LETTER', label: 'Denetim Görevlendirme Yazısı (Müfettişlere)' },
                                { value: 'OPENING_SCOPE_LETTER', label: 'Denetim Başlangıç ve Kapsam Mektubu (Denetlenen Birime)' },
                                { value: 'DRAFT_REPORT', label: 'Taslak Rapor Tebliği' },
                                { value: 'FINAL_REPORT', label: 'Kesinleşmiş Rapor Bildirimi' },
                                { value: 'OTHER', label: 'Diğer Kurumsal Yazışmalar' },
                            ]}
                        />
                    </div>
                </div>

                <FormInput
                    label="Konu Başlığı"
                    required
                    placeholder="Yazışma konusu..."
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                />

                <FormTextarea
                    label="İçerik (Resmi Yazı / Bildirim Metni)"
                    required
                    rows={12}
                    placeholder="Resmi yazı metni..."
                    value={formData.content}
                    onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                />

                <div className="form-group">
                    <CustomSelect
                        label="Durum"
                        value={formData.status}
                        onChange={(val) => setFormData({ ...formData, status: val as string })}
                        options={[
                            { value: 'Taslak', label: 'Taslağa Kaydet (Gönderme)' },
                            { value: 'Gönderildi', label: 'Gönderildi Olarak İşaretle' },
                        ]}
                    />
                </div>
            </form>
        </Modal>
    );
}

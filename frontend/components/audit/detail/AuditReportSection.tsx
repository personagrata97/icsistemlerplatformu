'use client';

import React from 'react';
import { FileText, Eye, Download, FileType, PenTool, Upload } from 'lucide-react';
import Button from '@/components/ui/Button';
import Tooltip from '@/components/ui/Tooltip';
import SectionHeader from '@/components/ui/SectionHeader';
import { extractDownloadFileName } from '@/lib/export-utils';

interface AuditReportSectionProps {
    status: string;
    auditData: any;
    onGeneratePDF: () => void;
    onGenerateWord: () => void;
    onShowUploadFinalModal: () => void;
}

const AuditReportSection: React.FC<AuditReportSectionProps> = ({
    status,
    auditData,
    onGeneratePDF,
    onGenerateWord,
    onShowUploadFinalModal
}) => {
    const reportableStatuses = ['Tamamlandı', 'Raporlanıyor', 'Raporlandı', 'Gözden Geçirme', 'CAE Onayı Bekliyor', 'Onaylandı'];
    if (!reportableStatuses.includes(status)) return null;

    const handleFinalReportAction = async (mode: 'view' | 'download') => {
        try {
            let parsed: any = auditData.finalReport;
            if (typeof parsed === 'string') {
                try { parsed = JSON.parse(parsed); } catch {}
            }
            const fileUrl = parsed?.url || parsed?.path || '';
            const fallbackName = parsed?.fileName || 'İmzalı Rapor.pdf';
            const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
            const apiOrigin = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/api(\/v1)?\/?$/, '');
            const isAbsolute = /^https?:\/\//i.test(fileUrl);
            const targetUrl = isAbsolute
                ? fileUrl
                : `${apiOrigin}${fileUrl.startsWith('/') ? '' : '/'}${fileUrl}`;
            const isTrustedOrigin = !isAbsolute || targetUrl.startsWith(apiOrigin) || (typeof window !== 'undefined' && targetUrl.startsWith(window.location.origin));
            const res = await fetch(targetUrl, { headers: token && isTrustedOrigin ? { Authorization: `Bearer ${token}` } : {} });
            if (!res.ok) throw new Error('Rapor dosyasına erişilemedi.');
            const fileName = extractDownloadFileName(res.headers.get('content-disposition'), fallbackName);
            const blob = await res.blob();
            const blobUrl = window.URL.createObjectURL(blob);
            if (mode === 'view') {
                window.open(blobUrl, '_blank', 'noopener,noreferrer');
            } else {
                const a = document.createElement('a');
                a.href = blobUrl;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            }
        } catch (err) {
            console.error('Final report action error:', err);
        }
    };

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <SectionHeader title="Denetim Raporu" icon={FileText} />
            <div className="p-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* PDF Report */}
                    <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
                        <div className="flex items-center gap-2 mb-3">
                            <FileText size={18} className="text-red-500" />
                            <span className="font-semibold text-sm text-gray-800">PDF Rapor</span>
                        </div>
                        <div className="flex gap-2">
                            <Tooltip content="Raporu önizle">
                                <Button variant="ghost" size="sm" className="text-gray-600 hover:text-primary hover:bg-primary/5" onClick={onGeneratePDF}>
                                    <Eye size={16} /> İncele
                                </Button>
                            </Tooltip>
                            <Tooltip content="Raporu indir">
                                <Button variant="ghost" size="sm" className="flex-1 text-gray-600 hover:text-primary hover:bg-primary/5" onClick={onGeneratePDF}>
                                    <Download size={14} /> İndir
                                </Button>
                            </Tooltip>
                        </div>
                    </div>

                    {/* Word Report */}
                    <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
                        <div className="flex items-center gap-2 mb-3">
                            <FileType size={18} className="text-blue-500" />
                            <span className="font-semibold text-sm text-gray-800">Word Rapor</span>
                        </div>
                        <div className="flex gap-2">
                            <Tooltip content="Word formatında rapor oluştur ve indir">
                                <Button variant="ghost" size="sm" className="flex-1 text-gray-600 hover:text-primary hover:bg-primary/5" onClick={onGenerateWord}>
                                    <Download size={14} /> Oluştur & İndir
                                </Button>
                            </Tooltip>
                        </div>
                    </div>

                    {/* Signed Report */}
                    <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
                        <div className="flex items-center gap-2 mb-3">
                            <PenTool size={18} className="text-gray-500" />
                            <span className="font-semibold text-sm text-gray-800">İmzalı Rapor</span>
                        </div>
                        {auditData.finalReport ? (
                            <>
                                <p className="text-xs text-gray-500 mb-2 truncate">
                                    {(() => {
                                        try {
                                            return typeof auditData.finalReport === 'string'
                                                ? JSON.parse(auditData.finalReport).fileName
                                                : auditData.finalReport.fileName;
                                        } catch (e) {
                                            return typeof auditData.finalReport === 'string' ? auditData.finalReport : 'Dosya';
                                        }
                                    })()}
                                </p>
                                <div className="flex gap-2">
                                    <Button variant="secondary" size="sm" className="flex-1" leftIcon={<Eye size={16} />} onClick={() => handleFinalReportAction('view')}>
                                        İncele
                                    </Button>
                                    <Button variant="secondary" size="sm" className="flex-1" leftIcon={<Download size={14} />} onClick={() => handleFinalReportAction('download')}>
                                        İndir
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <>
                                <p className="text-xs text-gray-500 mb-2">Henüz yüklenmedi</p>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    className="w-full"
                                    onClick={onShowUploadFinalModal}
                                    leftIcon={<Upload size={14} />}
                                >
                                    Yükle
                                </Button>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AuditReportSection;

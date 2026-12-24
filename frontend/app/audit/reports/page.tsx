'use client';
import { dosyaIndir } from '@/lib/dosya-indir';
import { useState, useEffect } from 'react';
import { FileText, CheckCircle, AlertTriangle, FileBarChart, Shield, Activity, Layers } from 'lucide-react';
import { useRouter } from 'next/navigation';
import StatCard from '@/components/ui/StatCard';
import { auditApi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import ReportGenerationModal from '@/components/audit/ReportGenerationModal';
import DataTable from '@/components/ui/DataTable';
import TableActions from '@/components/ui/TableActions';
import Button from '@/components/ui/Button';
import PageToolbar from '@/components/ui/PageToolbar';
import PartialCopyModal from '@/components/audit/PartialCopyModal';
import { getUserErrorMessage } from '@/lib/error-utils';
import useListe from '@/hooks/useListe';

interface ReportStats {
    totalAudits: number;
    completedAudits: number;
    openFindings: number;
    closedFindings: number;
    criticalFindings: number;
    avgDuration: number;
}

function ReportsPageContent() {
    const router = useRouter();
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState<ReportStats>({
        totalAudits: 0,
        completedAudits: 0,
        openFindings: 0,
        closedFindings: 0,
        criticalFindings: 0,
        avgDuration: 0
    });
    const [generatedReports, setGeneratedReports] = useState<any[]>([]);
    const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
    const [isPartialModalOpen, setIsPartialModalOpen] = useState(false);

    const REPORT_TYPE_LABELS: Record<string, string> = {
        'Faaliyet Raporu': 'Faaliyet Raporu',
        'activity': 'Faaliyet Raporu',
        'annual-activity': 'Yıllık Faaliyet Raporu',
        'Denetim Komitesi Sunumu': 'Denetim Komitesi Sunumu',
        'Yönetim Kurulu Raporu': 'Yönetim Kurulu Raporu',
        'board': 'Yönetim Kurulu Raporu',
        'Bulgu Özeti': 'Bulgu Özeti Raporu',
        'finding-summary': 'Bulgu Özeti Raporu',
        'Bulgu Yaşlandırma': 'Bulgu Yaşlandırma Raporu',
        'finding-aging': 'Bulgu Yaşlandırma Raporu',
        'Risk Matrisi': 'Denetim Evreni Risk Matrisi',
        'risk-assessment': 'Risk Değerlendirme Raporu',
        'risk-matrix': 'Risk Matrisi',
        'Denetim Planı İlerleme': 'Plan İlerleme Raporu',
        'plan-progress': 'Plan İlerleme Raporu',
        'audit_docx': 'Denetim Raporu (Word)',
    };

    /** Veritabanındaki İngilizce rapor başlığını Türkçeye çevirir ve çift 'Raporu' kelimesini engeller */
    const translateTitle = (title: string): string => {
        let translated = title;
        for (const [eng, tr] of Object.entries(REPORT_TYPE_LABELS)) {
            if (title.toLowerCase().startsWith(eng.toLowerCase())) {
                translated = title.replace(new RegExp(`^${eng.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), tr);
                break;
            }
        }
        // "Raporu Raporu" tekrarını temizle
        return translated.replace(/Raporu\s+Raporu/gi, 'Raporu');
    };

    const liste = useListe(generatedReports, {
        ara: { rapor: r => translateTitle(r.title ?? ''), raporTuru: r => REPORT_TYPE_LABELS[r.type] || r.type, hazirlayan: r => r.generatedBy },
        suzgec: { raporTuru: { deger: r => REPORT_TYPE_LABELS[r.type] || r.type }, donem: { deger: r => r.period } },
        yenile: () => loadData(),
    });

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [reports, statsData] = await Promise.all([
                auditApi.getGeneratedReports({ page: 1, pageSize: 1000 }),
                auditApi.getExecutiveStats()
            ]);

            const items = reports?.items || (Array.isArray(reports) ? reports : []);
            setGeneratedReports(items);

            setStats({
                totalAudits: statsData.totalAudits || 0,
                completedAudits: statsData.completedAudits || 0,
                openFindings: statsData.openFindings || 0,
                closedFindings: (statsData.totalFindings || 0) - (statsData.openFindings || 0),
                criticalFindings: statsData.criticalFindings || 0,
                avgDuration: statsData.avgDuration || 0
            });

        } catch (error) {
            console.error('Rapor verisi yükleme hatası:', error);
            showToast(getUserErrorMessage(error, 'Veriler yüklenirken hata oluştu'), 'error');
            setGeneratedReports([]);
        } finally {
            setLoading(false);
        }
    };

    const handleDownloadReport = async (id: string, fileName: string) => {
        try {
            showToast('Rapor indiriliyor...', 'info');
            const blob = await auditApi.downloadReport(id);
            dosyaIndir(blob, fileName);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İndirme başarısız'), 'error');
        }
    };

    return (
        <div className="space-y-6">
            {/* Stats Cards - Dashboard Style */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-2">
                <StatCard
                    title="Toplam Denetim"
                    value={stats.totalAudits}
                    icon={<FileBarChart size={20} />}
                    onClick={() => router.push('/audit')}
                />
                <StatCard
                    title="Tamamlanan"
                    value={stats.completedAudits}
                    tone="success"
                    icon={<CheckCircle size={20} />}
                    subtext={`%${stats.totalAudits > 0 ? Math.round((stats.completedAudits / stats.totalAudits) * 100) : 0} Tamamlanma`}
                    onClick={() => router.push('/audit')}
                />
                <StatCard
                    title="Açık Bulgu"
                    value={stats.openFindings}
                    tone="warning"
                    icon={<AlertTriangle size={20} />}
                    onClick={() => router.push('/audit/findings')}
                />
                <StatCard
                    title="Kapalı Bulgu"
                    value={stats.closedFindings}
                    tone="success"
                    icon={<Shield size={20} />}
                    onClick={() => router.push('/audit/findings')}
                />
                <StatCard
                    title="Kritik Risk"
                    value={stats.criticalFindings}
                    risk="Kritik"
                    icon={<Activity size={20} />}
                    onClick={() => router.push('/audit/findings')}
                />

                <StatCard
                    title="Ortalama Süre"
                    value={`${stats.avgDuration || 0} Gün`}
                    icon={<Activity size={20} />}
                />
            </div>

            {/* Standardized Toolbar */}
            <PageToolbar
                cubuk={liste.cubuk}
                showAddButton={true}
                onAddClick={() => setIsGenerateModalOpen(true)}
                addButtonText="Yeni Rapor"
                rightActions={
                    <div className="flex gap-2">
                        <Button variant="secondary" leftIcon={<Layers size={18} />} onClick={() => setIsPartialModalOpen(true)}>
                            Kısmi Nüsha
                        </Button>
                        <Button variant="secondary" leftIcon={<FileBarChart size={18} />} onClick={() => {
                            setIsGenerateModalOpen(true);
                        }}>Faaliyet Raporu</Button>
                    </div>
                }
            />

            {/* Generated Reports History Table - Standardized */}
            <DataTable
                data={liste.satirlar}
                columns={[
                    {
                        key: 'title',
                        header: 'Rapor Adı',
                        render: (item: any) => {
                            const isWord = item.type === 'audit_docx' || String(item.type || '').includes('Word') || String(item.filePath || '').toLowerCase().endsWith('.docx');
                            return (
                                <div className="flex items-center gap-3">
                                    <div className={`p-2 rounded-lg shrink-0 ${isWord ? 'bg-blue-50 text-blue-600' : 'bg-red-50 text-red-600'}`}>
                                        <FileText size={18} />
                                    </div>
                                    <span className="font-medium text-slate-900">{translateTitle(item.title)}</span>
                                </div>
                            );
                        }
                    },
                    {
                        key: 'type',
                        header: 'Tür',
                        sortable: true,
                        render: (item: any) => (
                            <span className="bg-slate-100 text-slate-700 py-1 px-2.5 rounded text-xs font-medium border border-slate-200">
                                {REPORT_TYPE_LABELS[item.type] || item.type}
                            </span>
                        )
                    },
                    {
                        key: 'period',
                        header: 'Dönem',
                        sortable: true,
                        render: (item: any) => <span className="tabular-nums text-slate-600">{item.period}</span>
                    },
                    {
                        key: 'generatedBy',
                        header: 'Hazırlayan',
                        type: 'user'
                    },
                    {
                        key: 'generatedAt',
                        header: 'Tarih',
                        type: 'datetime',
                        sortable: true
                    },
                    {
                        key: 'actions',
                        header: 'İşlemler',
                        width: '60px',
                        align: 'right',
                        render: (item: any) => (
                            <TableActions
                                items={[
                                    {
                                        islem: 'indir',
                                        onClick: () => {
                                            const isWord = item.type === 'audit_docx' || String(item.type || '').includes('Word') || String(item.filePath || '').toLowerCase().endsWith('.docx');
                                            const fallbackExt = isWord ? 'docx' : 'pdf';
                                            return handleDownloadReport(
                                                item.id,
                                                item.downloadFileName || `${item.title || 'Denetim Raporu'}.${fallbackExt}`
                                            );
                                        }
                                    }
                                ]}
                            />
                        )
                    }
                ]}
                loading={loading}
                rowKey="id"
                paginated={true}
                emptyIcon={FileText}
                emptyTitle="Rapor yok"
                {...liste.tablo}
            />

            <ReportGenerationModal
                isOpen={isGenerateModalOpen}
                onClose={() => setIsGenerateModalOpen(false)}
                onGenerate={loadData}
            />
            <PartialCopyModal
                isOpen={isPartialModalOpen}
                onClose={() => setIsPartialModalOpen(false)}
            />
        </div>
    );
}

export default function ReportsPage() {
    return (
        <ReportsPageContent />
    );
}

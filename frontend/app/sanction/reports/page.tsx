'use client';
import { formatDate } from '@/lib/format-utils';
import PageHeader from '@/components/ui/PageHeader';
import RequireRole from '@/components/auth/RequireRole';


import PageToolbar from '@/components/ui/PageToolbar';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import Button from '@/components/ui/Button';
import StatusBadge from '@/components/ui/StatusBadge';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { Download, FileText, Calendar, User } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useToast } from '@/components/Toast';
import { sanctionApi } from '@/lib/sanction-api';
import { exportCorporateSummaryReportToPdf } from '@/lib/pdf-export';
import { getUserErrorMessage } from '@/lib/error-utils';

function SanctionReportsPageContent() {
    const { showToast } = useToast();
    const [searchTerm, setSearchTerm] = useState('');
    const [typeFilter, setTypeFilter] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [reports, setReports] = useState<any[]>([]);

    const loadData = async () => {
        setLoading(true);
        try {
            const data = await sanctionApi.getReports();
            setReports(Array.isArray(data) ? data : []);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Raporlar yüklenemedi'), 'error');
            setReports([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const filteredReports = reports.filter(r => {
        const ad = String(r.ad || r.title || '');
        const tur = String(r.tur || r.kategori || r.type || '');
        if (typeFilter.length > 0 && !typeFilter.some(f => tur.toLocaleLowerCase('tr-TR').includes(f.toLocaleLowerCase('tr-TR')))) return false;
        if (searchTerm && !ad.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR'))) return false;
        return true;
    });

    const handleRefresh = async () => {
        await loadData();
        showToast('Rapor listesi tazelendi.', 'success');
    };

    return (
        <div className="space-y-6">
            <PageHeader title="Yaptırım Raporları" subtitle="MASAK bildirim belgeleri, eşleşme istatistikleri ve dönemsel yaptırım uyum raporları" />
            <PageToolbar
                searchPlaceholder="Rapor adı ile ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={handleRefresh}
                filters={
                    <DataFilterPanel
                        data={reports}
                        label="Filtrele"
                        onClear={() => {
                            setTypeFilter([]);
                            setSearchTerm('');
                        }}
                        fields={[
                            {
                                id: 'tur',
                                label: 'Rapor Türü',
                                placeholder: 'Tüm Rapor Türleri',
                                accessor: (r: any) => r.tur || r.kategori || r.type || '',
                                value: typeFilter,
                                onChange: setTypeFilter,
                                baseOptions: [
                                    { value: 'MASAK UYUM', label: 'MASAK Uyum Raporları' },
                                    { value: 'İSTATİSTİK', label: 'İstatistik Raporları' },
                                    { value: 'YAPTIRIM', label: 'Yaptırım Özeti' },
                                ]
                            }
                        ]}
                    />
                }
            />

            <DataTable
                loading={loading}
                columns={[
                    {
                        key: 'ad',
                        header: 'Rapor Adı',
                        sortable: true,
                        render: (item: any) => (
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-emerald-50 text-emerald-700 rounded-lg shrink-0">
                                    <FileText size={18}/>
                                </div>
                                <span className="font-bold text-gray-900">{item.ad || item.title || 'Yaptırım Raporu'}</span>
                            </div>
                        )
                    },
                    {
                        key: 'tur',
                        header: 'Rapor Türü',
                        width: '180px',
                        render: (item: any) => (
                            <StatusBadge value={item.tur || item.type || 'MASAK UYUM'} type="status" />
                        )
                    },
                    {
                        key: 'tarih',
                        header: 'Tarih',
                        width: '140px',
                        render: (item: any) => (
                            <div className="flex items-center gap-1.5 text-xs text-gray-500 tabular-nums">
                                <Calendar size={13} className="text-gray-400" />
                                <DateDisplay date={item.tarih || item.period || item.generatedAt} />
                            </div>
                        )
                    },
                    {
                        key: 'olusturan',
                        header: 'Oluşturan',
                        width: '160px',
                        render: (item: any) => (
                            <div className="flex items-center gap-1.5 text-xs text-gray-700 font-medium">
                                <User size={14} className="text-gray-400" />
                                <span>{item.olusturan || item.generatedBy || 'Uyum Birimi'}</span>
                            </div>
                        )
                    },
                    {
                        key: 'act',
                        header: 'İndir',
                        width: '110px',
                        align: 'center',
                        render: (item: any) => {
                            const reportTitle = item.ad || item.title || 'Yaptırım ve Uyum Raporu';
                            const reportType = item.tur || item.type || 'MASAK UYUM';
                            const reportDate = item.tarih || item.period || (item.generatedAt ? String(item.generatedAt).slice(0, 10) : formatDate(new Date()));
                            const reportAuthor = item.olusturan || item.generatedBy || 'Uyum Birimi';
                            return (
                                <Button size="sm" variant="secondary" leftIcon={<Download size={14} />} onClick={async () => {
                                    await exportCorporateSummaryReportToPdf({
                                        code: item.code || item.id || 'YPT-2026',
                                        title: reportTitle,
                                        unit: 'İç Kontrol ve Uyum Müdürlüğü / Uyum Birimi',
                                        departmentName: 'İç Kontrol ve Uyum Müdürlüğü',
                                        subDepartmentName: 'Uyum Birimi',
                                        date: reportDate,
                                        status: item.status || 'ONAYLANDI',
                                        author: reportAuthor,
                                        summary: `${reportTitle} (${reportType}) kapsamında gerçekleştirilen tarama, eşleşme ve inceleme sonuçları kurumsal standartlara uygun olarak raporlanmıştır.`,
                                        moduleName: 'Yaptırım ve Uyum Raporu',
                                    });
                                    showToast(`${reportTitle} PDF olarak indirildi.`, 'success');
                                }}>
                                    PDF
                                </Button>
                            );
                        }
                    }
                ]}
                data={filteredReports}
                rowKey="id"
                searchTerm={searchTerm}
                hasActiveFilters={Boolean(searchTerm.trim() || typeFilter.length > 0)}
                onClearFilters={() => { setTypeFilter([]); setSearchTerm(''); }}
                paginated
                itemsPerPage={10}
            />
        </div>
    );
}


export default function SanctionReportsPage() {
    return (
        <RequireRole allowedRoles={['UYUM_GOREVLISI', 'UYUM_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <SanctionReportsPageContent />
        </RequireRole>
    );
}

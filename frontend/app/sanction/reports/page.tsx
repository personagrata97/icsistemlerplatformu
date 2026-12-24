'use client';
import { formatDate } from '@/lib/format-utils';


import PageToolbar from '@/components/ui/PageToolbar';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import Button from '@/components/ui/Button';
import StatusBadge from '@/components/ui/StatusBadge';
import { Download, FileText, Calendar, User } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useToast } from '@/components/Toast';
import { sanctionApi } from '@/lib/sanction-api';
import { exportCorporateSummaryReportToPdf } from '@/lib/pdf-export';
import { getUserErrorMessage } from '@/lib/error-utils';
import useListe from '@/hooks/useListe';

function SanctionReportsPageContent() {
    const { showToast } = useToast();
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

    const liste = useListe(reports, {
        ara: { rapor: r => r.ad || r.title },
        suzgec: { raporTuru: { deger: r => r.tur || r.kategori || r.type } },
        yenile: () => loadData(),
    });


    return (
        <div className="space-y-6">
            <PageToolbar cubuk={liste.cubuk} />

            <DataTable
                data={liste.satirlar}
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
                                <span className="font-bold text-slate-900">{item.ad || item.title || 'Yaptırım Raporu'}</span>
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
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                                <DateDisplay date={item.tarih || item.period || item.generatedAt} />
                            </div>
                        )
                    },
                    {
                        key: 'olusturan',
                        header: 'Oluşturan',
                        width: '160px',
                        render: (item: any) => (
                            <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                                <User size={14} className="text-slate-400" />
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
                                        summary: `${reportTitle} (${reportType}): tarama, eşleşme ve inceleme sonuçları.`,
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
                rowKey="id"
                paginated
                itemsPerPage={10}
                {...liste.tablo}
            />
        </div>
    );
}


export default function SanctionReportsPage() {
    return (
        <SanctionReportsPageContent />
    );
}

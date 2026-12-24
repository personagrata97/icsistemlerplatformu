'use client';
import { useState, useEffect } from 'react';

export const dynamic = 'force-dynamic';
import { Shield, AlertTriangle, CheckCircle, Users } from 'lucide-react';
import { auditApi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import CodeBadge from '@/components/ui/CodeBadge';
import LoadingState from '@/components/ui/LoadingState';
import StatCard from '@/components/ui/StatCard';
import TableActions from '@/components/ui/TableActions';
import { useRouter } from 'next/navigation';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import { getUserErrorMessage } from '@/lib/error-utils';
import useListe from '@/hooks/useListe';
import { RISK_DUZEYLERI, secenekler } from '@/lib/alanlar';

function EthicsReportsPageContent() {
    const router = useRouter();
    const { showToast } = useToast();
    const [stats, setStats] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [bildirimler, setBildirimler] = useState<any[]>([]);
    const liste = useListe(bildirimler, {
        ara: { kayitNo: r => r.recordNo, kategori: r => r.type },
        suzgec: { oncelik: { deger: r => r.priority, secenekler: secenekler(RISK_DUZEYLERI) }, durum: { deger: r => r.status } },
        yenile: () => loadData(),
    });
    const [sortColumn, setSortColumn] = useState('');
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [data, kayitlar] = await Promise.all([auditApi.getEthicsStats(), auditApi.getEthicsReports({ page: 1, pageSize: 1000 })]);
            setStats(data);
            setBildirimler(kayitlar.items);
        } catch (error) {
            console.error('Etik rapor istatistikleri yükleme hatası:', error);
            setStats({
                totalReports: 0,
                openReports: 0,
                investigating: 0,
                closedReports: 0,
                categoryStats: [],
                priorityStats: { critical: 0, high: 0, medium: 0, low: 0 },
                recentReports: []
            });
            showToast(getUserErrorMessage(error, 'Rapor verileri yüklenirken hata oluştu'), 'error');
        } finally {
            setLoading(false);
        }
    };

    if (loading) return <LoadingState message="İstatistikler yükleniyor..." />;


    return (
        <div className="space-y-6">
            {/* Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Bildirim"
                    value={stats?.totalReports || 0}
                    icon={Shield}
                    {...liste.kart('durum', [])}
                />
                <StatCard
                    title="Açık Vakalar"
                    value={stats?.openReports || 0}
                    icon={AlertTriangle}
                    tone="warning"
                    {...liste.kart('durum', ['Yeni'])}
                />
                <StatCard
                    title="İncelenen Vakalar"
                    value={stats?.investigating || 0}
                    icon={Users}
                    {...liste.kart('durum', ['İnceleniyor'])}
                />
                <StatCard
                    title="Kapatılan Vakalar"
                    value={stats?.closedReports || 0}
                    icon={CheckCircle}
                    tone="success"
                    {...liste.kart('durum', ['Sonuçlandı', 'Kapatıldı'])}
                />
            </div>

            <PageToolbar cubuk={liste.cubuk} />

            <DataTable
                data={liste.satirlar}
                columns={[
                    {
                        key: 'id',
                        header: 'Kayıt No',
                        align: 'left',
                        render: (item: any) => <CodeBadge code={item.recordNo || '-'}/>
                    },
                    {
                        key: 'type',
                        header: 'Kategori / Konu',
                        align: 'left',
                        sortable: true,
                        render: (item: any) => item.type || item.title || '-'
                    },
                    {
                        key: 'priority',
                        header: 'Öncelik',
                        align: 'left',
                        sortable: true,
                        type: 'risk'
                    },
                    {
                        key: 'status',
                        header: 'Durum',
                        align: 'left',
                        sortable: true,
                        type: 'status'
                    },
                    {
                        key: 'actions',
                        header: 'İşlemler',
                        align: 'center',
                        render: (item: any) => (
                            <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                                <TableActions items={[{ islem: 'incele', onClick: () => router.push(`/audit/ethics?id=${item.id}`) }]} />
                            </div>
                        )
                    }
                ]}
                className="border-none"
                rowKey="id"
                paginated
                itemsPerPage={10}
                {...liste.tablo}
            />
        </div>
    );
}

export default function EthicsReportsPage() {
    return (
        <EthicsReportsPageContent />
    );
}

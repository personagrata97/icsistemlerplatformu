'use client';
import React, { useState, useEffect } from 'react';
import { AlertTriangle, TrendingUp, Download, RefreshCw } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import LoadingState from '@/components/ui/LoadingState';
import Button from '@/components/ui/Button';
import { API_BASE_URL } from '@/lib/config';
import { useToast } from '@/components/Toast';

export default function ExecutiveRiskCockpit() {
    const { showToast } = useToast();
    const [riskData, setRiskData] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const response = await apiClient.getRiskSummary('BAZ');
            setRiskData(response.ozet || []);
        } catch (error: any) {
            console.error('Risk verisi çekilemedi:', error);
            showToast(error?.message || 'Risk paneli verileri yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleExportBddk = async (type: 'lyo' | 'npl') => {
        try {
            const token = typeof window !== 'undefined' ? (localStorage.getItem('access_token') || localStorage.getItem('token')) : null;
            const response = await fetch(`${API_BASE_URL}/risk/bddk-export/${type}`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            if (!response.ok) {
                const err = await response.json().catch(() => ({}));
                throw new Error(err.message || `Rapor alınamadı (HTTP ${response.status})`);
            }
            const data = await response.json();
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const typeLabel = type === 'lyo' ? 'Likidite (LYO)' : 'Takipteki Alacak (TGA)';
            a.download = `BDDK ${typeLabel} Raporu - ${new Date().toISOString().split('T')[0]}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
            showToast(`${type.toUpperCase()} uyum raporu indirildi.`, 'success');
        } catch (error: any) {
            showToast(error?.message || 'Rapor üretilirken hata oluştu.', 'error');
        }
    };

    if (loading) return <LoadingState message="Risk Paneli Hazırlanıyor..." />;

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h3 className="text-xl font-bold text-gray-900">Yönetim Kurulu Risk Özeti</h3>
                    <p className="text-sm text-gray-500">Erken Uyarı Raporu ve BDDK Uyum Cetvelleri</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => handleExportBddk('lyo')}>
                        <span className="flex items-center gap-2">
                            <Download size={16} />
                            LYO Raporu
                        </span>
                    </Button>
                    <Button variant="secondary" onClick={() => handleExportBddk('npl')}>
                        <span className="flex items-center gap-2">
                            <Download size={16} />
                            TGA Raporu
                        </span>
                    </Button>
                    <Button variant="outline" onClick={loadData}>
                        <span className="flex items-center gap-2">
                            <RefreshCw size={16} />
                            Yenile
                        </span>
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
                {riskData.map((kpi, idx) => {
                    let bgColor = 'bg-green-50 border-green-200';
                    let textColor = 'text-green-800';
                    let iconColor = 'text-green-600';
                    
                    if (kpi.risk_seviyesi === 'RED') {
                        bgColor = 'bg-red-50 border-red-200';
                        textColor = 'text-red-800';
                        iconColor = 'text-red-600';
                    } else if (kpi.risk_seviyesi === 'YELLOW') {
                        bgColor = 'bg-yellow-50 border-yellow-200';
                        textColor = 'text-yellow-800';
                        iconColor = 'text-yellow-600';
                    }

                    return (
                        <div key={idx} className={`p-4 border rounded-xl flex items-center justify-between ${bgColor}`}>
                            <div className="flex items-center gap-4">
                                <div className={`p-3 bg-white rounded-full shadow-sm ${iconColor}`}>
                                    {kpi.risk_seviyesi === 'RED' ? <AlertTriangle className="w-6 h-6" /> : <TrendingUp className="w-6 h-6" />}
                                </div>
                                <div>
                                    <h4 className={`font-semibold ${textColor}`}>{kpi.kpi_kodu.replace(/_/g, ' ')}</h4>
                                    <p className={`text-sm ${textColor} opacity-80`}>
                                        Güncel Değer: <span className="font-bold">{Number(kpi.deger).toFixed(2)}</span> 
                                        {kpi.detay?.bddk_mesaji ? ` - ${kpi.detay.bddk_mesaji}` : ''}
                                    </p>
                                </div>
                            </div>
                            <div>
                                <span className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider bg-white shadow-sm ${textColor}`}>
                                    {kpi.risk_seviyesi === 'RED' ? 'KRİTİK İHLAL' : kpi.risk_seviyesi === 'YELLOW' ? 'YAKIN İZLEME' : 'SAĞLIKLI'}
                                </span>
                            </div>
                        </div>
                    );
                })}
                
                {riskData.length === 0 && (
                    <div className="text-center p-8 bg-gray-50 rounded-xl text-gray-500">
                        Henüz veri bulunmuyor. Senaryoları çalıştırın.
                    </div>
                )}
            </div>
        </div>
    );
}

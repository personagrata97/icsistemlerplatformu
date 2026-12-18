'use client';

import React, { useState, useEffect } from 'react';
import { ShieldAlert, X, Edit3, Info, Check } from 'lucide-react';
import FormInput from '@/components/ui/FormInput';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Tooltip from '@/components/ui/Tooltip';
import MoneyText from '@/components/ui/MoneyText';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import DataTable from '@/components/ui/DataTable';
import { apiClient } from '@/lib/api-client';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';

interface RiskLimit {
    id: string;
    kpi_kodu: string;
    esik_deger: number;
    karsilastirma: string;
    seviye: string;
    kpi?: {
        aciklama: string;
        birim: string;
    };
}

interface RiskLimitsModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

export default function RiskLimitsModal({ isOpen, onClose, onSuccess }: RiskLimitsModalProps) {
    const { showToast } = useToast();
    const [limits, setLimits] = useState<RiskLimit[]>([]);
    const [loading, setLoading] = useState(false);
    const [savingId, setSavingId] = useState<string | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [newValue, setNewValue] = useState<string>('');

    useEffect(() => {
        if (isOpen) {
            loadLimits();
        }
    }, [isOpen]);

    const loadLimits = async () => {
        setLoading(true);
        try {
            const data: any = await apiClient.getLimits();
            const list = Array.isArray(data) ? data : (data?.data || data?.items || []);
            setLimits(list);
        } catch (error) {
            console.error('Limitler yüklenemedi:', error);
            showToast(getUserErrorMessage(error, 'Risk limitleri yüklenirken hata oluştu.'), 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleEdit = (limit: RiskLimit) => {
        setEditingId(limit.id);
        setNewValue(String(limit.esik_deger));
    };

    const handleSave = async (id: string) => {
        const val = parseFloat(newValue);
        if (isNaN(val)) {
            showToast('Lütfen geçerli bir sayı giriniz.', 'error');
            return;
        }

        setSavingId(id);
        try {
            await apiClient.updateLimit(id, val);
            showToast('Risk eşik değeri başarıyla güncellendi.', 'success');
            setEditingId(null);
            loadLimits();
            onSuccess();
        } catch (error) {
            console.error('Limit güncellenemedi:', error);
            showToast(getUserErrorMessage(error, 'Eşik değeri güncellenirken hata oluştu.'), 'error');
        } finally {
            setSavingId(null);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            size="xl"
            title={
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-amber-100 text-amber-600 rounded-lg">
                        <ShieldAlert className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">Risk İştahı ve Limit Yönetimi</h2>
                        <p className="text-xs text-gray-500 font-normal">Şirket içi risk limit eşik değerleri düzenleme paneli</p>
                    </div>
                </div>
            }
            footer={
                <ModalFooter onCancel={onClose} cancelText="Kapat" />
            }
        >
            <div className="space-y-4">
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex gap-3 text-xs text-amber-900">
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <div>
                        <p className="font-bold mb-1">Risk İştahı Eşik Belirleme Kriteri</p>
                        <p>Şirketin kendi risk limitleri (risk iştahı), yasal BDDK limitlerinden daha muhafazakar (daha güvenli seviyelerde) belirlenmelidir. Bu sayede yasal limit aşımı gerçekleşmeden önce uyarı (yakın izleme) mekanizmaları devreye girer.</p>
                    </div>
                </div>

                <DataTable
                    rowKey="id"
                    data={limits}
                    loading={loading}
                    paginated={false}
                    emptyTitle="Risk Limiti Bulunamadı"
                    emptyDescription="Henüz tanımlı risk iştahı eşik değeri bulunmuyor."
                    columns={[
                        {
                            key: 'kpi_kodu',
                            header: 'Gösterge (KPI)',
                            sortable: true,
                            render: (limit: RiskLimit) => (
                                <div>
                                    <div className="font-bold text-slate-900">{limit.kpi?.aciklama || limit.kpi_kodu}</div>
                                    <div className="text-[10px] tabular-nums text-slate-400 font-bold uppercase mt-0.5">{limit.kpi_kodu}</div>
                                </div>
                            )
                        },
                        {
                            key: 'seviye',
                            header: 'Seviye',
                            align: 'center' as const,
                            render: (limit: RiskLimit) => (
                                <Badge
                                    variant={limit.seviye === 'RED' || limit.seviye === 'KRITIK' ? 'danger' : 'warning'}
                                    size="sm"
                                >
                                    {limit.seviye === 'RED' || limit.seviye === 'KRITIK' ? 'Kritik / Kırmızı' : 'Yakın İzleme / Sarı'}
                                </Badge>
                            )
                        },
                        {
                            key: 'karsilastirma',
                            header: 'Kriter',
                            align: 'center' as const,
                            render: (limit: RiskLimit) => (
                                <span className="tabular-nums text-xs text-slate-500">
                                    {limit.karsilastirma === 'GT' ? 'Büyüktür (>)' : limit.karsilastirma === 'LT' ? 'Küçüktür (<)' : 'Eşittir (=)'}
                                </span>
                            )
                        },
                        {
                            key: 'esik_deger',
                            header: 'Eşik Değeri',
                            align: 'right' as const,
                            render: (limit: RiskLimit) => (
                                editingId === limit.id ? (
                                    <div className="flex items-center justify-end gap-1.5">
                                        <div className="w-24">
                                            <FormInput
                                                type="text"
                                                value={newValue}
                                                onChange={(e) => setNewValue(e.target.value)}
                                                inputClassName="px-2 py-1 text-sm text-right font-black"
                                            />
                                        </div>
                                        <span className="text-slate-400 font-normal text-xs">
                                            {limit.kpi?.birim === 'YUZDE' ? '%' : limit.kpi?.birim === 'TUTAR' ? '₺' : limit.kpi?.birim === 'ORAN' ? 'Oran' : limit.kpi?.birim}
                                        </span>
                                    </div>
                                ) : (
                                    <span className="font-bold text-slate-800">
                                        {limit.kpi?.birim === 'TUTAR' ? (
                                            <MoneyText value={limit.esik_deger} />
                                        ) : (
                                            <>{limit.kpi?.birim === 'YUZDE' ? '%' : ''} {Number(limit.esik_deger).toFixed(2)} {limit.kpi?.birim === 'ORAN' ? 'Oran' : ''}</>
                                        )}
                                    </span>
                                )
                            )
                        },
                        {
                            key: 'actions',
                            header: 'İşlem',
                            align: 'center' as const,
                            width: '120px',
                            render: (limit: RiskLimit) => (
                                editingId === limit.id ? (
                                    <div className="flex items-center justify-center gap-1">
                                        <Tooltip content="Kaydet">
                                            <Button
                                                variant="success"
                                                size="sm"
                                                onClick={() => handleSave(limit.id)}
                                                disabled={savingId === limit.id}
                                                className="!px-2 !h-7"
                                                aria-label="Kaydet"
                                            >
                                                <Check size={14} />
                                            </Button>
                                        </Tooltip>
                                        <Tooltip content="Vazgeç">
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                onClick={() => setEditingId(null)}
                                                className="!px-2 !h-7"
                                                aria-label="Vazgeç"
                                            >
                                                <X size={14} />
                                            </Button>
                                        </Tooltip>
                                    </div>
                                ) : (
                                    <Tooltip content="Düzenle">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handleEdit(limit)}
                                            className="!px-2.5 !h-7 mx-auto"
                                            aria-label="Düzenle"
                                        >
                                            <Edit3 size={14} />
                                        </Button>
                                    </Tooltip>
                                )
                            )
                        }
                    ]}
                />
            </div>
        </Modal>
    );
}

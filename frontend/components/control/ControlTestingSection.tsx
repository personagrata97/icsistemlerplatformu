'use client';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';

import React, { useState, useEffect, useCallback } from 'react';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import Button from '@/components/ui/Button';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import Modal from '@/components/ui/Modal';
import CustomSelect from '@/components/ui/CustomSelect';
import LoadingState from '@/components/ui/LoadingState';
import { ShieldCheck, CheckCircle2, Clock, Plus, Eye } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { controlApi } from '@/lib/control-api';

export default function ControlTestingSection() {
    const { showToast } = useToast();
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [selectedTest, setSelectedTest] = useState<any>(null);

    const [testsList, setTestsList] = useState<any[]>([]);
    const [controlsList, setControlsList] = useState<any[]>([]);

    const [newTest, setNewTest] = useState({
        controlId: '',
        period: `${new Date().getFullYear()}-Q${Math.ceil((new Date().getMonth() + 1) / 3)}`,
        testMethod: 'Örneklem',
        sampleSize: '25',
        result: 'ETKIN' as 'ETKIN' | 'KISMEN_ETKIN' | 'ETKIN_DEGIL',
        deviationCount: '0',
        description: '',
    });

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [testsRes, invRes] = await Promise.all([
                controlApi.getTests(undefined, { page: 1, pageSize: 500 }).catch(() => ({ items: [] })),
                controlApi.getInventory({ page: 1, pageSize: 500 }).catch(() => ({ items: [] })),
            ]);
            const tItems = Array.isArray(testsRes) ? testsRes : (testsRes?.items || []);
            const cItems = Array.isArray(invRes) ? invRes : (invRes?.items || []);
            setTestsList(tItems);
            setControlsList(cItems);
            if (cItems.length > 0 && !newTest.controlId) {
                setNewTest((prev) => ({ ...prev, controlId: prev.controlId || cItems[0].id }));
            }
        } catch (err: any) {
            showToast(err?.message || 'Kontrol testleri yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleSaveTest = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTest.controlId) {
            showToast('Lütfen test edilecek kontrol noktasını seçiniz.', 'warning');
            return;
        }
        setSaving(true);
        try {
            const res = await controlApi.createTest({
                controlId: newTest.controlId,
                period: newTest.period,
                testMethod: newTest.testMethod,
                sampleSize: Number(newTest.sampleSize) || 25,
                testerName: user?.displayName || user?.username || 'İç Kontrol Uzmanı',
                result: newTest.result,
                deviationCount: Number(newTest.deviationCount) || 0,
                description: newTest.description.trim() || undefined,
            });
            setIsAddModalOpen(false);
            setNewTest((prev) => ({ ...prev, deviationCount: '0', description: '' }));
            if (res?.autoDeficiency) {
                showToast(`Test kaydedildi ve otomatik kontrol eksikliği (${res.autoDeficiency.code}) oluşturuldu.`, 'warning');
            } else {
                showToast('Kontrol testi veritabanına başarıyla kaydedildi.', 'success');
            }
            await loadData();
        } catch (err: any) {
            showToast(err?.message || 'Kontrol testi kaydedilemedi.', 'error');
        } finally {
            setSaving(false);
        }
    };

    const resultLabel = (r: string) => {
        if (r === 'ETKIN' || r === 'Etkin') return 'Etkin';
        if (r === 'KISMEN_ETKIN' || r === 'Kısmen Etkin') return 'Kısmen Etkin';
        return 'Etkin Değil';
    };

    const filteredTests = testsList.filter((t) => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (!q) return true;
        return (
            String(t.control?.title || '').toLocaleLowerCase('tr-TR').includes(q) ||
            String(t.control?.code || '').toLocaleLowerCase('tr-TR').includes(q) ||
            String(t.period || '').toLocaleLowerCase('tr-TR').includes(q) ||
            String(t.testerName || '').toLocaleLowerCase('tr-TR').includes(q)
        );
    });

    const effectiveCount = testsList.filter((t) => t.result === 'ETKIN' || t.result === 'Etkin').length;
    const partialCount = testsList.filter((t) => t.result === 'KISMEN_ETKIN' || t.result === 'Kısmen Etkin').length;
    const ineffectiveCount = testsList.filter((t) => t.result === 'ETKIN_DEGIL' || t.result === 'Etkin Değil').length;

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard title="Toplam Saha Testi" value={testsList.length} icon={ShieldCheck} color="blue" />
                <StatCard title="Etkin Test Sonuçları" value={effectiveCount} icon={CheckCircle2} color="emerald" />
                <StatCard title="Kısmen Etkin" value={partialCount} icon={Clock} color="amber" />
                <StatCard title="Etkin Değil (Eksiklik Üreten)" value={ineffectiveCount} icon={ShieldCheck} color="purple" />
            </div>

            <PageToolbar
                searchPlaceholder="Kontrol adı, kodu, dönem veya kontrolör ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadData}
                rightActions={
                    <Button
                        variant="primary"
                        leftIcon={<Plus size={18} />}
                        onClick={() => setIsAddModalOpen(true)}
                    >
                        Yeni Kontrol Testi Kaydet
                    </Button>
                }
            />

            {loading ? (
                <LoadingState message="Kontrol testleri veritabanından yükleniyor..." />
            ) : (
                <DataTable
                    columns={[
                        { key: 'code', header: 'Kontrol Kodu', width: '140px', render: (item: any) => <CodeBadge code={item.control?.code || item.id.slice(0, 8)} /> },
                        { key: 'control', header: 'Kontrol Tanımı & Birim', sortable: true, render: (item: any) => (
                            <div>
                                <div className="font-bold text-slate-900 text-xs">{item.control?.title || 'Kontrol Testi'}</div>
                                <div className="text-[11px] text-slate-500 font-medium">Birim: {item.control?.department || '-'} • Dönem: {item.period} • Yöntem: {item.testMethod}</div>
                            </div>
                        ) },
                        { key: 'testerName', header: 'Yürüten Kontrolör', width: '170px', render: (item: any) => <span className="text-xs font-semibold text-slate-700">{item.testerName || '-'}</span> },
                        { key: 'result', header: 'Test Sonucu', width: '140px', render: (item: any) => <StatusBadge value={resultLabel(item.result)} type="status" /> },
                        { key: 'testDate', header: 'Test Tarihi', type: 'date', width: '130px' },
                        { key: 'actions', header: 'İncele', width: '100px', render: (item: any) => (
                            <Button variant="secondary" size="sm" leftIcon={<Eye size={14} />} onClick={() => setSelectedTest(item)}>
                                Detay
                            </Button>
                        ) }
                    ]}
                    data={filteredTests}
                    searchTerm={searchTerm}
                    onClearFilters={() => setSearchTerm('')}
                    rowKey="id"
                />
            )}

            <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Yeni Kontrol Testi Kaydet" size="lg">
                <form onSubmit={handleSaveTest} className="space-y-4">
                    <CustomSelect
                        label="Test Edilen Kontrol Noktası *"
                        value={newTest.controlId}
                        onChange={(val) => setNewTest({ ...newTest, controlId: val as string })}
                        options={controlsList.map((c) => ({
                            value: c.id,
                            label: `${c.kod || c.code || '-'} — ${c.ad || c.title || 'Kontrol'}`,
                        }))}
                        showSearch
                    />
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <FormInput
                            label="Dönem"
                            required
                            value={newTest.period}
                            onChange={(e) => setNewTest({ ...newTest, period: e.target.value })}
                        />
                        <CustomSelect
                            label="Test Yöntemi"
                            value={newTest.testMethod}
                            onChange={(val) => setNewTest({ ...newTest, testMethod: val as string })}
                            options={[
                                { value: 'Örneklem', label: 'Örneklem' },
                                { value: 'Tam Sayım', label: 'Tam Sayım' },
                                { value: 'Gözlem', label: 'Gözlem' },
                                { value: 'Mülakat', label: 'Mülakat' },
                                { value: 'Otomatik', label: 'Otomatik Log' },
                            ]}
                        />
                        <FormInput
                            label="Örneklem Adedi"
                            type="number"
                            value={newTest.sampleSize}
                            onChange={(e) => setNewTest({ ...newTest, sampleSize: e.target.value })}
                        />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <CustomSelect
                            label="Test Sonucu *"
                            value={newTest.result}
                            onChange={(val) => setNewTest({ ...newTest, result: val as any })}
                            options={[
                                { value: 'ETKIN', label: 'Etkin' },
                                { value: 'KISMEN_ETKIN', label: 'Kısmen Etkin (Otomatik Eksiklik Oluşturur)' },
                                { value: 'ETKIN_DEGIL', label: 'Etkin Değil (Otomatik Eksiklik Oluşturur)' },
                            ]}
                        />
                        <FormInput
                            label="Sapma Sayısı"
                            type="number"
                            value={newTest.deviationCount}
                            onChange={(e) => setNewTest({ ...newTest, deviationCount: e.target.value })}
                        />
                    </div>
                    <FormTextarea
                        label="Test Bulguları ve Değerlendirme Notu"
                        rows={3}
                        value={newTest.description}
                        onChange={(e) => setNewTest({ ...newTest, description: e.target.value })}
                        placeholder="Test kapsamı, gözlemlenen sapmalar ve kontrol etkinliği notlarını giriniz..."
                    />
                    <div className="flex justify-end gap-2 pt-3 border-t">
                        <Button variant="secondary" type="button" onClick={() => setIsAddModalOpen(false)}>İptal</Button>
                        <Button variant="primary" type="submit" disabled={saving}>
                            {saving ? 'Kaydediliyor...' : 'Testi Kaydet'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {selectedTest && (
                <Modal isOpen={!!selectedTest} onClose={() => setSelectedTest(null)} title={`Kontrol Testi Detayı — ${selectedTest.control?.code || ''}`} size="md">
                    <div className="space-y-3 text-xs">
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                            <div className="font-bold text-slate-900 text-sm">{selectedTest.control?.title || 'Kontrol Testi'}</div>
                            <div className="text-slate-600">Birim: <strong>{selectedTest.control?.department || '-'}</strong> • Dönem: <strong>{selectedTest.period}</strong></div>
                            <div className="text-slate-600">Yöntem: <strong>{selectedTest.testMethod}</strong> • Örneklem: <strong>{selectedTest.sampleSize || 0}</strong> • Sapma: <strong>{selectedTest.deviationCount || 0}</strong></div>
                            <div className="pt-1">Sonuç: <StatusBadge value={resultLabel(selectedTest.result)} type="status" /></div>
                        </div>
                        <div className="p-3 bg-white border border-slate-200 rounded-xl">
                            <div className="font-bold text-slate-800 mb-1">Değerlendirme Notu</div>
                            <p className="text-slate-600 whitespace-pre-wrap">{selectedTest.description || 'Açıklama girilmemiş.'}</p>
                        </div>
                        <div className="flex justify-end pt-2 border-t">
                            <Button variant="secondary" onClick={() => setSelectedTest(null)}>Kapat</Button>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}

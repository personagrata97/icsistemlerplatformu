'use client';
import RequireRole from '@/components/auth/RequireRole';
import PageHeader from '@/components/ui/PageHeader';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import React, { useState, useEffect, useCallback } from 'react';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import CustomSelect from '@/components/ui/CustomSelect';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import TableActions from '@/components/ui/TableActions';
import LoadingState from '@/components/ui/LoadingState';
import { BookOpen, Award, Users, Plus, Eye, Calendar, CheckCircle2 } from 'lucide-react';
import { useToast } from '@/components/Toast';
import PageTabs from '@/components/shared/PageTabs';
import { controlApi } from '@/lib/control-api';
import useUrlTab from '@/hooks/useUrlTab';

interface TrainingRow {
    id: string;
    code: string;
    ad: string;
    egitmen: string;
    hedefKitle: string;
    sure: number;
    tarih: string;
    katilimciAd: string;
    durum: string;
    icerik: string;
}

interface PersonnelRow {
    id: string;
    ad: string;
    unvan: string;
    birim: string;
    toplamSaat: number;
    tamamlanan: number;
    sertifika: number;
    hedef: number;
}

function ControlTrainingPageContent() {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [targetFilter, setTargetFilter] = useState<string[]>([]);
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [activeTab, setActiveTab] = useUrlTab(['catalog', 'personnel'] as const, 'catalog');
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [selectedTraining, setSelectedTraining] = useState<TrainingRow | null>(null);
    const [selectedPerson, setSelectedPerson] = useState<PersonnelRow | null>(null);

    const [staffList, setStaffList] = useState<any[]>([]);
    const [trainingList, setTrainingList] = useState<TrainingRow[]>([]);
    const [personnelTraining, setPersonnelTraining] = useState<PersonnelRow[]>([]);

    const [selectedUserId, setSelectedUserId] = useState('');
    const [newTitle, setNewTitle] = useState('');
    const [newProvider, setNewProvider] = useState('');
    const [newHours, setNewHours] = useState('8');
    const [newDate, setNewDate] = useState(new Date().toISOString().split('T')[0]);
    const [newSummary, setNewSummary] = useState('');

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const raw = await controlApi.getStaff();
            const list = Array.isArray(raw) ? raw : ((raw as any)?.items || []);
            setStaffList(list);
            if (list.length > 0 && !selectedUserId) {
                setSelectedUserId(list[0].id);
            }

            const trainings: TrainingRow[] = [];
            const persons: PersonnelRow[] = [];

            list.forEach((u: any) => {
                const userTrainings = Array.isArray(u.trainings) ? u.trainings : [];
                let totalHrs = 0;
                userTrainings.forEach((tr: any, idx: number) => {
                    const hrs = Number(tr.hours || tr.cpeHours || 0);
                    totalHrs += hrs;
                    trainings.push({
                        id: tr.id || `${u.id}-tr-${idx}`,
                        code: `EGT-${String(trainings.length + 1).padStart(3, '0')}`,
                        ad: tr.name || tr.title || 'Mesleki Eğitim',
                        egitmen: tr.provider || tr.institution || 'Kurum İçi Eğitim',
                        hedefKitle: u.department || 'İç Kontrol ve Uyum Müdürlüğü',
                        sure: hrs,
                        tarih: tr.date || tr.completionDate || tr.created_at || new Date().toISOString(),
                        katilimciAd: u.displayName || u.name || u.username || '-',
                        durum: tr.status || 'TAMAMLANDI',
                        icerik: tr.notes || tr.description || 'Mesleki gelişim ve eğitim kaydı.',
                    });
                });

                let certCount = 0;
                if (Array.isArray(u.certifications)) certCount = u.certifications.length;
                else if (typeof u.certifications === 'string' && u.certifications.trim()) {
                    try {
                        const parsed = JSON.parse(u.certifications);
                        if (Array.isArray(parsed)) certCount = parsed.length;
                    } catch {
                        certCount = u.certifications.split(',').filter(Boolean).length;
                    }
                }

                persons.push({
                    id: u.id,
                    ad: u.displayName || u.name || u.username || '-',
                    unvan: u.title || 'Uzman',
                    birim: u.department || 'İç Kontrol ve Uyum Müdürlüğü',
                    toplamSaat: totalHrs,
                    tamamlanan: userTrainings.length,
                    sertifika: certCount,
                    hedef: 40,
                });
            });

            setTrainingList(trainings);
            setPersonnelTraining(persons);
        } catch (err: any) {
            showToast(err?.message || 'Eğitim verileri yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast, selectedUserId]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleSaveTraining = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedUserId || !newTitle.trim()) {
            showToast('Lütfen personel ve eğitim adını giriniz.', 'warning');
            return;
        }
        setSaving(true);
        try {
            await controlApi.addStaffTraining(selectedUserId, {
                name: newTitle.trim(),
                provider: newProvider.trim() || 'İç Kontrol ve Uyum Müdürlüğü',
                hours: Number(newHours) || 8,
                startDate: newDate,
                endDate: newDate,
                description: newSummary.trim() || undefined,
            });
            setIsAddModalOpen(false);
            setNewTitle('');
            setNewProvider('');
            setNewHours('8');
            setNewSummary('');
            showToast('Eğitim kaydı veritabanına kaydedildi.', 'success');
            await loadData();
        } catch (err: any) {
            showToast(err?.message || 'Eğitim kaydı eklenemedi.', 'error');
        } finally {
            setSaving(false);
        }
    };

    const filteredTraining = trainingList.filter((t) => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        const matchesSearch = !q ||
            t.ad.toLocaleLowerCase('tr-TR').includes(q) ||
            t.code.toLocaleLowerCase('tr-TR').includes(q) ||
            t.egitmen.toLocaleLowerCase('tr-TR').includes(q) ||
            t.katilimciAd.toLocaleLowerCase('tr-TR').includes(q);
        const matchesTarget = targetFilter.length === 0 || targetFilter.includes(t.hedefKitle);
        const matchesStatus = statusFilter.length === 0 || statusFilter.includes(t.durum);
        return matchesSearch && matchesTarget && matchesStatus;
    });

    const filteredPersonnel = personnelTraining.filter((p) => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        return !q || p.ad.toLocaleLowerCase('tr-TR').includes(q) || p.birim.toLocaleLowerCase('tr-TR').includes(q);
    });

    const totalHours = personnelTraining.reduce((s, p) => s + p.toplamSaat, 0);
    const totalCertified = personnelTraining.filter((p) => p.sertifika > 0).length;

    return (
        <div className="space-y-6">
            <PageHeader title="Eğitim & Gelişim Takibi" subtitle="İç kontrol personeli mesleki eğitim kayıtları ve gelişim saati takibi" />
            <PageTabs sekmeler="kontrolEkibi" />
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard title="Toplam Eğitim Kaydı" value={trainingList.length} icon={BookOpen} color="blue" />
                <StatCard title="Toplam Eğitim Saati" value={`${totalHours} Saat`} icon={CheckCircle2} color="emerald" />
                <StatCard title="İzlenen Personel" value={personnelTraining.length} icon={Calendar} color="amber" />
                <StatCard title="Sertifikalı Personel" value={totalCertified} icon={Award} color="purple" />
            </div>

            <SegmentedTabs
                tabs={[
                    { id: 'catalog', label: 'Eğitim Kayıtları', icon: BookOpen },
                    { id: 'personnel', label: 'Kişi Bazlı Eğitim Takibi', icon: Users }
                ]}
                activeTab={activeTab}
                onChange={(id) => setActiveTab(id as 'catalog' | 'personnel')}
            />

            <PageToolbar
                searchPlaceholder={activeTab === 'catalog' ? 'Eğitim adı, katılımcı veya kurum ile ara...' : 'Personel adı ile ara...'}
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadData}
                filters={activeTab === 'catalog' ? (
                    <DataFilterPanel
                        data={trainingList}
                        onClear={() => { setTargetFilter([]); setStatusFilter([]); setSearchTerm(''); }}
                        fields={[
                            { id: 'hedefKitle', label: 'Birim', accessor: 'hedefKitle', value: targetFilter, onChange: setTargetFilter },
                            { id: 'durum', label: 'Durum', accessor: 'durum', value: statusFilter, onChange: setStatusFilter },
                        ]}
                    />
                ) : undefined}
                rightActions={
                    <Button variant="primary" leftIcon={<Plus size={18} />} onClick={() => setIsAddModalOpen(true)}>
                        Yeni Eğitim Kaydet
                    </Button>
                }
            />

            {loading ? (
                <LoadingState message="Eğitim kayıtları yükleniyor..." />
            ) : activeTab === 'catalog' ? (
                <DataTable
                    columns={[
                        { key: 'code', header: 'Eğitim Kodu', width: '130px', render: (item: TrainingRow) => <CodeBadge code={item.code}/> },
                        { key: 'ad', header: 'Eğitim Tanımı & Sağlayıcı', sortable: true, render: (item: TrainingRow) => (
                            <div>
                                <div className="font-bold text-slate-900">{item.ad}</div>
                                <div className="text-xs text-slate-500 font-medium">{item.egitmen}</div>
                            </div>
                        ) },
                        { key: 'katilimciAd', header: 'Katılımcı', width: '170px', render: (item: TrainingRow) => <span className="text-xs font-semibold text-slate-700">{item.katilimciAd}</span> },
                        { key: 'sure', header: 'Süre (Saat)', width: '100px', render: (item: TrainingRow) => <span className="tabular-nums text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">{item.sure} Saat</span> },
                        { key: 'durum', header: 'Durum', width: '140px', render: (item: TrainingRow) => <StatusBadge value={item.durum} type="status" /> },
                        { key: 'tarih', header: 'Tarih', type: 'date', width: '130px' },
                        { key: 'actions', header: 'İşlem', width: '90px', align: 'right', render: (item: TrainingRow) => (
                            <TableActions items={[{ label: 'Detay Görüntüle', icon: Eye, onClick: () => setSelectedTraining(item) }]} />
                        ) }
                    ]}
                    data={filteredTraining}
                    searchTerm={searchTerm}
                    hasActiveFilters={targetFilter.length > 0 || statusFilter.length > 0}
                    onClearFilters={() => { setTargetFilter([]); setStatusFilter([]); setSearchTerm(''); }}
                    rowKey="id"
                    paginated
                    itemsPerPage={10}
                />
            ) : (
                <DataTable
                    columns={[
                        { key: 'ad', header: 'Personel', sortable: true, render: (item: PersonnelRow) => (
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white text-xs font-bold shrink-0">
                                    {item.ad.split(' ').map((n) => n[0]).join('').slice(0, 2).toLocaleUpperCase('tr-TR')}
                                </div>
                                <div>
                                    <div className="font-bold text-slate-900 text-xs">{item.ad}</div>
                                    <div className="text-[11px] text-slate-500">{item.unvan} • {item.birim}</div>
                                </div>
                            </div>
                        ) },
                        { key: 'toplamSaat', header: 'Toplam Eğitim', width: '150px', sortable: true, render: (item: PersonnelRow) => (
                            <div className="space-y-1">
                                <span className="tabular-nums text-xs font-bold text-slate-800">{item.toplamSaat}s / {item.hedef}s</span>
                                <div className="w-full bg-slate-100 rounded-full h-1.5">
                                    <div className={`h-1.5 rounded-full transition-all ${(item.toplamSaat / item.hedef) >= 0.8 ? 'bg-emerald-500' : (item.toplamSaat / item.hedef) >= 0.5 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${Math.min((item.toplamSaat / item.hedef) * 100, 100)}%` }}/>
                                </div>
                            </div>
                        ) },
                        { key: 'tamamlanan', header: 'Eğitim Adedi', width: '110px', render: (item: PersonnelRow) => <span className="tabular-nums text-xs font-bold text-slate-700">{item.tamamlanan}</span> },
                        { key: 'sertifika', header: 'Sertifika', width: '110px', render: (item: PersonnelRow) => <span className="tabular-nums text-xs font-bold text-indigo-700">{item.sertifika} Adet</span> },
                        { key: 'actions', header: 'İncele', width: '90px', render: (item: PersonnelRow) => (
                            <Button variant="secondary" size="sm" leftIcon={<Eye size={14} />} onClick={() => setSelectedPerson(item)}>Detay</Button>
                        ) }
                    ]}
                    data={filteredPersonnel}
                    searchTerm={searchTerm}
                    onClearFilters={() => setSearchTerm('')}
                    rowKey="id"
                    paginated
                    itemsPerPage={10}
                />
            )}

            <Modal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                title="Yeni Mesleki Eğitim Kaydı Ekle"
                size="lg"
                footer={
                    <ModalFooter
                        onCancel={() => setIsAddModalOpen(false)}
                        submitType="submit"
                        submitForm="control-training-form"
                        submitText={saving ? 'Kaydediliyor...' : 'Eğitimi Kaydet'}
                        loading={saving}
                    />
                }
            >
                <form id="control-training-form" onSubmit={handleSaveTraining} className="space-y-4">
                    <CustomSelect
                        label="Katılımcı Personel"
                        options={staffList.map((u) => ({ value: u.id, label: `${u.displayName || u.username} (${u.department || '-'})` }))}
                        value={selectedUserId}
                        onChange={(val) => setSelectedUserId(val as string)}
                    />
                    <FormInput label="Eğitim Adı" required placeholder="Örn: İç Kontrol Test Metodolojisi Eğitimi" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <FormInput label="Eğitim Kurumu / Eğitmen" value={newProvider} onChange={(e) => setNewProvider(e.target.value)} />
                        <FormInput label="Eğitim Saati" type="number" min="1" value={newHours} onChange={(e) => setNewHours(e.target.value)} />
                        <FormInput label="Eğitim Tarihi" type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} />
                    </div>
                    <FormTextarea label="İçerik Özeti / Notlar" rows={3} value={newSummary} onChange={(e) => setNewSummary(e.target.value)} />
                </form>
            </Modal>

            <Modal
                isOpen={!!selectedTraining}
                onClose={() => setSelectedTraining(null)}
                title={selectedTraining ? `Eğitim Detayı - ${selectedTraining.code}` : ''}
                size="md"
                footer={<ModalFooter onCancel={() => setSelectedTraining(null)} cancelText="Kapat" />}
            >
                {selectedTraining && (
                    <div className="space-y-3 text-xs">
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                            <div className="font-bold text-sm text-slate-900">{selectedTraining.ad}</div>
                            <div className="text-slate-600">Eğitmen/Kurum: {selectedTraining.egitmen}</div>
                            <div className="text-slate-600">Katılımcı: {selectedTraining.katilimciAd} • Süre: {selectedTraining.sure} Saat</div>
                        </div>
                        <p className="text-slate-700 leading-relaxed">{selectedTraining.icerik}</p>
                    </div>
                )}
            </Modal>

            <Modal
                isOpen={!!selectedPerson}
                onClose={() => setSelectedPerson(null)}
                title={selectedPerson ? `Eğitim Özeti - ${selectedPerson.ad}` : ''}
                size="md"
                footer={<ModalFooter onCancel={() => setSelectedPerson(null)} cancelText="Kapat" />}
            >
                {selectedPerson && (
                    <DetailMetaGrid
                        columns={2}
                        items={[
                            { label: 'Ünvan', value: selectedPerson.unvan },
                            { label: 'Birim', value: selectedPerson.birim },
                            { label: 'Toplam Eğitim', value: `${selectedPerson.toplamSaat} Saat` },
                            { label: 'Sertifika', value: `${selectedPerson.sertifika} Adet` },
                        ]}
                    />
                )}
            </Modal>
        </div>
    );
}

export default function ControlTrainingPage() {
    return (
        <RequireRole allowedRoles={['DENETCI', 'KONTROL_YONETICISI', 'COMPLIANCE_ADMIN', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlTrainingPageContent />
        </RequireRole>
    );
}

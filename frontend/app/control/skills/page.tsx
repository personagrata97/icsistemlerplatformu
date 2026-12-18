'use client';
import UnitBadge from '@/components/ui/UnitBadge';
import PageHeader from '@/components/ui/PageHeader';
import FormTextarea from '@/components/ui/FormTextarea';
import RequireRole from '@/components/auth/RequireRole';
import React, { useState, useEffect, useCallback } from 'react';
import DataTable from '@/components/ui/DataTable';
import StatCard from '@/components/ui/StatCard';
import PageToolbar from '@/components/ui/PageToolbar';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import TableActions from '@/components/ui/TableActions';
import RatingStars from '@/components/ui/RatingStars';
import CustomSelect from '@/components/ui/CustomSelect';
import LoadingState from '@/components/ui/LoadingState';
import { Award, Users, TrendingUp, Edit2 } from 'lucide-react';
import { useToast } from '@/components/Toast';
import ControlStaffTabs from '@/components/control/ControlStaffTabs';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import PersonCell from '@/components/ui/PersonCell';
import { controlApi } from '@/lib/control-api';

interface SkillRatings {
    coso_framework: number;
    risk_control: number;
    testing_methodology: number;
    data_analysis: number;
    reporting: number;
}

const DEFAULT_SKILLS: SkillRatings = {
    coso_framework: 2,
    risk_control: 2,
    testing_methodology: 2,
    data_analysis: 2,
    reporting: 2,
};

const SKILL_LABELS: Record<keyof SkillRatings, { label: string; shortLabel: string; desc: string }> = {
    coso_framework: { label: 'Kurumsal İç Kontrol Çerçevesi', shortLabel: 'İç Kontrol Çerçevesi', desc: 'İç kontrol bileşenleri, kontrol ortamı, risk değerlendirme ve kontrol faaliyetleri yetkinliği' },
    risk_control: { label: 'Risk & Kontrol Güvence', shortLabel: 'Risk & Kontrol', desc: 'Operasyonel risk yönetimi, kontrol noktası tasarımı ve etkinlik değerlendirme' },
    testing_methodology: { label: 'Kontrol Testi Metodolojisi', shortLabel: 'Test Metodolojisi', desc: 'Tasarım ve işletim etkinliği testi, süreç adımı izleme prosedürleri, örneklem büyüklüğü belirleme' },
    data_analysis: { label: 'Veri Analitiği & Otomasyon', shortLabel: 'Veri Analitiği', desc: 'SQL, Python, Excel analitik araçları ve süreç otomasyonu yetkinliği' },
    reporting: { label: 'Raporlama & Mevzuat Uyumu', shortLabel: 'Raporlama', desc: 'BDDK raporlama gereksinimleri, dönem raporu hazırlama ve üst yönetim sunumu' },
};

const SKILL_LEVELS = [
    { value: 0, label: 'Yok / Başlangıç' },
    { value: 1, label: 'Temel Düzey' },
    { value: 2, label: 'Orta Düzey' },
    { value: 3, label: 'İleri Düzey' },
    { value: 4, label: 'Uzman Düzey' },
];

interface StaffSkill {
    id: string;
    code: string;
    ad: string;
    unvan: string;
    birim: string;
    skills: SkillRatings;
    ortPuan: number;
    sonGuncelleme: string;
    notes?: string;
}

function parseSkills(raw: any): SkillRatings {
    try {
        const obj = typeof raw === 'string' ? JSON.parse(raw) : (raw && typeof raw === 'object' ? raw : {});
        return {
            coso_framework: Number(obj.coso_framework ?? DEFAULT_SKILLS.coso_framework),
            risk_control: Number(obj.risk_control ?? DEFAULT_SKILLS.risk_control),
            testing_methodology: Number(obj.testing_methodology ?? DEFAULT_SKILLS.testing_methodology),
            data_analysis: Number(obj.data_analysis ?? DEFAULT_SKILLS.data_analysis),
            reporting: Number(obj.reporting ?? DEFAULT_SKILLS.reporting),
        };
    } catch {
        return { ...DEFAULT_SKILLS };
    }
}

function ControlSkillsPageContent() {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [titleFilter, setTitleFilter] = useState<string[]>([]);
    const [selectedStaff, setSelectedStaff] = useState<StaffSkill | null>(null);
    const [modalSkills, setModalSkills] = useState<SkillRatings>({ ...DEFAULT_SKILLS });
    const [originalSkills, setOriginalSkills] = useState<SkillRatings>({ ...DEFAULT_SKILLS });
    const [justifications, setJustifications] = useState<Record<string, string>>({});
    const [staffList, setStaffList] = useState<StaffSkill[]>([]);

    const loadStaff = useCallback(async () => {
        setLoading(true);
        try {
            const raw = await controlApi.getStaff();
            const list = Array.isArray(raw) ? raw : ((raw as any)?.items || []);
            const mapped: StaffSkill[] = list.map((u: any) => {
                const sk = parseSkills(u.skills);
                const avg = Number((Object.values(sk).reduce((a, b) => a + b, 0) / 5).toFixed(1));
                return {
                    id: u.id,
                    code: u.registerNumber || u.username || '-',
                    ad: u.displayName || u.name || u.username || '-',
                    unvan: u.title || 'Uzman',
                    birim: u.department || 'İç Kontrol ve Uyum Müdürlüğü',
                    skills: sk,
                    ortPuan: avg,
                    sonGuncelleme: u.updated_at || u.created_at || new Date().toISOString(),
                    notes: u.skillNotes || '',
                };
            });
            setStaffList(mapped);
        } catch (err: any) {
            showToast(err?.message || 'Yetkinlik matrisi yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadStaff();
    }, [loadStaff]);

    const filteredStaff = staffList.filter((s) => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (q && !s.ad.toLocaleLowerCase('tr-TR').includes(q) && !s.code.toLocaleLowerCase('tr-TR').includes(q)) return false;
        if (titleFilter.length > 0 && !titleFilter.includes(s.unvan)) return false;
        return true;
    });

    const avgTeamScore = staffList.length > 0
        ? (staffList.reduce((a, b) => a + b.ortPuan, 0) / staffList.length).toFixed(1)
        : '0.0';
    const strongestSkill = staffList.length > 0
        ? Object.entries(SKILL_LABELS).reduce((best, [key]) => {
            const avg = staffList.reduce((a, b) => a + b.skills[key as keyof SkillRatings], 0) / staffList.length;
            return avg > best.avg ? { key, avg } : best;
        }, { key: '', avg: 0 })
        : { key: '', avg: 0 };

    const handleEditSkills = (staff: StaffSkill) => {
        setSelectedStaff(staff);
        setModalSkills({ ...staff.skills });
        setOriginalSkills({ ...staff.skills });
        setJustifications({});
    };

    const handleSaveSkills = async () => {
        if (!selectedStaff) return;

        const changedKeys = Object.keys(SKILL_LABELS).filter((key) =>
            (modalSkills[key as keyof SkillRatings] || 0) !== (originalSkills[key as keyof SkillRatings] || 0)
        );

        const missingJustification = changedKeys.find((key) => !(justifications[key] || '').trim());
        if (missingJustification) {
            const skillName = SKILL_LABELS[missingJustification as keyof typeof SKILL_LABELS].label;
            showToast(`${skillName} puanını değiştirdiğiniz için gerekçe girmelisiniz.`, 'warning');
            return;
        }

        setSaving(true);
        try {
            const justificationSummary = changedKeys
                .map((k) => `${SKILL_LABELS[k as keyof typeof SKILL_LABELS].shortLabel}: ${(justifications[k] || '').trim()}`)
                .join(' | ');
            await controlApi.updateStaff(selectedStaff.id, {
                skills: JSON.stringify(modalSkills),
                justification: justificationSummary,
            });
            showToast(`${selectedStaff.ad} yetkinlik değerlendirmesi veritabanına kaydedildi.`, 'success');
            setSelectedStaff(null);
            await loadStaff();
        } catch (err: any) {
            showToast(err?.message || 'Yetkinlik güncellenemedi.', 'error');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader title="Yetkinlik Matrisi & Kalite" subtitle="Personel uzmanlık alanları, kalite güvence puanları ve yetkinlik boşluk analizi" />
            <ControlStaffTabs />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard title="Değerlendirilen Personel" value={staffList.length} icon={Users} color="blue" />
                <StatCard title="Ekip Ortalama Puanı" value={`${avgTeamScore} / 4.0`} icon={TrendingUp} color="emerald" />
                <StatCard
                    title="En Güçlü Yetkinlik Alanı"
                    value={strongestSkill.key ? SKILL_LABELS[strongestSkill.key as keyof SkillRatings].shortLabel : '-'}
                    icon={Award}
                    color="purple"
                />
            </div>

            <PageToolbar
                searchPlaceholder="Personel adı veya sicil no ile ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadStaff}
                filters={
                    <DataFilterPanel
                        data={staffList}
                        onClear={() => { setTitleFilter([]); setSearchTerm(''); }}
                        fields={[
                            { id: 'unvan', label: 'Ünvan', accessor: 'unvan', value: titleFilter, onChange: setTitleFilter },
                        ]}
                    />
                }
            />

            {loading ? (
                <LoadingState message="Yetkinlik matrisi yükleniyor..." />
            ) : (
                <DataTable
                    columns={[
                        { key: 'ad', header: 'Personel', sortable: true, render: (item: StaffSkill) => <PersonCell name={item.ad} title={item.unvan}/> },
                        { key: 'birim', header: 'Birim', render: (item: StaffSkill) => <UnitBadge name={item.birim} /> },
                        { key: 'coso', header: 'İç Kontrol', width: '120px', render: (item: StaffSkill) => <RatingStars level={item.skills.coso_framework} maxLevel={4} size={14} /> },
                        { key: 'risk', header: 'Risk & Kontrol', width: '120px', render: (item: StaffSkill) => <RatingStars level={item.skills.risk_control} maxLevel={4} size={14} /> },
                        { key: 'test', header: 'Test Metodu', width: '120px', render: (item: StaffSkill) => <RatingStars level={item.skills.testing_methodology} maxLevel={4} size={14} /> },
                        { key: 'data', header: 'Veri Analitiği', width: '120px', render: (item: StaffSkill) => <RatingStars level={item.skills.data_analysis} maxLevel={4} size={14} /> },
                        { key: 'ortPuan', header: 'Ortalama', width: '100px', sortable: true, render: (item: StaffSkill) => <span className="tabular-nums text-xs font-bold bg-slate-100 text-slate-800 px-2 py-1 rounded">{item.ortPuan} / 4</span> },
                        { key: 'actions', header: 'İşlem', width: '90px', align: 'right', render: (item: StaffSkill) => (
                            <TableActions items={[{ label: 'Değerlendir', icon: Edit2, onClick: () => handleEditSkills(item) }]} />
                        ) },
                    ]}
                    data={filteredStaff}
                    searchTerm={searchTerm}
                    hasActiveFilters={titleFilter.length > 0}
                    onClearFilters={() => { setTitleFilter([]); setSearchTerm(''); }}
                    rowKey="id"
                    paginated
                    itemsPerPage={10}
                />
            )}

            <Modal
                isOpen={!!selectedStaff}
                onClose={() => setSelectedStaff(null)}
                title={selectedStaff ? `Yetkinlik Değerlendirmesi - ${selectedStaff.ad}` : ''}
                size="lg"
                footer={
                    <ModalFooter
                        onCancel={() => setSelectedStaff(null)}
                        onSubmit={handleSaveSkills}
                        submitText="Değerlendirmeyi Kaydet"
                        loading={saving}
                    />
                }
            >
                {selectedStaff && (
                    <div className="space-y-4">
                        {(Object.keys(SKILL_LABELS) as Array<keyof SkillRatings>).map((key) => {
                            const meta = SKILL_LABELS[key];
                            const changed = modalSkills[key] !== originalSkills[key];
                            return (
                                <div key={key} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div>
                                            <div className="font-bold text-xs text-slate-900">{meta.label}</div>
                                            <div className="text-[11px] text-slate-500">{meta.desc}</div>
                                        </div>
                                        <div className="w-44 shrink-0">
                                            <CustomSelect
                                                options={SKILL_LEVELS.map((l) => ({ value: String(l.value), label: `${l.value} - ${l.label}` }))}
                                                value={String(modalSkills[key])}
                                                onChange={(val) => setModalSkills((prev) => ({ ...prev, [key]: Number(val) }))}
                                            />
                                        </div>
                                    </div>
                                    {changed && (
                                        <FormTextarea
                                            label="Değişiklik Gerekçesi (Zorunlu)"
                                            rows={2}
                                            placeholder="Puan değişikliği gerekçesini yazınız..."
                                            value={justifications[key] || ''}
                                            onChange={(e) => setJustifications((prev) => ({ ...prev, [key]: e.target.value }))}
                                        />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </Modal>
        </div>
    );
}

export default function ControlSkillsPage() {
    return (
        <RequireRole allowedRoles={['CONTROL_ADMIN', 'CONTROL_MANAGER', 'CONTROL_OFFICER', 'KONTROL_YONETICISI', 'KONTROL_UZMANI', 'COMPLIANCE_ADMIN', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlSkillsPageContent />
        </RequireRole>
    );
}

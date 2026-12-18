'use client';

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import {
    Briefcase,
    GraduationCap,
    TrendingUp,
    ShieldCheck,
    Plus,
    Trash2,
    Printer,
    Save,
    User,
} from 'lucide-react';
import SectionHeader from '@/components/ui/SectionHeader';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import CustomSelect from '@/components/ui/CustomSelect';
import Checkbox from '@/components/ui/Checkbox';
import { DateDisplay } from '@/components/ui/DateDisplay';
import { useToast } from '@/components/Toast';
import { profileApi, type ProfileWorkspaceData } from '@/lib/profile-api';
import { auditApi } from '@/lib/audit-api';
import ResumeReasonModal from '@/components/shared/ResumeReasonModal';
import { getUserErrorMessage } from '@/lib/error-utils';

export function ProfileCvSecurityTab({
    workspace,
    onRefresh,
}: {
    workspace: ProfileWorkspaceData;
    onRefresh: () => Promise<void>;
}) {
    const pathname = usePathname();
    const { showToast } = useToast();
    const p = workspace.profile;

    // Self-service profil bilgileri formu
    const [profileForm, setProfileForm] = useState({
        phoneNumber: p.phoneNumber || '',
        summary: p.summary || '',
        skills: (p.skills || []).join(', '),
    });
    const [savingProfile, setSavingProfile] = useState(false);
    const [isResumeReasonOpen, setIsResumeReasonOpen] = useState(false);

    // Deneyim & Öğrenim modalları
    const [showExpModal, setShowExpModal] = useState(false);
    const [showEduModal, setShowEduModal] = useState(false);
    const [showIndModal, setShowIndModal] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const [expForm, setExpForm] = useState({
        companyName: '',
        position: '',
        department: '',
        startDate: '',
        endDate: '',
        isCurrent: false,
        description: '',
    });
    const [eduForm, setEduForm] = useState({
        schoolName: '',
        faculty: '',
        department: '',
        degree: 'Lisans',
        graduationYear: String(new Date().getFullYear()),
    });
    const [indForm, setIndForm] = useState({
        declarationType: 'Yıllık',
        year: String(new Date().getFullYear()),
        auditId: '',
        hasConflict: false,
        hasFinancialLink: false,
        hasFamilyLink: false,
        hasPreviousRole: false,
        conflictDetails: '',
    });
    const [availableAudits, setAvailableAudits] = useState<{ id: string; auditCode?: string; title: string }[]>([]);

    useEffect(() => {
        if (!showIndModal || workspace.module !== 'audit') return;
        let cancelled = false;
        auditApi.getAudits({ page: 1, pageSize: 100 })
            .then((res: any) => {
                if (cancelled) return;
                const raw = Array.isArray(res) ? res : (Array.isArray(res?.items) ? res.items : []);
                if (raw.length > 0) {
                    setAvailableAudits(raw.map((a: any) => ({ id: a.id, auditCode: a.auditCode || a.code, title: a.title })));
                } else {
                    setAvailableAudits((workspace.moduleData.tasks || []).map((t: any) => ({ id: t.id, auditCode: t.code, title: t.title })));
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setAvailableAudits((workspace.moduleData.tasks || []).map((t: any) => ({ id: t.id, auditCode: t.code, title: t.title })));
                }
            });
        return () => {
            cancelled = true;
        };
    }, [showIndModal, workspace.module, workspace.moduleData.tasks]);

    const showIndependence = workspace.module === 'audit' || workspace.module === 'control';

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingProfile(true);
        try {
            await profileApi.updateProfile({
                phoneNumber: profileForm.phoneNumber,
                summary: profileForm.summary,
                skills: profileForm.skills,
            });
            showToast('Kişisel profil bilgileriniz güncellendi.', 'success');
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Profil bilgileri güncellenemedi.'), 'error');
        } finally {
            setSavingProfile(false);
        }
    };

    const handleAddExperience = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        try {
            await profileApi.createExperience({
                companyName: expForm.companyName,
                position: expForm.position,
                department: expForm.department || undefined,
                startDate: expForm.startDate,
                endDate: expForm.isCurrent ? undefined : expForm.endDate || undefined,
                isCurrent: expForm.isCurrent,
                description: expForm.description || undefined,
            });
            showToast('İş deneyimi özgeçmişinize eklendi.', 'success');
            setShowExpModal(false);
            setExpForm({ companyName: '', position: '', department: '', startDate: '', endDate: '', isCurrent: false, description: '' });
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'İş deneyimi eklenemedi.'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDeleteExperience = async (id: string) => {
        try {
            await profileApi.deleteExperience(id);
            showToast('İş deneyimi kaydı silindi.', 'success');
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'İş deneyimi silinemedi.'), 'error');
        }
    };

    const handleAddEducation = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        try {
            await profileApi.createEducation({
                schoolName: eduForm.schoolName,
                faculty: eduForm.faculty || undefined,
                department: eduForm.department,
                degree: eduForm.degree,
                graduationYear: Number(eduForm.graduationYear) || undefined,
            });
            showToast('Öğrenim bilgisi özgeçmişinize eklendi.', 'success');
            setShowEduModal(false);
            setEduForm({ schoolName: '', faculty: '', department: '', degree: 'Lisans', graduationYear: String(new Date().getFullYear()) });
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Öğrenim bilgisi eklenemedi.'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDeleteEducation = async (id: string) => {
        try {
            await profileApi.deleteEducation(id);
            showToast('Öğrenim kaydı silindi.', 'success');
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Öğrenim kaydı silinemedi.'), 'error');
        }
    };

    const handleCreateIndependence = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting) return;
        if (indForm.declarationType === 'Görev Bazlı' && !indForm.auditId && availableAudits.length > 0) {
            showToast('Görev bazlı beyan için ilgili denetimi seçmeniz gerekmektedir.', 'warning');
            return;
        }
        setSubmitting(true);
        try {
            await profileApi.createIndependence({
                declarationType: indForm.declarationType,
                year: Number(indForm.year) || new Date().getFullYear(),
                auditId: indForm.declarationType === 'Görev Bazlı' ? (indForm.auditId || undefined) : undefined,
                hasConflict: indForm.hasConflict,
                hasFinancialLink: indForm.hasFinancialLink,
                hasFamilyLink: indForm.hasFamilyLink,
                hasPreviousRole: indForm.hasPreviousRole,
                conflictDetails: indForm.conflictDetails || undefined,
            });
            showToast('Bağımsızlık ve tarafsızlık beyanınız kaydedildi.', 'success');
            setShowIndModal(false);
            setIndForm({
                declarationType: 'Yıllık',
                year: String(new Date().getFullYear()),
                auditId: '',
                hasConflict: false,
                hasFinancialLink: false,
                hasFamilyLink: false,
                hasPreviousRole: false,
                conflictDetails: '',
            });
            await onRefresh();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Bağımsızlık beyanı kaydedilemedi.'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const hasConflictSelected = indForm.hasFinancialLink || indForm.hasFamilyLink || indForm.hasPreviousRole;

    return (
        <div className="space-y-5">
            {/* 1. Kişisel & Kurumsal Kimlik + Özgeçmiş PDF */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <SectionHeader
                    title="Kişisel Bilgiler ve Özgeçmiş"
                    subtitle="İletişim, özet ve yetkinlik bilgileri"
                    icon={User}
                    rightContent={
                        <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            leftIcon={<Printer size={14} />}
                            onClick={() => setIsResumeReasonOpen(true)}
                        >
                            Özgeçmiş PDF
                        </Button>
                    }
                />
                <form onSubmit={handleSaveProfile} className="p-5 space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200/70 text-xs">
                        <div>
                            <span className="text-slate-400 block">Sicil No (Salt Okunur)</span>
                            <span className="font-bold text-slate-800">{p.registerNumber || '-'}</span>
                        </div>
                        <div>
                            <span className="text-slate-400 block">Ünvan (Salt Okunur)</span>
                            <span className="font-bold text-slate-800">{p.title || '-'}</span>
                        </div>
                        <div>
                            <span className="text-slate-400 block">Müdürlük / Birim</span>
                            <span className="font-bold text-slate-800">{p.department || '-'}</span>
                        </div>
                        <div>
                            <span className="text-slate-400 block">İşe Başlama / Kıdem</span>
                            <span className="font-bold text-slate-800">
                                {p.jobStartDate ? <DateDisplay date={p.jobStartDate} /> : '-'} ({p.seniorityLabel})
                            </span>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                        <FormInput
                            label="Telefon Numarası"
                            value={profileForm.phoneNumber}
                            onChange={(e) => setProfileForm({ ...profileForm, phoneNumber: e.target.value })}
                            placeholder="05XX XXX XX XX"
                        />
                        <FormInput
                            label="Yetkinlikler / Uzmanlıklar"
                            helperText="Virgülle ayırarak giriniz"
                            value={profileForm.skills}
                            onChange={(e) => setProfileForm({ ...profileForm, skills: e.target.value })}
                            placeholder="Örn: İç Denetim, 6361 Mevzuatı, MASAK, Veri Analizi"
                        />
                    </div>

                    <FormTextarea
                        label="Mesleki Özet (Özgeçmişte Görünür)"
                        rows={3}
                        value={profileForm.summary}
                        onChange={(e) => setProfileForm({ ...profileForm, summary: e.target.value })}
                        placeholder="Kısa mesleki özetinizi ve uzmanlık odak alanlarınızı yazınız..."
                    />

                    <div className="flex justify-end">
                        <Button type="submit" variant="primary" size="sm" leftIcon={<Save size={14} />} isLoading={savingProfile}>
                            Bilgilerimi Kaydet
                        </Button>
                    </div>
                </form>
            </div>

            {/* 2. İş Deneyimleri & Öğrenim Bilgileri */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                    <SectionHeader
                        title="İş Deneyimleri"
                        subtitle="Kurum içi ve dışı görev geçmişi"
                        icon={Briefcase}
                        rightContent={
                            <Button type="button" variant="secondary" size="sm" leftIcon={<Plus size={14} />} onClick={() => setShowExpModal(true)}>
                                Deneyim Ekle
                            </Button>
                        }
                    />
                    <div className="p-4 space-y-2.5">
                        {workspace.cv.experiences.length === 0 ? (
                            <p className="text-xs text-slate-400 text-center py-6">Henüz iş deneyimi eklenmemiş.</p>
                        ) : (
                            workspace.cv.experiences.map((exp: any) => (
                                <div key={exp.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-start justify-between gap-2">
                                    <div>
                                        <div className="text-xs font-bold text-slate-900">{exp.position} • {exp.companyName}</div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">
                                            <DateDisplay date={exp.startDate} /> – {exp.isCurrent ? 'Devam Ediyor' : <DateDisplay date={exp.endDate} />}
                                            {exp.department ? ` • ${exp.department}` : ''}
                                        </div>
                                        {exp.description && <p className="text-[11px] text-slate-600 mt-1">{exp.description}</p>}
                                    </div>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleDeleteExperience(exp.id)}
                                        aria-label="Deneyim Sil"
                                        className="!px-2 text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                                    >
                                        <Trash2 size={14} />
                                    </Button>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                    <SectionHeader
                        title="Öğrenim Bilgileri"
                        subtitle="Üniversite ve lisansüstü eğitim geçmişi"
                        icon={GraduationCap}
                        rightContent={
                            <Button type="button" variant="secondary" size="sm" leftIcon={<Plus size={14} />} onClick={() => setShowEduModal(true)}>
                                Öğrenim Ekle
                            </Button>
                        }
                    />
                    <div className="p-4 space-y-2.5">
                        {workspace.cv.education.length === 0 ? (
                            <p className="text-xs text-slate-400 text-center py-6">Henüz öğrenim bilgisi eklenmemiş.</p>
                        ) : (
                            workspace.cv.education.map((ed: any) => (
                                <div key={ed.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-start justify-between gap-2">
                                    <div>
                                        <div className="text-xs font-bold text-slate-900">{ed.schoolName}</div>
                                        <div className="text-[11px] text-slate-600 mt-0.5">{ed.department} ({ed.degree || 'Lisans'})</div>
                                        {ed.graduationYear && <div className="text-[11px] text-primary font-semibold mt-0.5">Mezuniyet: {ed.graduationYear}</div>}
                                    </div>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleDeleteEducation(ed.id)}
                                        aria-label="Öğrenim Sil"
                                        className="!px-2 text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                                    >
                                        <Trash2 size={14} />
                                    </Button>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>

            {/* 3. Kurum İçi Kariyer & Terfi Geçmişi (Salt Okunur) */}
            {workspace.cv.promotions.length > 0 && (
                <DataTable
                    title="Kariyer ve Terfi Geçmişi"
                    description="Kurum içi görev, atama ve terfi kayıtları"
                    icon={TrendingUp}
                    data={workspace.cv.promotions}
                    rowKey={(r: any) => r.id}
                    columns={[
                        { key: 'promotionDate', header: 'Tarih', width: '125px', sortable: true, render: (r: any) => <DateDisplay date={r.promotionDate}/> },
                        { key: 'type', header: 'İşlem Türü', sortable: true, render: (r: any) => <StatusBadge value={r.type || 'Terfi'} size="sm" /> },
                        { key: 'title', header: 'Yeni Ünvan', sortable: true, align: 'left', render: (r: any) => <span className="text-xs font-bold text-slate-800">{r.title}</span> },
                        { key: 'department', header: 'Birim', sortable: true, render: (r: any) => <span className="text-xs text-slate-600">{r.department || '-'}</span> },
                        { key: 'notes', header: 'Not', align: 'left', render: (r: any) => <span className="text-xs text-slate-500">{r.notes || '-'}</span> },
                    ]}
                    paginated
                    itemsPerPage={10}
                />
            )}

            {/* 4. Bağımsızlık & Tarafsızlık Beyanlarım (Audit & Control) */}
            {showIndependence && (
                <DataTable
                    title="Bağımsızlık Beyanları"
                    description="Yıllık ve görev bazlı bağımsızlık beyan kayıtları"
                    icon={ShieldCheck}
                    rightElement={
                        <Button type="button" variant="primary" size="sm" leftIcon={<Plus size={14}/>} onClick={() => setShowIndModal(true)}>
                            Yeni Beyan İmzala
                        </Button>
                    }
                    data={workspace.declarations}
                    rowKey={(r: any) => r.id}
                    emptyTitle="Henüz imzalanmış bağımsızlık beyanınız bulunmuyor."
                    emptyDescription="Yıllık veya görev bazlı bağımsızlık beyanı imzaladığınızda burada görünecektir."
                    columns={[
                        {
                            key: 'year',
                            header: 'Yıl / Tür',
                            sortable: true,
                            align: 'left',
                            sortValue: (r: any) => `${r.year || 0}-${r.declarationType || ''}`,
                            render: (r: any) => <span className="text-xs font-semibold text-slate-800 tabular-nums">{r.year || '-'} • {r.declarationType}</span>,
                        },
                        {
                            key: 'audit',
                            header: 'Kapsam',
                            sortable: true,
                            align: 'left',
                            sortValue: (r: any) => (
                                r.audit
                                    ? `${r.audit.auditCode ? `${r.audit.auditCode} — ` : ''}${r.audit.title}`
                                    : r.declarationType === 'Görev Bazlı'
                                      ? 'Görev Bazlı Beyan'
                                      : 'Yıllık Genel Beyan'
                            ),
                            render: (r: any) => (
                                <span className="text-xs text-slate-600">
                                    {r.audit
                                        ? `${r.audit.auditCode ? `${r.audit.auditCode} — ` : ''}${r.audit.title}`
                                        : r.declarationType === 'Görev Bazlı'
                                          ? 'Görev Bazlı Beyan'
                                          : 'Yıllık Genel Beyan'}
                                </span>
                            ),
                        },
                        {
                            key: 'hasConflict',
                            header: 'Çıkar Çatışması',
                            sortable: true,
                            sortValue: (r: any) => (r.hasConflict ? 1 : 0),
                            render: (r: any) => <StatusBadge value={r.hasConflict ? 'Riskli' : 'Uyumlu'} size="sm" />,
                        },
                        { key: 'status', header: 'Durum', sortable: true, render: (r: any) => <StatusBadge value={r.status} size="sm" /> },
                        {
                            key: 'declaredAt',
                            header: 'Beyan Tarihi',
                            sortable: true,
                            sortValue: (r: any) => r.declaredAt || '',
                            render: (r: any) => r.declaredAt ? <DateDisplay date={r.declaredAt} /> : '-',
                        },
                    ]}
                    paginated
                    itemsPerPage={10}
                />
            )}

            {/* Deneyim Ekle Modalı */}
            <Modal
                isOpen={showExpModal}
                onClose={() => setShowExpModal(false)}
                title="Yeni İş Deneyimi Ekle"
                size="md"
                footer={
                    <div className="flex justify-end gap-2 w-full">
                        <Button type="button" variant="secondary" onClick={() => setShowExpModal(false)}>Vazgeç</Button>
                        <Button type="submit" form="profile-exp-form" variant="primary" isLoading={submitting}>Kaydet</Button>
                    </div>
                }
            >
                <form id="profile-exp-form" onSubmit={handleAddExperience} className="space-y-4">
                    <FormInput
                        label="Kurum Adı"
                        value={expForm.companyName}
                        onChange={(e) => setExpForm({ ...expForm, companyName: e.target.value })}
                        placeholder="Örn: Emlak Katılım Tasarruf Finansman AŞ"
                        required
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormInput
                            label="Pozisyon / Ünvan"
                            value={expForm.position}
                            onChange={(e) => setExpForm({ ...expForm, position: e.target.value })}
                            placeholder="Örn: Kıdemli Müfettiş"
                            required
                        />
                        <FormInput
                            label="Birim"
                            value={expForm.department}
                            onChange={(e) => setExpForm({ ...expForm, department: e.target.value })}
                            placeholder="Örn: İlgili Birim / Müdürlük"
                        />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormInput
                            label="Başlangıç Tarihi"
                            type="date"
                            value={expForm.startDate}
                            onChange={(e) => setExpForm({ ...expForm, startDate: e.target.value })}
                            required
                        />
                        <FormInput
                            label="Bitiş Tarihi"
                            type="date"
                            value={expForm.endDate}
                            onChange={(e) => setExpForm({ ...expForm, endDate: e.target.value })}
                            disabled={expForm.isCurrent}
                        />
                    </div>
                    <Checkbox checked={expForm.isCurrent} onChange={(val) => setExpForm({ ...expForm, isCurrent: val })} label="Halen bu görevde çalışıyorum" />
                    <FormTextarea label="Görev Özeti" rows={3} value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} />
                </form>
            </Modal>

            {/* Öğrenim Ekle Modalı */}
            <Modal
                isOpen={showEduModal}
                onClose={() => setShowEduModal(false)}
                title="Yeni Öğrenim Bilgisi Ekle"
                size="md"
                footer={
                    <div className="flex justify-end gap-2 w-full">
                        <Button type="button" variant="secondary" onClick={() => setShowEduModal(false)}>Vazgeç</Button>
                        <Button type="submit" form="profile-edu-form" variant="primary" isLoading={submitting}>Kaydet</Button>
                    </div>
                }
            >
                <form id="profile-edu-form" onSubmit={handleAddEducation} className="space-y-4">
                    <FormInput
                        label="Üniversite / Okul Adı"
                        value={eduForm.schoolName}
                        onChange={(e) => setEduForm({ ...eduForm, schoolName: e.target.value })}
                        placeholder="Örn: İstanbul Üniversitesi"
                        required
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormInput
                            label="Bölüm"
                            value={eduForm.department}
                            onChange={(e) => setEduForm({ ...eduForm, department: e.target.value })}
                            placeholder="Örn: İşletme / İktisat"
                            required
                        />
                        <CustomSelect
                            label="Derece"
                            value={eduForm.degree}
                            onChange={(v) => setEduForm({ ...eduForm, degree: String(v) })}
                            options={[
                                { value: 'Ön Lisans', label: 'Ön Lisans' },
                                { value: 'Lisans', label: 'Lisans' },
                                { value: 'Yüksek Lisans', label: 'Yüksek Lisans' },
                                { value: 'Doktora', label: 'Doktora' },
                            ]}
                        />
                    </div>
                    <FormInput
                        label="Mezuniyet Yılı"
                        type="number"
                        min="1970"
                        max="2035"
                        value={eduForm.graduationYear}
                        onChange={(e) => setEduForm({ ...eduForm, graduationYear: e.target.value })}
                    />
                </form>
            </Modal>

            {/* Bağımsızlık Beyanı Modalı */}
            <Modal
                isOpen={showIndModal}
                onClose={() => setShowIndModal(false)}
                title="Bağımsızlık ve Tarafsızlık Beyanı İmzala"
                size="lg"
                footer={
                    <div className="flex justify-end gap-2 w-full">
                        <Button type="button" variant="secondary" onClick={() => setShowIndModal(false)}>Vazgeç</Button>
                        <Button type="submit" form="profile-ind-form" variant="primary" isLoading={submitting}>Beyanı Onayla ve İmzala</Button>
                    </div>
                }
            >
                <form id="profile-ind-form" onSubmit={handleCreateIndependence} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <CustomSelect
                            label="Beyan Türü"
                            required
                            value={indForm.declarationType}
                            onChange={(v) => setIndForm({ ...indForm, declarationType: String(v), auditId: String(v) === 'Görev Bazlı' ? indForm.auditId : '' })}
                            options={[
                                { value: 'Yıllık', label: 'Yıllık Genel Beyan' },
                                { value: 'Görev Bazlı', label: 'Görev Bazlı Beyan' },
                            ]}
                        />
                        <FormInput
                            label="Yıl"
                            type="number"
                            value={indForm.year}
                            onChange={(e) => setIndForm({ ...indForm, year: e.target.value })}
                            required
                        />
                    </div>
                    <CustomSelect
                        label={indForm.declarationType === 'Görev Bazlı' ? 'İlgili Denetim / Görev' : 'İlgili Denetim / Görev (Yalnızca Görev Bazlı)'}
                        required={indForm.declarationType === 'Görev Bazlı' && availableAudits.length > 0}
                        disabled={indForm.declarationType !== 'Görev Bazlı'}
                        value={indForm.auditId}
                        onChange={(v) => setIndForm({ ...indForm, auditId: String(v) })}
                        options={availableAudits.map((a) => ({
                            value: a.id,
                            label: a.auditCode ? `${a.auditCode} — ${a.title}` : a.title,
                        }))}
                        placeholder={indForm.declarationType === 'Görev Bazlı' ? 'Denetim seçiniz...' : 'Yıllık genel beyan — tüm görevler için geçerli'}
                    />
                    <div className="flex flex-col gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                        <Checkbox className="w-full" checked={indForm.hasFinancialLink} onChange={(v) => setIndForm({ ...indForm, hasFinancialLink: v })} label="Denetlenen/izlenen alanla finansal çıkar ilişkim bulunmaktadır" />
                        <Checkbox className="w-full" checked={indForm.hasFamilyLink} onChange={(v) => setIndForm({ ...indForm, hasFamilyLink: v })} label="İlgili birimlerde birinci/ikinci derece yakınım görev yapmaktadır" />
                        <Checkbox className="w-full" checked={indForm.hasPreviousRole} onChange={(v) => setIndForm({ ...indForm, hasPreviousRole: v })} label="Son 2 yıl içinde ilgili iş biriminde icrai görev aldım" />
                    </div>
                    <FormTextarea
                        label={hasConflictSelected ? 'Açıklama' : 'Açıklama (İsteğe Bağlı)'}
                        rows={3}
                        required={hasConflictSelected}
                        value={indForm.conflictDetails}
                        onChange={(e) => setIndForm({ ...indForm, conflictDetails: e.target.value })}
                        placeholder={
                            hasConflictSelected
                                ? 'Beyan ettiğiniz çıkar çatışması veya önceki görev detaylarını yazınız...'
                                : 'Varsa ek beyan veya açıklama girebilirsiniz...'
                        }
                    />
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                        Bu beyanı onaylayarak görevimi mesleki özen, bağımsızlık ve tarafsızlık ilkeleri çerçevesinde yürüteceğimi taahhüt ederim.
                    </p>
                </form>
            </Modal>

            <ResumeReasonModal
                isOpen={isResumeReasonOpen}
                onClose={() => setIsResumeReasonOpen(false)}
                staffId={p.id}
                module={workspace.module}
                returnTo={pathname || `/${workspace.module}/profile`}
            />
        </div>
    );
}

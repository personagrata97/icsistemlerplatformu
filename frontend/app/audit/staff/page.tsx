'use client';
import RequireRole from '@/components/auth/RequireRole';


import React, { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import useOnClickOutside from '@/hooks/useOnClickOutside';
import { Plus, Edit2, Trash2, Mail, Phone, Shield, Users, Calendar, AlertCircle, X, RefreshCw, Eye, Briefcase, TrendingUp, History, ArrowRight, FileText, ShieldCheck, Award, Clock, CheckCircle, UserCheck } from 'lucide-react';
import Tooltip from '@/components/ui/Tooltip';
import OverflowTooltip from '@/components/ui/OverflowTooltip';
import { auditApi, AuditStaff, StaffExperience, StaffEducation, StaffTraining, StaffPromotion } from '@/lib/audit-api';
import PageToolbar from '@/components/ui/PageToolbar';
import PageHeader from '@/components/ui/PageHeader';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import Pagination from '@/components/ui/Pagination';
import DataTable from '@/components/ui/DataTable';
import RefreshButton from '@/components/ui/RefreshButton';
import { formatDate, formatPhone } from '@/lib/audit-utils';
import { useToast } from '@/components/Toast';
import ConfirmModal from '@/components/ConfirmModal';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import TableActions from '@/components/ui/TableActions';
import FormField from '@/components/ui/FormField';
import ProfileHeader from '@/components/ui/ProfileHeader';
import PersonCell from '@/components/ui/PersonCell';
import SectionHeader from '@/components/ui/SectionHeader';
import CodeBadge from '@/components/ui/CodeBadge';
import Badge from '@/components/ui/Badge';
import InfoItem from '@/components/ui/InfoItem';

import CustomSelect from '@/components/ui/CustomSelect';
import Alert from '@/components/ui/Alert';
import StatusBadge from '@/components/ui/StatusBadge';
import EmptyState from '@/components/ui/EmptyState';
import StaffTabs from '@/components/audit/staff/StaffTabs';
import Checkbox from '@/components/ui/Checkbox';
import { useAuth } from '@/context/AuthContext';
import { checkRole, ROLES } from '@/lib/auth-constants';
import { DateDisplay } from '@/components/ui/DateDisplay';
import Timeline, { TimelineEvent, TimelineActionType } from '@/components/ui/Timeline';
import { getRiskScoreColor, getRiskLevelFromScore, getAuditCycleFromScore } from '@/lib/audit-utils';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import EducationModal from '@/components/audit/staff/modals/EducationModal';
import ExperienceModal from '@/components/audit/staff/modals/ExperienceModal';
import TrainingModal from '@/components/audit/staff/modals/TrainingModal';
import PromotionModal from '@/components/audit/staff/modals/PromotionModal';
import BulkTrainingModal from '@/components/audit/staff/modals/BulkTrainingModal';
import LeaveModal from '@/components/audit/staff/modals/LeaveModal';
import FormInput from "@/components/ui/FormInput";
import FormTextarea from "@/components/ui/FormTextarea";
import DatePicker from "@/components/ui/DatePicker";

const TITLES = ['Müfettiş Yardımcısı', 'Yetkili Müfettiş Yardımcısı', 'Müfettiş', 'Kıdemli Müfettiş', 'Başmüfettiş', 'Teftiş Kurulu Müdürü'];
const STAFF_ROLES = ['Sistem Yöneticisi', 'Teftiş Kurulu Müdürü', 'Müfettiş', 'İzleyici'];
const MANAGER_ROLES = ['ADMIN', 'AUDIT_ADMIN', 'AUDIT_MANAGER', 'MANAGER', 'Teftiş Kurulu Müdürü', 'SYSTEM_ADMIN', 'Admin', 'Yönetici'];
const REASON_OPTIONS = [
    { value: 'Sehven Oluşturuldu', label: 'Sehven Oluşturuldu' },
    { value: 'Mükerrer Kayıt', label: 'Mükerrer Kayıt' },
    { value: 'Yanlış Veri Girişi', label: 'Yanlış Veri Girişi' },
    { value: 'Artık Geçerli Değil', label: 'Artık Geçerli Değil' },
    { value: 'Diğer', label: 'Diğer' }
];

import { getPhotoUrl } from '@/lib/audit-utils';
// Alt kırılımlı ve Teftiş/Yönetim Kurulu hariç departman listesi oluşturan yardımcı fonksiyon
const getNestedDepartmentOptions = () => {
    const options: { value: string, label: string }[] = [];
    const flatten = (nodes: any[], depth = 0) => {
        nodes.forEach(node => {
            // Teftiş Kurulu Müdürlüğü'nü ve olası alt birimlerini listeden tamamen çıkarıyoruz
            if (node.id === 'TEFTIS_KURULU' || node.title === 'Teftiş Kurulu Müdürlüğü') return;

            // Yönetim Kurulu ve Genel Müdür başlıklarına doğrudan atama yapılamaz, bu yüzden listede göstermiyoruz
            // Ancak altlarındaki departmanları işlemeye devam ediyoruz
            const isRootNode = node.id === 'YK' || node.id === 'GM' || node.title === 'Yönetim Kurulu' || node.title === 'Genel Müdür';

            if (!isRootNode) {
                // Kök düğümleri (YK ve GM) atladığımız için görsel derinliği 1 kademe geri çekiyoruz
                const visualDepth = depth > 0 ? depth - 1 : 0;
                const indent = Array(visualDepth).fill('\u00A0\u00A0\u00A0\u00A0').join('');
                const prefix = visualDepth > 0 ? '↳ ' : '';
                options.push({
                    value: node.title,
                    label: `${indent}${prefix}${node.title}`
                });
            }
            
            if (node.children) {
                flatten(node.children, depth + 1);
            }
        });
    };
    flatten([]);
    return options;
};

import { AccessDenied } from '@/components/audit/AuditLogComponents';
import { getUserErrorMessage } from '@/lib/error-utils';

function AuditStaffPageContent() {
    const router = useRouter();
    const { hasRole, user } = useAuth();
    const isManager = checkRole(hasRole, ROLES.STAFF_MANAGER);
    const isInspector = hasRole('AUDIT_INSPECTOR');
    const isSupervisor = hasRole('AUDIT_SUPERVISOR');
    const isAuditor = isManager || isInspector || isSupervisor;
    const isUnit = checkRole(hasRole, ROLES.UNIT);

    const canManage = hasRole ? checkRole(hasRole, ROLES.STAFF_MANAGER) : false;
    const { showToast } = useToast();
    const [staffList, setStaffList] = useState<AuditStaff[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingStaff, setEditingStaff] = useState<AuditStaff | null>(null);
    const isEditingSelf = Boolean(user && editingStaff && user.id === editingStaff.id);
    const canEditStaff = canManage || isEditingSelf;
    const [isViewMode, setIsViewMode] = useState(false);
    const [selectedStaffForResume, setSelectedStaffForResume] = useState<AuditStaff | null>(null);
    const [creationReason, setCreationReason] = useState('');
    const [isReasonModalOpen, setIsReasonModalOpen] = useState(false);
    const [activeTab, setActiveTab] = useState('general');

    // İlk veri yükleme
    useEffect(() => {
        if (isUnit && !isAuditor) return;
        loadStaff();
    }, [isUnit, isAuditor]);

    const loadStaff = async (showOverlay = true) => {
        try {
            if (showOverlay) setLoading(true);
            const data = await auditApi.getStaff();
            
            const rawStaff = data?.items || (Array.isArray(data) ? data : []);

            // Dinamik Durum (İzinli) Hesaplaması
            const now = new Date();
            const processedData = rawStaff.map((staff: any) => {
                const resolvedName = staff.name || staff.displayName || staff.username || '';
                const nameParts = resolvedName.trim().split(/\s+/);
                let currentStatus = staff.status || (staff.active === false ? 'Pasif' : 'Aktif');
                
                // Sadece aktif olan personel izne veya geçici görevlendirmeye ayrılabilir. (Pasifler pasif kalır)
                if (currentStatus !== 'Pasif' && staff.leaves && staff.leaves.length > 0) {
                    const activeLeaveRecord = staff.leaves.find((leave: any) => {
                        if (leave.status === 'İptal Edildi') return false;
                        const sDate = new Date(leave.startDate);
                        const eDate = new Date(leave.endDate);
                        return now >= sDate && now <= eDate;
                    });
                    if (activeLeaveRecord) {
                        currentStatus = activeLeaveRecord.type?.includes('Görevlendirme')
                            ? 'Geçici Görevlendirmede'
                            : 'İzinli';
                    } else if (currentStatus === 'İzinli' || currentStatus === 'Geçici Görevlendirmede') {
                        currentStatus = 'Aktif';
                    }
                }
                
                return {
                    ...staff,
                    name: resolvedName,
                    firstName: staff.firstName || nameParts[0] || '',
                    lastName: staff.lastName || nameParts.slice(1).join(' ') || '',
                    hireDate: staff.hireDate || staff.joinedAt || '',
                    photoUrl: staff.photoUrl || staff.avatarUrl || '',
                    status: currentStatus
                };
            });
            
            setStaffList(processedData);
        } catch (error) {
            console.error('Personel listesi yükleme hatası:', error);
            showToast(getUserErrorMessage(error, 'Personel listesi alınırken hata oluştu.'), 'error');
        } finally {
            setLoading(false);
        }
    };

    // Filtre durumu
    const [filters, setFilters] = useState({
        title: [] as string[],
        status: [] as string[],
        hireYear: [] as string[],
        certifications: [] as string[],
        skills: [] as string[]
    });

    // Silme onay durumları
    const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
    const [deletePromotionId, setDeletePromotionId] = useState<string | null>(null);
    const [deleteExperienceId, setDeleteExperienceId] = useState<string | null>(null);
    const [deleteEducationId, setDeleteEducationId] = useState<string | null>(null);
    const [deleteTrainingId, setDeleteTrainingId] = useState<string | null>(null);

    // Modal form durumu
    const [formData, setFormData] = useState<any>({});

    // Terfi modal durumu
    const [isPromotionModalOpen, setIsPromotionModalOpen] = useState(false);
    const [promotionForm, setPromotionForm] = useState<{ title: string; previousTitle?: string; type: string; promotionDate: string; endDate?: string; department: string; notes: string; }>({
        title: '',
        previousTitle: '',
        type: 'Terfi',
        promotionDate: new Date().toISOString().split('T')[0],
        endDate: '',
        department: '',
        notes: ''
    });

    // Alt modal durumları (Deneyim ve Eğitim)
    const [isExperienceModalOpen, setIsExperienceModalOpen] = useState(false);
    const [editingExperience, setEditingExperience] = useState<any>(null);
    const [experienceForm, setExperienceForm] = useState({
        companyName: '',
        position: '',
        department: '',
        startDate: '',
        endDate: '',
        isCurrent: false,
        careerPaths: '[]',
        description: ''
    });

    const [isEducationModalOpen, setIsEducationModalOpen] = useState(false);
    const [editingEducation, setEditingEducation] = useState<any>(null);
    const [educationForm, setEducationForm] = useState({
        schoolName: '',
        degree: '',
        faculty: '',
        department: '',
        graduationYear: ''
    });

    const [isTrainingModalOpen, setIsTrainingModalOpen] = useState(false);
    const [editingTraining, setEditingTraining] = useState<any>(null);
    const [trainingForm, setTrainingForm] = useState({
        name: '',
        provider: '',
        startDate: '',
        endDate: '',
        hours: '',
        description: '',
        status: 'Planlandı'
    });

    const [isBulkTrainingModalOpen, setIsBulkTrainingModalOpen] = useState(false);
    const [bulkTrainingForm, setBulkTrainingForm] = useState({
        name: '',
        provider: '',
        hours: undefined as number | undefined,
        startDate: new Date().toISOString().split('T')[0],
        endDate: new Date().toISOString().split('T')[0],
        status: 'Tamamlandı',
        participantIds: [] as string[]
    });

    // İzin modal durumu
    const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
    const [editingLeave, setEditingLeave] = useState<any>(null);

    const [selectedParentDept, setSelectedParentDept] = useState<string>('');
    const [selectedParentExp, setSelectedParentExp] = useState<string>('');

    const fileInputRef = useRef<HTMLInputElement>(null);

    // Bağımsızlık Beyanı Eyaletleri ve Fonksiyonları
    const [declarations, setDeclarations] = useState<any[]>([]);
    const [loadingDeclarations, setLoadingDeclarations] = useState(false);
    const [isDeclaring, setIsDeclaring] = useState(false);
    const [reviewingDeclarationId, setReviewingDeclarationId] = useState<string | null>(null);
    const [reviewNotes, setReviewNotes] = useState('');
    const [declarationForm, setDeclarationForm] = useState({
        year: new Date().getFullYear(),
        declarationType: 'Yıllık',
        hasConflict: false,
        conflictDetails: '',
        hasFinancialLink: false,
        financialDetails: '',
        hasFamilyLink: false,
        familyDetails: '',
        hasPreviousRole: false,
        previousRoleDetails: '',
        hasOtherIssue: false,
        otherIssueDetails: '',
        agreedToTerms: false
    });

    useEffect(() => {
        if (activeTab === 'independence' && editingStaff) {
            loadDeclarations();
        }
    }, [activeTab, editingStaff?.id]);

    const loadDeclarations = async () => {
        if (!editingStaff) return;
        try {
            setLoadingDeclarations(true);
            const data = await auditApi.getIndependenceDeclarations({ userId: editingStaff.id });
            setDeclarations(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Bağımsızlık beyanları yüklenirken hata:', error);
            showToast(getUserErrorMessage(error, 'Bağımsızlık beyanları yüklenirken hata oluştu.'), 'error');
        } finally {
            setLoadingDeclarations(false);
        }
    };

    const handleCreateDeclaration = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingStaff) return;
        if (!declarationForm.agreedToTerms) {
            showToast('Lütfen taahhüt beyanını onaylayın.', 'warning');
            return;
        }

        try {
            setLoading(true);
            const submitData = {
                year: Number(declarationForm.year),
                declarationType: declarationForm.declarationType,
                hasConflict: declarationForm.hasConflict,
                conflictDetails: declarationForm.hasConflict ? declarationForm.conflictDetails : '',
                hasFinancialLink: declarationForm.hasFinancialLink,
                financialDetails: declarationForm.hasFinancialLink ? declarationForm.financialDetails : '',
                hasFamilyLink: declarationForm.hasFamilyLink,
                familyDetails: declarationForm.hasFamilyLink ? declarationForm.familyDetails : '',
                hasPreviousRole: declarationForm.hasPreviousRole,
                previousRoleDetails: declarationForm.hasPreviousRole ? declarationForm.previousRoleDetails : '',
                hasOtherIssue: declarationForm.hasOtherIssue,
                otherIssueDetails: declarationForm.hasOtherIssue ? declarationForm.otherIssueDetails : '',
            };
            
            await auditApi.createIndependenceDeclaration(submitData);
            showToast('Bağımsızlık beyanınız başarıyla gönderildi.', 'success');
            setIsDeclaring(false);
            // Reset form
            setDeclarationForm({
                year: new Date().getFullYear(),
                declarationType: 'Yıllık',
                hasConflict: false,
                conflictDetails: '',
                hasFinancialLink: false,
                financialDetails: '',
                hasFamilyLink: false,
                familyDetails: '',
                hasPreviousRole: false,
                previousRoleDetails: '',
                hasOtherIssue: false,
                otherIssueDetails: '',
                agreedToTerms: false
            });
            loadDeclarations();
        } catch (error: any) {
            console.error('Bağımsızlık beyanı gönderilirken hata:', error);
            showToast(error.message || 'Bağımsızlık beyanı gönderilirken hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleReviewDeclaration = async (id: string, status: 'Onaylandı' | 'Sorun Var') => {
        try {
            setLoading(true);
            await auditApi.reviewIndependenceDeclaration(id, { status, reviewNotes });
            showToast(`Beyan başarıyla ${status === 'Onaylandı' ? 'onaylandı' : 'incelendi'}.`, 'success');
            setReviewingDeclarationId(null);
            setReviewNotes('');
            loadDeclarations();
        } catch (error: any) {
            console.error('Beyan incelenirken hata:', error);
            showToast(error.message || 'Beyan güncellenirken hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteDeclaration = async (id: string) => {
        try {
            setLoading(true);
            await auditApi.deleteIndependenceDeclaration(id);
            showToast('Beyan başarıyla silindi.', 'success');
            loadDeclarations();
        } catch (error: any) {
            console.error('Beyan silinirken hata:', error);
            showToast(error.message || 'Beyan silinirken hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handlePhotoClick = () => {
        if (!isViewMode && fileInputRef.current) {
            fileInputRef.current.click();
        }
    };

    const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Temel doğrulama
        if (!file.type.startsWith('image/')) {
            showToast('Lütfen geçerli bir resim dosyası seçiniz.', 'error');
            return;
        }

        if (file.size > 2 * 1024 * 1024) { // 2MB
            showToast('Dosya boyutu 2MB\'dan küçük olmalıdır.', 'error');
            return;
        }

        try {
            setLoading(true);
            const response = await auditApi.uploadStaffPhoto(file);

            if (editingStaff) {
                // Mevcut personel düzenleniyor ise arka uçta hemen güncelle
                await auditApi.updateStaff(editingStaff.id, { ...editingStaff, photoUrl: response.url });
                setEditingStaff({ ...editingStaff, photoUrl: response.url });
            }

            setFormData({ ...formData, photoUrl: response.url });
            showToast('Fotoğraf yüklendi ve kaydedildi.', 'success');
        } catch (error: any) {
            console.error('Fotoğraf yükleme hatası:', error);
            showToast('Fotoğraf yüklenemedi: ' + error.message, 'error');
        } finally {
            setLoading(false);
        }
    };

    // Terfi düzenleme/silme işlemleri
    const [editingPromotion, setEditingPromotion] = useState<any>(null);

    useEffect(() => {
        if (isModalOpen) {
            setActiveTab('general'); // İlk sekmeye dön
            if (editingStaff) {
                // Sertifikaları birleştirmeden önce dizi formatına dönüştür, geçersiz değerleri filtrele
                const certs: any = editingStaff.certifications;
                let certsArray: string[] = [];
                if (Array.isArray(certs)) {
                    certsArray = certs;
                } else if (typeof certs === 'string') {
                    const trimmed = certs.trim();
                    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
                        try {
                            const parsed = JSON.parse(trimmed);
                            if (Array.isArray(parsed)) certsArray = parsed;
                        } catch (e) {
                            certsArray = [trimmed];
                        }
                    } else if (trimmed) {
                        // Virgülle ayrılmış metin veya tek değer
                        certsArray = trimmed.includes(',') ? trimmed.split(',') : [trimmed];
                    }
                }

                const formattedCerts = certsArray
                    .map((c: string) => c.trim())
                    .filter((c: string) => c && c !== '[]' && c !== '""')
                    .join(', ');

                // İsim alanı uyumsuzluğu (API 'name' veya 'displayName' dönebilir)
                const fullName = editingStaff.name || editingStaff.displayName || '';
                const firstName = editingStaff.firstName || (fullName ? fullName.split(' ')[0] : '');
                const lastName = editingStaff.lastName || (fullName ? fullName.split(' ').slice(1).join(' ') : '');

                setFormData({
                    ...editingStaff,
                    firstName,
                    lastName,
                    certifications: formattedCerts,
                    phone: editingStaff.phone || '',
                    hireDate: editingStaff.hireDate ? (editingStaff.hireDate.includes('T') ? editingStaff.hireDate.split('T')[0] : editingStaff.hireDate) : ''
                });
            } else {
                setFormData({
                    firstName: '',
                    lastName: '',
                    employeeId: '',
                    email: '',
                    phone: '',
                    hireDate: '',
                    title: 'Müfettiş',
                    role: 'Müfettiş',
                    status: 'Aktif',
                    certifications: '',
                    summary: '',
                    skills: '',
                    photoUrl: ''
                });
            }
        }
    }, [isModalOpen, editingStaff]);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            // Sertifika ve yetenekleri girişten formatla
            const certsRaw = formData.certifications;
            const certs = typeof certsRaw === 'string'
                ? certsRaw.split(',').map(c => c.trim()).filter(Boolean)
                : (Array.isArray(certsRaw) ? certsRaw : []);

            const payload = {
                ...formData,
                certifications: certs,
                skills: formData.skills || ''
            };

            if (editingStaff) {
                await auditApi.updateStaff(editingStaff.id, payload);
                showToast('Personel bilgileri güncellendi.', 'success');
            } else {
                await auditApi.createStaff(payload);
                showToast('Yeni personel başarıyla eklendi.', 'success');
            }

            setIsModalOpen(false);
            loadStaff();
        } catch (error: any) {
            console.error('Personel kaydetme hatası:', error);
            showToast(error.message || 'Personel kaydedilirken hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handlePromotionSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingStaff) return;
        setLoading(true);
        try {
            if (editingPromotion) {
                await auditApi.updateStaffPromotion(editingPromotion.id, {
                    ...promotionForm,
                    previousTitle: promotionForm.previousTitle
                });
                showToast('Kariyer kaydı güncellendi.', 'success');
            } else {
                if (!editingStaff?.id) {
                    showToast('Personel ID bulunamadı. Lütfen sayfayı yenileyip tekrar deneyin.', 'error');
                    return;
                }
                await auditApi.addStaffPromotion(editingStaff.id, {
                    ...promotionForm,
                    previousTitle: editingStaff.title
                });
                showToast('Terfi/Atama kaydı başarıyla eklendi.', 'success');
            }
            setIsPromotionModalOpen(false);
            loadStaff();
            // Detay modalini yenile
            const updated = await auditApi.getStaffProfile(editingStaff.id);
            setEditingStaff(updated);
        } catch (error: any) {
            showToast(error.message || 'Kayıt sırasında hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleExperienceSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingStaff) return;
        setLoading(true);
        try {
            if (editingExperience) {
                await auditApi.updateStaffExperience(editingExperience.id, experienceForm);
                showToast('Deneyim kaydı güncellendi.', 'success');
            } else {
                await auditApi.addStaffExperience(editingStaff.id, experienceForm);
                showToast('Deneyim kaydı eklendi.', 'success');
            }
            setIsExperienceModalOpen(false);
            const updated = await auditApi.getStaffProfile(editingStaff.id);
            setEditingStaff(updated);
        } catch (error: any) {
            showToast(error.message || 'Hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteExperience = (id: string) => {
        setDeleteExperienceId(id);
    };

    const confirmDeleteExperience = async () => {
        if (!deleteExperienceId) return;
        setLoading(true);
        try {
            await auditApi.deleteStaffExperience(deleteExperienceId);
            showToast('Deneyim kaydı silindi.', 'success');
            const updated = await auditApi.getStaffProfile(editingStaff?.id || '');
            setEditingStaff(updated);
            setDeleteExperienceId(null);
        } catch (error: any) {
            showToast(error.message || 'Hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const openExperienceModal = (exp?: StaffExperience) => {
        if (exp) {
            setEditingExperience(exp);
            setExperienceForm({
                companyName: exp.companyName || '',
                position: exp.position || '',
                department: exp.department || '',
                startDate: exp.startDate?.split('T')[0] || '',
                endDate: exp.endDate?.split('T')[0] || '',
                isCurrent: exp.isCurrent || false,
                careerPaths: (exp.careerPaths === '[]' || !exp.careerPaths) ? '' : exp.careerPaths,
                description: exp.description || ''
            });

            // Hiyerarşik seçim için üst birimi bul (Rekkursif arama)
            if (exp.department) {
                const findParentForDept = (deptName: string): string => '';
                setSelectedParentExp(findParentForDept(exp.department));
            } else {
                setSelectedParentExp('');
            }
        } else {
            setEditingExperience(null);
            setSelectedParentExp('');
            setExperienceForm({
                companyName: '',
                position: '',
                department: '',
                startDate: '',
                endDate: '',
                isCurrent: false,
                careerPaths: '',
                description: ''
            });
        }
        setIsExperienceModalOpen(true);
    };

    const handleTrainingSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingStaff) return;
        setLoading(true);
        try {
            const data = {
                ...trainingForm,
                hours: trainingForm.hours ? parseInt(trainingForm.hours) : null
            };
            if (editingTraining) {
                await auditApi.updateStaffTraining(editingTraining.id, data);
                showToast('Mesleki eğitim güncellendi.', 'success');
            } else {
                await auditApi.addStaffTraining(editingStaff.id, data);
                showToast('Mesleki eğitim eklendi.', 'success');
            }
            setIsTrainingModalOpen(false);
            const updated = await auditApi.getStaffProfile(editingStaff.id);
            setEditingStaff(updated);
        } catch (error: any) {
            showToast(error.message || 'Hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteTraining = (id: string) => {
        setDeleteTrainingId(id);
    };

    const confirmDeleteTraining = async () => {
        if (!deleteTrainingId) return;
        setLoading(true);
        try {
            await auditApi.deleteStaffTraining(deleteTrainingId);
            showToast('Eğitim kaydı silindi.', 'success');
            if (editingStaff) {
                const updated = await auditApi.getStaffProfile(editingStaff.id);
                setEditingStaff(updated);
            }
            setDeleteTrainingId(null);
        } catch (error: any) {
            showToast(error.message || 'Hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleBulkTrainingSave = async (e: React.FormEvent) => {
        e.preventDefault();
        
        if (!bulkTrainingForm.name.trim() || !bulkTrainingForm.provider.trim() || !bulkTrainingForm.startDate || !bulkTrainingForm.endDate) {
            showToast('Lütfen zorunlu alanları (Eğitim Adı, Sağlayıcı ve Tarihler) doldurun.', 'error');
            return;
        }
        
        if (bulkTrainingForm.participantIds.length === 0) {
            showToast('En az bir personel seçmelisiniz.', 'error');
            return;
        }
        setLoading(true);
        try {
            await auditApi.createTrainingBatch(bulkTrainingForm);
            showToast('Toplu eğitim kaydı oluşturuldu.', 'success');
            setIsBulkTrainingModalOpen(false);
            loadStaff();
        } catch (error: any) {
            showToast(error.message || 'Hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleLeaveSave = async (leaveData: any) => {
        if (!editingStaff) return;
        setLoading(true);
        try {
            if (editingLeave) {
                // EDGE CASE FIX: Eğer izin zaten onaylanmışsa ve tarihler değişiyorsa, statüyü tekrar "Planlandı"ya çek!
                if (leaveData.startDate && leaveData.endDate) {
                    const isDateChanged = new Date(editingLeave.startDate).getTime() !== new Date(leaveData.startDate).getTime() || 
                                          new Date(editingLeave.endDate).getTime() !== new Date(leaveData.endDate).getTime();
                    
                    if (editingLeave.status === 'Onaylandı' && isDateChanged) {
                        leaveData.status = 'Planlandı';
                        showToast('İzin tarihleri değiştiği için onay kaldırılarak "Planlandı" statüsüne çekildi.', 'warning');
                    }
                }
                await auditApi.updateStaffLeave(editingLeave.id, leaveData);
                if (leaveData.status !== 'Planlandı') {
                    showToast('İzin güncellendi.', 'success');
                }
            } else {
                await auditApi.addStaffLeave(editingStaff.id, leaveData);
                showToast('İzin eklendi.', 'success');
            }
            setIsLeaveModalOpen(false);
            const updated = await auditApi.getStaffProfile(editingStaff.id);
            setEditingStaff(updated);
        } catch (error: any) {
            showToast(error.message || 'Hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const [deleteLeaveId, setDeleteLeaveId] = useState<string | null>(null);
    const [approveLeaveId, setApproveLeaveId] = useState<string | null>(null);
    const [rejectLeaveId, setRejectLeaveId] = useState<string | null>(null);
    const [rejectReason, setRejectReason] = useState('');

    const handleDeleteLeave = (id: string) => {
        setDeleteLeaveId(id);
    };

    const handleUpdateLeaveStatus = async (id: string, newStatus: string) => {
        if (!editingStaff) return;
        try {
            setLoading(true);
            await auditApi.updateStaffLeave(id, { status: newStatus });
            showToast(`İzin durumu '${newStatus}' olarak güncellendi.`, 'success');
            const updated = await auditApi.getStaffProfile(editingStaff.id);
            setEditingStaff(updated);
            loadStaff(false);
        } catch (error) {
            console.error('İzin durumu güncellenirken hata:', error);
            showToast(getUserErrorMessage(error, 'Durum güncellenirken bir hata oluştu.'), 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleApproveLeaveSubmit = async () => {
        if (!editingStaff || !approveLeaveId) return;
        try {
            setLoading(true);
            await auditApi.updateStaffLeave(approveLeaveId, { status: 'Onaylandı' });
            showToast(`İzin durumu 'Onaylandı' olarak güncellendi.`, 'success');
            setApproveLeaveId(null);
            const updated = await auditApi.getStaffProfile(editingStaff.id);
            setEditingStaff(updated);
            loadStaff(false);
        } catch (error) {
            console.error('İzin onaylanırken hata:', error);
            showToast(getUserErrorMessage(error, 'Durum güncellenirken bir hata oluştu.'), 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleRejectLeaveSubmit = async () => {
        if (!editingStaff || !rejectLeaveId) return;
        try {
            setLoading(true);
            await auditApi.updateStaffLeave(rejectLeaveId, { status: 'İptal Edildi', managerNote: rejectReason });
            showToast('İzin reddedildi ve gerekçe eklendi.', 'success');
            setRejectLeaveId(null);
            setRejectReason('');
            const updated = await auditApi.getStaffProfile(editingStaff.id);
            setEditingStaff(updated);
            loadStaff(false);
        } catch (error) {
            console.error('İzin reddedilirken hata:', error);
            showToast(getUserErrorMessage(error, 'Durum güncellenirken bir hata oluştu.'), 'error');
        } finally {
            setLoading(false);
        }
    };

    const confirmDeleteLeave = async () => {
        if (!deleteLeaveId || !editingStaff) return;
        setLoading(true);
        try {
            await auditApi.deleteStaffLeave(deleteLeaveId);
            showToast('İzin silindi.', 'success');
            const updated = await auditApi.getStaffProfile(editingStaff.id);
            setEditingStaff(updated);
            setDeleteLeaveId(null);
        } catch (error: any) {
            showToast(error.message || 'Hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const openLeaveModal = (leave?: any) => {
        if (leave) {
            setEditingLeave(leave);
        } else {
            setEditingLeave(null);
        }
        setIsLeaveModalOpen(true);
    };

    const openTrainingModal = (trn?: StaffTraining) => {
        if (trn) {
            setEditingTraining(trn);
            setTrainingForm({
                name: trn.name || trn.title || '',
                provider: trn.provider || '',
                startDate: trn.startDate ? trn.startDate.split('T')[0] : '',
                endDate: trn.endDate ? trn.endDate.split('T')[0] : '',
                hours: trn.hours?.toString() || '',
                description: trn.description || '',
                status: trn.status || 'Tamamlandı'
            });
        } else {
            setEditingTraining(null);
            setTrainingForm({
                name: '',
                provider: '',
                startDate: '',
                endDate: '',
                hours: '',
                description: '',
                status: 'Planlandı'
            });
        }
        setIsTrainingModalOpen(true);
    };

    const handleEducationSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingStaff) return;
        setLoading(true);
        try {
            if (editingEducation) {
                await auditApi.updateStaffEducation(editingEducation.id, educationForm);
                showToast('Eğitim kaydı güncellendi.', 'success');
            } else {
                await auditApi.addStaffEducation(editingStaff.id, educationForm);
                showToast('Eğitim kaydı eklendi.', 'success');
            }
            setIsEducationModalOpen(false);
            const updated = await auditApi.getStaffProfile(editingStaff.id);
            setEditingStaff(updated);
        } catch (error: any) {
            showToast(error.message || 'Hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleDeletePromotion = (id: string) => {
        setDeletePromotionId(id);
    };

    const confirmDeletePromotion = async () => {
        if (!deletePromotionId || !editingStaff) return;
        setLoading(true);
        try {
            await auditApi.deleteStaffPromotion(deletePromotionId);
            showToast('Terfi kaydı silindi.', 'success');
            const updated = await auditApi.getStaffProfile(editingStaff.id);
            setEditingStaff(updated);
            setDeletePromotionId(null);
        } catch (error: any) {
            showToast(error.message || 'Hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteEducation = (id: string) => {
        setDeleteEducationId(id);
    };

    const confirmDeleteEducation = async () => {
        if (!deleteEducationId || !editingStaff) return;
        setLoading(true);
        try {
            await auditApi.deleteStaffEducation(deleteEducationId);
            showToast('Eğitim kaydı silindi.', 'success');
            const updated = await auditApi.getStaffProfile(editingStaff.id);
            setEditingStaff(updated);
            setDeleteEducationId(null);
        } catch (error: any) {
            showToast(error.message || 'Hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const openPromotionModal = (promo?: StaffPromotion) => {
        // Düzeltme: MouseEvent kontrolü — 'type: click' hatasını önler
        const isValidPromo = promo && typeof promo === 'object' && ('title' in promo || 'id' in promo);

        if (isValidPromo) {
            setEditingPromotion(promo);
            setPromotionForm({
                title: promo.title || '',
                previousTitle: promo.previousTitle || editingStaff?.title || '',
                type: promo.type || 'Terfi',
                promotionDate: promo.promotionDate?.split('T')[0] || new Date().toISOString().split('T')[0],
                endDate: promo.endDate?.split('T')[0] || '',
                department: promo.department || '',
                notes: promo.notes || ''
            });

            // Hiyerarşik seçim için üst birimi bul
            if (promo.department) {
                const findParentForDept = (deptName: string): string => '';
                setSelectedParentDept(findParentForDept(promo.department));
            } else {
                setSelectedParentDept('');
            }
        } else {
            setEditingPromotion(null);
            setSelectedParentDept('');
            setPromotionForm({
                title: '',
                previousTitle: editingStaff?.title || '',
                type: 'Terfi',
                promotionDate: new Date().toISOString().split('T')[0],
                endDate: '',
                department: '',
                notes: ''
            });
        }
        setIsPromotionModalOpen(true);
    };

    const openEducationModal = (edu?: StaffEducation) => {
        if (edu) {
            setEditingEducation(edu);
            setEducationForm({
                schoolName: edu.schoolName || '',
                degree: edu.degree || '',
                faculty: edu.faculty || '',
                department: edu.department || '',
                graduationYear: edu.graduationYear?.toString() || ''
            });
        } else {
            setEditingEducation(null);
            setEducationForm({
                schoolName: '',
                degree: '',
                faculty: '',
                department: '',
                graduationYear: ''
            });
        }
        setIsEducationModalOpen(true);
    };

    const handleResumeClick = (staff: AuditStaff) => {
        setSelectedStaffForResume(staff);
        setCreationReason('');
        setIsReasonModalOpen(true);
    };

    const handleConfirmResume = () => {
        if (!creationReason.trim()) {
            showToast('Lütfen oluşturma nedenini belirtin', 'error');
            return;
        }
        setIsReasonModalOpen(false);
        router.push(`/audit/staff/${selectedStaffForResume?.id}/ozgecmis?reason=${encodeURIComponent(creationReason)}`);
    };
    const handleDeleteClick = (id: string) => {
        setDeleteConfirmId(id);
    };

    const confirmDelete = async () => {
        if (deleteConfirmId) {
            setLoading(true);
            try {
                await auditApi.deleteStaff(deleteConfirmId);
                setStaffList(prev => prev.filter(s => s.id !== deleteConfirmId));
                showToast('Personel başarıyla silindi.', 'success');
                setDeleteConfirmId(null);
            } catch (error) {
                console.error('Personel silme hatası:', error);
                showToast(getUserErrorMessage(error, 'Personel silinirken hata oluştu.'), 'error');
            } finally {
                setLoading(false);
            }
        }
    };

    const openModal = async (staff: AuditStaff | null = null, viewMode = false) => {
        setIsViewMode(viewMode);
        if (staff) {
            setLoading(true);
            try {
                const fullProfile = await auditApi.getStaffProfile(staff.id);
                setEditingStaff(fullProfile);
            } catch (error) {
                console.error('Personel profili yükleme hatası:', error);
                setEditingStaff(staff); // Temel veriye dön
            } finally {
                setLoading(false);
            }
        } else {
            setEditingStaff(null);
        }
        setIsModalOpen(true);
    };

    const resetFilters = () => {
        setFilters({ title: [], status: [], hireYear: [], certifications: [], skills: [] });
        setSearchTerm('');
    };

    // Dinamik filtre seçenekleri
    const hireYears = Array.from(new Set(staffList.map(s => s.hireDate ? new Date(s.hireDate).getFullYear().toString() : '').filter(Boolean))).sort((a, b) => b.localeCompare(a));

    // Filtreleme mantığı
    const filteredStaff = staffList.filter(staff => {
        // API 'name' dönerse ismi güvenli şekilde ayır
        const firstName = String(staff.firstName || staff.name?.split(' ')[0] || '');
        const lastName = String(staff.lastName || staff.name?.split(' ').slice(1).join(' ') || '');
        const fullName = String(staff.name || `${firstName} ${lastName}`);

        const matchesSearch =
            fullName.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR')) ||
            (staff.title || '').toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR')) ||
            (staff.employeeId || staff.registerNumber || '').includes(searchTerm);

        const matchesTitle = filters.title.length === 0 || filters.title.includes(staff.title);
        const matchesStatus = filters.status.length === 0 || filters.status.includes(staff.status);
        
        const staffHireYear = staff.hireDate ? new Date(staff.hireDate).getFullYear().toString() : '';
        const matchesHireYear = filters.hireYear.length === 0 || filters.hireYear.includes(staffHireYear);

        const certifications = staff.certifications as any;
        const staffCerts = Array.isArray(certifications) 
            ? certifications.map((c: any) => typeof c === 'object' ? c.value || c.label : c) 
            : (typeof certifications === 'string' && certifications.trim() !== ''
                ? (certifications.startsWith('[') 
                    ? (() => { try { return JSON.parse(certifications).map((c:any) => typeof c === 'object' ? c.value || c.label : c); } catch { return []; } })()
                    : certifications.split(',').map(c => c.trim()))
                : []);
        const matchesCerts = !filters.certifications || filters.certifications.length === 0 || filters.certifications.some(c => staffCerts.includes(c));

        const skills = staff.skills as any;
        const staffSkills = Array.isArray(skills) 
            ? skills.map((c: any) => typeof c === 'object' ? c.value || c.label : c) 
            : (typeof skills === 'string' && skills.trim() !== ''
                ? (skills.startsWith('[') 
                    ? (() => { try { return JSON.parse(skills).map((c:any) => typeof c === 'object' ? c.value || c.label : c); } catch { return []; } })()
                    : skills.split(',').map(c => c.trim()))
                : []);
        const matchesSkills = !filters.skills || filters.skills.length === 0 || filters.skills.some(s => staffSkills.includes(s));

        return matchesSearch && matchesTitle && matchesStatus && matchesHireYear && matchesCerts && matchesSkills;
    });

    const handleExport = () => {
        auditApi.exportToExcel(filteredStaff, 'Personel_Listesi');
        showToast('Personel listesi dışa aktarıldı.', 'info');
    };

    if (isUnit && !isAuditor) {
        return <AccessDenied />;
    }

    if (loading && staffList.length === 0) {
        return (
            <div className="flex items-center justify-center h-64">
                <LoadingState message="Kadro bilgileri yükleniyor..." />
            </div>
        );
    }


    const pageContent = (
        <div className="space-y-6">
            <StaffTabs />
            <PageHeader title="Denetim Ekibi" subtitle="Personel listesi, kaynak planlama, yetkinlik matrisi ve uyum süreçleri" />
            
            <PageToolbar
                searchPlaceholder="İsim, sicil, unvan veya rol ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={() => loadStaff(false)}
                showExportButton={true}
                onExportClick={() => { auditApi.exportToExcel(filteredStaff, 'Teftiş Kurulu Personeli'); }}
                showAddButton={canManage}
                onAddClick={() => {
                    setEditingStaff(null);
                    setIsModalOpen(true);
                }}
                addButtonText="Yeni Personel Ekle"
                filters={
                    <DataFilterPanel
                        data={staffList}
                        onClear={() => { setFilters({ title: [], status: [], hireYear: [], certifications: [], skills: [] }); setSearchTerm(''); }}
                        fields={[
                            {
                                id: 'title',
                                label: 'Unvan',
                                accessor: 'title',
                                value: filters.title,
                                onChange: (val) => setFilters({ ...filters, title: val }),
                                baseOptions: TITLES.map(t => ({ value: t, label: t })),
                            },
                            {
                                id: 'certifications',
                                label: 'Sertifikalar',
                                accessor: (s: any) => {
                                    const certs = s.certifications;
                                    if (Array.isArray(certs)) return certs.map((c: any) => typeof c === 'object' ? c.value || c.label : c);
                                    if (typeof certs === 'string' && certs.trim()) {
                                        if (certs.startsWith('[')) { try { return JSON.parse(certs).map((c: any) => typeof c === 'object' ? c.value || c.label : c); } catch { return []; } }
                                        return certs.split(',').map((c: string) => c.trim());
                                    }
                                    return [];
                                },
                                value: filters.certifications,
                                onChange: (val) => setFilters({ ...filters, certifications: val }),
                                baseOptions: [
                                    { value: 'Bilgi Sistemleri Bağımsız Denetim', label: 'Bilgi Sistemleri Bağımsız Denetim' },
                                    { value: 'CFE', label: 'CFE' }, { value: 'CIA', label: 'CIA' }, { value: 'CISA', label: 'CISA' },
                                    { value: 'CISM', label: 'CISM' }, { value: 'CPA', label: 'CPA' }, { value: 'CRISC', label: 'CRISC' },
                                    { value: 'CRMA', label: 'CRMA' }, { value: 'Bilgi Güvenliği Başdenetçisi', label: 'Bilgi Güvenliği Başdenetçisi' },
                                    { value: 'Mevzuat Uyum Görevlisi', label: 'Mevzuat Uyum Görevlisi' }, { value: 'SMMM', label: 'SMMM' },
                                    { value: 'Sermaye Piyasaları Düzey 3', label: 'Sermaye Piyasaları Düzey 3' }
                                ],
                            },
                            {
                                id: 'hireYear',
                                label: 'İşe Giriş Yılı',
                                accessor: (s: any) => (s.hireDate ? new Date(s.hireDate).getFullYear().toString() : ''),
                                value: filters.hireYear,
                                onChange: (val) => setFilters({ ...filters, hireYear: val }),
                                baseOptions: hireYears.map(y => ({ value: y, label: y })),
                            },
                            {
                                id: 'status',
                                label: 'Durum',
                                accessor: 'status',
                                value: filters.status,
                                onChange: (val) => setFilters({ ...filters, status: val }),
                                baseOptions: [{ value: 'Aktif', label: 'Aktif' }, { value: 'İzinli', label: 'İzinli' }, { value: 'Pasif', label: 'Pasif' }],
                            },
                        ]}
                    />
                }
                rightActions={
                    <div className="flex gap-2">
                        <Button 
                            variant="secondary" 
                            leftIcon={<Award size={18} />}
                            onClick={() => router.push('/audit/staff/cpe')}
                        >
                            Eğitim Raporu
                        </Button>
                        <Button 
                            variant="secondary" 
                            leftIcon={<Shield size={18} />}
                            onClick={() => router.push('/audit/staff/skills')}
                        >
                            Yetkinlikler
                        </Button>
                        {canManage && (
                            <Button variant="secondary" onClick={() => { setBulkTrainingForm({ name: '', provider: '', hours: undefined, startDate: new Date().toISOString().split('T')[0], endDate: new Date().toISOString().split('T')[0], status: 'Tamamlandı', participantIds: [] as string[] }); setIsBulkTrainingModalOpen(true); }} className="border-primary/20 text-primary hover:bg-primary/5" leftIcon={<ShieldCheck size={18} />}>
                                Toplu Eğitim
                            </Button>
                        )}
                    </div>
                }
            />

            <DataTable
                columns={[
                    {
                        key: 'name',
                        header: 'Personel',
                        type: 'user',
                        align: 'left' as const,
                        sortable: true,
                        width: '250px'
                    },
                    {
                        key: 'title',
                        header: 'Unvan ve Sertifikalar',
                        sortable: true,
                        width: '250px',
                        render: (staff: AuditStaff) => (
                            <div className="flex flex-col">
                                <div className="flex items-center gap-2">
                                    <Shield size={14} className="text-primary/60 shrink-0" />
                                    <span className="font-medium text-gray-700">{String(staff.title || '')}</span>
                                </div>
                                {staff.certifications && staff.certifications.filter((c: string) => c && c.trim() && c.trim() !== '[]' && c.trim() !== '""').length > 0 && (
                                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                        {staff.certifications.filter((c: string) => c && c.trim() && c.trim() !== '[]' && c.trim() !== '""').map((cert: string, i: number) => (
                                            <Badge key={i} variant="success" size="sm">
                                                {cert}
                                            </Badge>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )
                    },
                    {
                        key: 'hireDate',
                        header: 'İşe Giriş',
                        sortable: true,
                        width: '150px',
                        type: 'date'
                    },
                    {
                        key: 'contact',
                        header: 'İletişim',
                        width: '220px',
                        render: (staff: AuditStaff) => (
                            <div className="flex flex-col gap-1 text-sm text-gray-600">
                                <div className="flex items-center gap-2">
                                    <Mail size={14} className="text-gray-400 shrink-0" />
                                    <OverflowTooltip content={String(staff.email || '')} className="text-gray-600 max-w-[170px]">
                                        {String(staff.email || '')}
                                    </OverflowTooltip>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Phone size={14} className="text-gray-400" />
                                    <span>{formatPhone(String(staff.phone || ''))}</span>
                                </div>
                            </div>
                        )
                    },
                    {
                        key: 'status',
                        header: 'Durum',
                        sortable: true,
                        width: '120px',
                        type: 'status'
                    },
                    {
                        key: 'actions',
                        header: 'İşlemler',
                        width: '120px',
                        align: 'center',
                        render: (staff: AuditStaff) => (
                            <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                                <TableActions items={[
                                    { label: 'Detayı İncele', icon: Eye, onClick: () => openModal(staff, true) },
                                    ...(canManage || user?.id === staff.id ? [{ label: 'Düzenle', icon: Edit2, onClick: () => openModal(staff, false) }] : [])
                                ]} />
                            </div>
                        )
                    }
                ]}
                data={filteredStaff}
                loading={loading}
                rowKey="id"
                paginated={true}
                itemsPerPage={10}
                itemUnit="personel"
                emptyIcon={Users}
                emptyTitle="Personel Kaydı Bulunamadı"
                emptyDescription="Arama kriterlerinize uygun veya sistemde kayıtlı bir personel bulunmuyor."
                className="shadow-sm border border-gray-100"
                searchTerm={searchTerm}
                hasActiveFilters={Boolean(searchTerm.trim() !== '' || (filters.title || []).length > 0 || (filters.status || []).length > 0 || (filters.hireYear || []).length > 0 || (filters.certifications || []).length > 0 || (filters.skills || []).length > 0)}
                onClearFilters={() => {
                    setSearchTerm('');
                    setFilters({ title: [], status: [], hireYear: [], certifications: [], skills: [] });
                }}
            />

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={(
                    <div className="flex items-center gap-3">
                        {editingStaff && (
                            <div className="w-8 h-8 rounded-full overflow-hidden border border-primary/20 bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
                                {getPhotoUrl(editingStaff.photoUrl) ? (
                                    <img src={getPhotoUrl(editingStaff.photoUrl)!} alt="" className="w-full h-full object-cover" />
                                ) : (
                                    String(editingStaff.firstName || '?').substring(0, 1)
                                )}
                            </div>
                        )}
                        <span>{isViewMode ? 'Personel Detayı' : (editingStaff ? 'Personel Düzenle' : 'Yeni Personel Ekle')}</span>
                    </div>
                )}
                size="xl"
                footer={isViewMode ? (
                    <div className="flex justify-between w-full">
                        <div className="flex gap-2">
                            {canManage && (
                                <Button variant="danger" onClick={() => { setIsModalOpen(false); handleDeleteClick(editingStaff?.id || ''); }}>
                                    Sil
                                </Button>
                            )}
                        </div>
                        <div className="flex gap-2">
                            <Button variant="outline" onClick={() => { if(editingStaff) handleResumeClick(editingStaff); }}>
                                Özgeçmiş
                            </Button>
                            {canEditStaff && <Button variant="secondary" onClick={() => setIsViewMode(false)}>Düzenle</Button>}
                            <Button variant="primary" onClick={() => setIsModalOpen(false)}>
                                Kapat
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="flex justify-end gap-3 w-full">
                        <Button
                            variant="secondary"
                            onClick={() => setIsModalOpen(false)}
                            disabled={loading}
                        >
                            İptal
                        </Button>
                        <Button
                            type="submit"
                            form="staff-form"
                            disabled={loading}
                            isLoading={loading}
                        >
                            {editingStaff ? 'Güncelle' : 'Kaydet'}
                        </Button>
                    </div>
                )}
            >
                <div className="mb-6 overflow-x-auto pb-1.5 scrollbar-thin scrollbar-thumb-gray-200 scrollbar-track-transparent -mx-6 px-6">
                    <SegmentedTabs
                        tabs={[
                            { id: 'general', label: 'Genel Bilgiler', icon: Users },
                            ...(editingStaff ? [
                                { id: 'career', label: 'Kariyer Geçmişi', icon: TrendingUp },
                                { id: 'experience', label: 'Deneyim (Özgeçmiş)', icon: Briefcase },
                                { id: 'education', label: 'Eğitim Bilgileri', icon: Calendar },
                                { id: 'trainings', label: 'Mesleki Eğitim', icon: ShieldCheck },
                                { id: 'leaves', label: 'İzinler ve Vekalet', icon: Clock },
                                { id: 'independence', label: 'Bağımsızlık Beyanı', icon: Shield }
                            ] : [])
                        ]}
                        activeTab={activeTab}
                        onChange={setActiveTab}
                    />
                </div>

                <form id="staff-form" onSubmit={handleSave} className="space-y-4">
                    {activeTab === 'general' && (
                        <div className="space-y-4 animate-in fade-in slide-in-from-left-4 duration-300">
                            <div className="flex flex-col md:flex-row gap-6 mb-6">
                                <div className="flex-shrink-0 flex flex-col gap-4">
                                    <div
                                        className={`w-36 h-36 rounded-2xl bg-gray-50 border-2 border-dashed border-gray-300 flex flex-col items-center justify-center text-gray-400 overflow-hidden relative transition-all ${!isViewMode ? 'hover:border-primary hover:bg-primary/5 cursor-pointer group' : ''}`}
                                        onClick={handlePhotoClick}
                                        title={!isViewMode ? "Fotoğraf yüklemek için tıklayın" : ""}
                                    >
                                        {getPhotoUrl(formData.photoUrl) ? (
                                            <img
                                                src={getPhotoUrl(formData.photoUrl)!}
                                                alt="Profil"
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <>
                                                <Users size={40} className="mb-2 text-gray-300" />
                                                <span className="text-xs font-medium text-gray-500 text-center px-2">Fotoğraf Yükle</span>
                                            </>
                                        )}
                                        {!isViewMode && (
                                            <div className="absolute inset-0 bg-slate-700/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                                <Edit2 size={24} className="text-white" />
                                            </div>
                                        )}
                                    </div>
                                    <FormInput
                                        type="file"
                                        ref={fileInputRef}
                                        className="hidden"
                                        accept="image/*"
                                        onChange={handlePhotoChange}
                                    />

                                    <div className="w-36">
                                        <FormInput
                                            label="Sicil No"
                                            name="employeeId"
                                            type="text"
                                            value={formData.employeeId || ''}
                                            onChange={e => setFormData({ ...formData, employeeId: e.target.value })}
                                            required
                                            disabled={isViewMode || !canManage}
                                            placeholder="S12345"
                                        />
                                    </div>
                                </div>

                                <div className="flex-1 space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <FormInput label="Ad" name="firstName" type="text" value={formData.firstName || ''} onChange={e => setFormData({ ...formData, firstName: e.target.value })} required disabled={isViewMode || !canEditStaff} />
                                        <FormInput label="Soyad" name="lastName" type="text" value={formData.lastName || ''} onChange={e => setFormData({ ...formData, lastName: e.target.value })} required disabled={isViewMode || !canEditStaff} />
                                    </div>
                                    <FormInput label="E-posta" name="email" type="email" value={formData.email || ''} onChange={e => setFormData({ ...formData, email: e.target.value })} required disabled={isViewMode || !canManage} />

                                    <div className="grid grid-cols-2 gap-4">
                                        <FormInput label="Telefon" name="phone" type="tel" value={formData.phone || ''} onChange={e => setFormData({ ...formData, phone: e.target.value })} disabled={isViewMode || !canEditStaff} />
                                        <FormField label="İşe Giriş Tarihi">
                                            <DatePicker 
                                                value={formData.hireDate || ''} 
                                                onChange={(val) => setFormData({ ...formData, hireDate: val })} 
                                                disabled={isViewMode || !canManage} 
                                            />
                                        </FormField>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <FormField label="Unvan">
                                            <CustomSelect
                                                value={formData.title}
                                                onChange={val => setFormData({ ...formData, title: val })}
                                                options={TITLES.map(t => ({ value: t, label: t }))}
                                                disabled={isViewMode || !canManage}
                                                placeholder="Seçiniz..."
                                            />
                                        </FormField>
                                        <FormField label="Rol">
                                            <CustomSelect
                                                value={formData.role}
                                                onChange={val => setFormData({ ...formData, role: val })}
                                                options={STAFF_ROLES.map(r => ({ value: r, label: r }))}
                                                disabled={isViewMode || !canManage}
                                                placeholder="Seçiniz..."
                                            />
                                        </FormField>
                                    </div>

                                    <FormField label="Durum">
                                        <CustomSelect
                                            value={formData.status}
                                            onChange={val => setFormData({ ...formData, status: val })}
                                            options={[
                                                { value: "Aktif", label: "Aktif" },
                                                { value: "Pasif", label: "Pasif" }
                                            ]}
                                            disabled={isViewMode || !canManage}
                                        />
                                        <p className="text-xs text-gray-500 mt-1">
                                            Not: Personel izindeyse "İzinli" durumu sistem tarafından otomatik hesaplanıp gösterilir.
                                        </p>
                                    </FormField>
                                </div>
                            </div>
                            
                            {formData.status === 'Pasif' && (
                                <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                                    <FormField label="Pasiflik Nedeni">
                                        <CustomSelect
                                            value={formData.passiveReason || ''}
                                            onChange={(val) => setFormData({ ...formData, passiveReason: val as string })}
                                            options={[
                                                { value: "Geçici Görevlendirme", label: "Geçici Görevlendirme" },
                                                { value: "İstifa (Kendi İsteği)", label: "İstifa (Kendi İsteği)" },
                                                { value: "İşveren Feshi (Şirket Çıkardı)", label: "İşveren Feshi (Şirket Çıkardı)" },
                                                { value: "Emeklilik", label: "Emeklilik" },
                                                { value: "Diğer", label: "Diğer" }
                                            ]}
                                            disabled={isViewMode || !canManage}
                                        />
                                    </FormField>

                                    {formData.passiveReason === 'Geçici Görevlendirme' && (
                                        <div className="space-y-4 animate-in slide-in-from-top-2 duration-200 pt-2">
                                            <FormField label="Görevlendirildiği Birim">
                                                <CustomSelect
                                                    value={formData.temporaryUnit || ''}
                                                    onChange={(val) => setFormData({ ...formData, temporaryUnit: val as string })}
                                                    options={getNestedDepartmentOptions()}
                                                    disabled={isViewMode || !canManage}
                                                    placeholder="Birim Seçiniz"
                                                />
                                            </FormField>
                                            <div className="grid grid-cols-2 gap-4">
                                                <FormField label="Başlangıç Tarihi">
                                                    <DatePicker
                                                        value={formData.temporaryStartDate || ''}
                                                        onChange={(val) => setFormData({ ...formData, temporaryStartDate: val })}
                                                        disabled={isViewMode || !canManage}
                                                    />
                                                </FormField>
                                                <FormField label="Bitiş Tarihi">
                                                    <DatePicker
                                                        value={formData.temporaryEndDate || ''}
                                                        onChange={(val) => setFormData({ ...formData, temporaryEndDate: val })}
                                                        disabled={isViewMode || !canManage}
                                                    />
                                                </FormField>
                                            </div>
                                            <FormField label="Görevlendirme Detayı ve Açıklamalar">
                                                <FormTextarea
                                                    value={formData.temporaryAssignmentDetails || ''}
                                                    onChange={(e) => setFormData({ ...formData, temporaryAssignmentDetails: e.target.value })}
                                                    disabled={isViewMode || !canManage}
                                                    placeholder="Örn: Kredi Tahsis Birimi'ne Kıdemli Uzman unvanıyla, süreç optimizasyonu projesine destek amacıyla 6 aylığına görevlendirilmiştir."
                                                />
                                            </FormField>
                                        </div>
                                    )}

                                    {formData.passiveReason === 'Diğer' && (
                                        <div className="animate-in slide-in-from-top-2 duration-200 pt-2">
                                            <FormField label="Lütfen 'Diğer' nedenini açıklayınız" required>
                                                <FormTextarea
                                                    value={formData.otherPassiveReasonDetails || ''}
                                                    onChange={(e) => setFormData({ ...formData, otherPassiveReasonDetails: e.target.value })}
                                                    disabled={isViewMode || !canManage}
                                                />
                                            </FormField>
                                        </div>
                                    )}

                                    {formData.passiveReason && formData.passiveReason !== 'Geçici Görevlendirme' && (
                                        <div className="animate-in slide-in-from-top-2 duration-200 pt-2">
                                            <FormField label="Çıkış / Ayrılış Tarihi">
                                                <DatePicker
                                                    value={formData.departureDate || ''}
                                                    onChange={(val) => setFormData({ ...formData, departureDate: val })}
                                                    disabled={isViewMode || !canManage}
                                                />
                                            </FormField>
                                        </div>
                                    )}
                                </div>
                            )}

                            <FormField label="Özet">
                                <FormTextarea
                                    className="min-h-[100px]"
                                    value={formData.summary || ''}
                                    onChange={e => setFormData({ ...formData, summary: e.target.value })}
                                    disabled={isViewMode || !canEditStaff}
                                    placeholder="Personel hakkında genel özet bilgisi..."
                                />
                            </FormField>

                            <div className="grid grid-cols-2 gap-4">
                                <FormField label="Sertifikalar">
                                    <CustomSelect
                                        isMulti={true}
                                        isCreatable={true}
                                        disabled={isViewMode || !canEditStaff}
                                        value={(() => {
                                            const raw = formData.certifications;
                                            if (!raw) return [];
                                            let parsed = Array.isArray(raw) ? raw : [];
                                            if (typeof raw === 'string' && raw.trim() !== '') {
                                                if (raw.startsWith('[')) {
                                                    try { parsed = JSON.parse(raw); } catch(e) {}
                                                } else {
                                                    parsed = raw.split(',').map(c => c.trim()).filter(Boolean);
                                                }
                                            }
                                            return parsed.map((c: any) => typeof c === 'object' ? (c.value || c.label || '') : c).filter(Boolean);
                                        })()}
                                        onChange={(val) => setFormData({ ...formData, certifications: Array.isArray(val) ? val.join(', ') : val })}
                                        options={[
                                            { value: 'Bilgi Sistemleri Bağımsız Denetim', label: 'Bilgi Sistemleri Bağımsız Denetim (SPL)' },
                                            { value: 'CFE', label: 'CFE (Certified Fraud Examiner)' },
                                            { value: 'CIA', label: 'CIA (Certified Internal Auditor)' },
                                            { value: 'CISA', label: 'CISA (Certified Information Systems Auditor)' },
                                            { value: 'CISM', label: 'CISM (Certified Information Security Manager)' },
                                            { value: 'CPA', label: 'CPA (Certified Public Accountant)' },
                                            { value: 'CRISC', label: 'CRISC (Risk and Information Systems Control)' },
                                            { value: 'CRMA', label: 'CRMA (Risk Management Assurance)' },
                                            { value: 'ISO 27001', label: 'ISO 27001' },
                                            { value: 'MASAK Uyum Görevlisi', label: 'MASAK Uyum Görevlisi' },
                                            { value: 'SMMM', label: 'SMMM (Serbest Muhasebeci Mali Müşavir)' },
                                            { value: 'SPL Düzey 3', label: 'SPL Düzey 3' }
                                        ]}
                                    />
                                </FormField>
                                <FormField label="Yabancı Dil(ler) ve Seviyesi">
                                    <CustomSelect
                                        isMulti={true}
                                        isCreatable={true}
                                        disabled={isViewMode || !canEditStaff}
                                        value={(() => {
                                            const raw = formData.languages;
                                            if (!raw) return [];
                                            let parsed = Array.isArray(raw) ? raw : [];
                                            if (typeof raw === 'string' && raw.trim() !== '') {
                                                if (raw.startsWith('[')) {
                                                    try { parsed = JSON.parse(raw); } catch(e) {}
                                                } else {
                                                    parsed = raw.split(',').map((l: string) => l.trim()).filter(Boolean);
                                                }
                                            }
                                            return parsed.map((l: any) => typeof l === 'object' ? (l.value || l.label || '') : l).filter(Boolean);
                                        })()}
                                        onChange={(val) => {
                                            if (Array.isArray(val)) {
                                                // Akıllı çatışma önleme: Aynı dilin iki farklı seviyesi seçilemez.
                                                // Son seçilen seviye, o dilin önceki seviyesini ezer.
                                                const languageMap = new Map<string, string>();
                                                val.forEach(item => {
                                                    // Normalize base language name (e.g. "İngilizce - İleri" or "ingilizce orta" -> "ingilizce")
                                                    const langKey = item.split('-')[0].trim().split(' ')[0].toLocaleLowerCase('tr-TR');
                                                    languageMap.set(langKey, item);
                                                });
                                                const finalValues = Array.from(languageMap.values());
                                                setFormData({ ...formData, languages: finalValues.join(', ') });
                                            } else {
                                                setFormData({ ...formData, languages: val as string });
                                            }
                                        }}
                                        options={[
                                            { value: 'İngilizce - İleri (C1/C2)', label: 'İngilizce - İleri (C1/C2)' },
                                            { value: 'İngilizce - Orta (B1/B2)', label: 'İngilizce - Orta (B1/B2)' },
                                            { value: 'İngilizce - Temel (A1/A2)', label: 'İngilizce - Temel (A1/A2)' },
                                            { value: 'Almanca - İleri (C1/C2)', label: 'Almanca - İleri (C1/C2)' },
                                            { value: 'Almanca - Orta (B1/B2)', label: 'Almanca - Orta (B1/B2)' },
                                            { value: 'Fransızca - İleri (C1/C2)', label: 'Fransızca - İleri (C1/C2)' },
                                            { value: 'Rusça - İleri (C1/C2)', label: 'Rusça - İleri (C1/C2)' },
                                            { value: 'Arapça - İleri (C1/C2)', label: 'Arapça - İleri (C1/C2)' }
                                        ]}
                                        placeholder="Dil ve seviye seçiniz..."
                                    />
                                </FormField>
                            </div>
                            
                            <FormField label="Yetkinlikler">
                                <div className="p-3 bg-primary/5 border border-primary/20 rounded-xl flex flex-col gap-2 min-h-[42px] justify-center transition-colors">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <Shield className="text-primary" size={16} />
                                            <span className="text-sm text-primary font-medium">
                                                Yetkinlikler, <span className="font-bold border-b border-primary/30 cursor-pointer hover:border-primary transition-colors" onClick={() => { setIsModalOpen(false); router.push('/audit/staff/skills'); }}>Yetkinlik Matrisi</span> üzerinden takip edilmektedir.
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </FormField>
                        </div>
                    )}

                    {activeTab === 'career' && editingStaff && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                            {/* Başlık ve Buton */}
                            <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl border border-gray-100">
                                <div>
                                    <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                                        <TrendingUp size={18} className="text-primary" /> Kariyer Geçmişi
                                    </h3>
                                    <p className="text-xs text-gray-500">Terfi, atama ve kurum içi görev değişiklikleri.</p>
                                </div>
                                {!isViewMode && canManage && (
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        onClick={() => openPromotionModal()}
                                    >
                                        <Plus size={14} className="mr-1.5" /> Kariyer Kaydı Ekle
                                    </Button>
                                )}
                            </div>

                            <div className="relative pl-6 before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-0.5 before:bg-gray-100 space-y-8">
                                {/* Mevcut Unvan */}
                                <div className="relative">
                                    <div className="absolute -left-[31px] top-1.5 w-4 h-4 rounded-full bg-primary ring-4 ring-white shadow-sm"></div>
                                    <div className="bg-white p-4 rounded-xl border border-primary/20 shadow-sm relative overflow-hidden">
                                        <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full -mr-16 -mt-16"></div>
                                        <div className="flex justify-between items-start relative z-10">
                                            <div>
                                                <div className="text-xs font-bold text-primary">Mevcut Unvan</div>
                                                <div className="text-xl font-bold text-gray-900 mt-1">{editingStaff.title}</div>
                                            </div>
                                            <StatusBadge value="Aktif" />
                                        </div>
                                        <div className="text-sm text-gray-600 flex items-center gap-4 mt-3">
                                            <span className="flex items-center gap-1.5">
                                                <Calendar size={14} className="text-gray-400" />
                                                {editingStaff.promotions && editingStaff.promotions.length > 0
                                                    ? formatDate(editingStaff.promotions[0].promotionDate)
                                                    : formatDate(editingStaff.hireDate)} - Günümüz
                                            </span>
                                            <span className="flex items-center gap-1.5 font-medium text-primary bg-primary/5 px-2 py-0.5 rounded">
                                                <History size={14} />
                                                {(() => {
                                                    const startDateStr = editingStaff.promotions && editingStaff.promotions.length > 0
                                                        ? editingStaff.promotions[0].promotionDate
                                                        : editingStaff.hireDate;

                                                    if (!startDateStr) return '-';

                                                    const start = new Date(startDateStr);
                                                    if (isNaN(start.getTime())) return '-';

                                                    const now = new Date();
                                                    const months = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
                                                    return months >= 12
                                                        ? `${Math.floor(months / 12)} Yıl ${months % 12 > 0 ? months % 12 + ' Ay' : ''}`
                                                        : `${months || 1} Ay`;
                                                })()}
                                            </span>
                                        </div>


                                    </div>

                                </div>

                                {/* Geçmiş Dönemler */}
                                {editingStaff.promotions?.map((promo: any, index: number) => {
                                    const prevTitle = promo.previousTitle || 'İşe Giriş Unvanı';

                                    return (
                                        <div key={promo.id || index} className="relative">
                                            <div className="absolute -left-[38px] top-1.5 w-4 h-4 rounded-full bg-gray-200 ring-4 ring-white shadow-sm group-hover:bg-primary/40 transition-colors"></div>
                                            <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 hover:bg-white hover:shadow-md transition-all">
                                                <div className="flex items-center gap-3 text-xs font-medium text-gray-400 mb-2">
                                                    <span>{prevTitle}</span>
                                                    <ArrowRight size={12} className="text-gray-300" />
                                                    <span className="text-gray-600 font-bold">{promo.title}</span>
                                                    <div className="ml-auto">
                                                        <StatusBadge value={promo.type || 'Terfi'} />
                                                    </div>
                                                </div>
                                                <div className="flex justify-between items-end">
                                                    <div className="text-sm text-gray-500 flex items-center gap-3">
                                                        <span className="flex items-center gap-1.5">
                                                            <Calendar size={14} />
                                                            {formatDate(promo.promotionDate)}
                                                            {promo.endDate && ` - ${formatDate(promo.endDate)}`}
                                                        </span>
                                                    </div>
                                                    {!isViewMode && canManage && (
                                                        <div className="flex gap-2">
                                                            <TableActions items={[
                                                                { label: 'Düzenle', icon: Edit2, onClick: () => openPromotionModal(promo) },
                                                                { label: 'Sil', icon: Trash2, variant: 'danger' as const, onClick: () => handleDeletePromotion(promo.id) }
                                                            ]} />
                                                        </div>
                                                    )}
                                                </div>
                                                {promo.notes && (
                                                    <div className="mt-3 text-sm text-gray-600 bg-white/50 p-2 rounded-lg border border-gray-100 italic">
                                                        "{promo.notes}"
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}

                                {/* Kuruma Giriş */}
                                <div className="relative">
                                    <div className="absolute -left-[38px] top-1.5 w-4 h-4 rounded-full bg-gray-100 ring-4 ring-white shadow-sm"></div>
                                    <div className="text-sm text-gray-500 py-2">
                                        <span className="font-bold text-gray-800">Kuruma Giriş</span>
                                        <span className="mx-2">•</span>
                                        <span>{formatDate(editingStaff.hireDate)}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* İzinler & Vekalet Sekmesi */}
                    {activeTab === 'leaves' && editingStaff && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                            <div className="flex justify-between items-center bg-slate-50 p-4 rounded-xl border border-slate-100">
                                <div>
                                    <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                                        <Clock className="text-primary" size={18} />
                                        İzin ve Vekalet Yönetimi
                                    </h3>
                                    <p className="text-sm text-gray-500 mt-1">Personelin izin planlaması ve yetki devri detayları</p>
                                </div>
                                {canManage && (
                                    <Button type="button" size="sm" onClick={() => openLeaveModal()} leftIcon={<Plus size={16} />}>
                                        İzin Planla
                                    </Button>
                                )}
                            </div>

                            {(!editingStaff.leaves || editingStaff.leaves.length === 0) ? (
                                <EmptyState
                                    icon={Clock}
                                    title="İzin Kaydı Bulunmuyor"
                                    description="Bu personele ait herhangi bir izin kaydı bulunamadı."
                                    action={canManage ? {
                                        label: 'İlk İzni Planla',
                                        onClick: () => openLeaveModal()
                                    } : undefined}
                                />
                            ) : (
                                <div className="space-y-4">
                                    {editingStaff.leaves.map((leave: any) => (
                                        <div key={leave.id} className="bg-white border border-slate-200 rounded-xl p-5 hover:border-primary/30 transition-colors shadow-sm">
                                            <div className="flex justify-between items-start mb-4">
                                                <div>
                                                    <h4 className="font-semibold text-gray-800">{leave.type}</h4>
                                                    <div className="flex items-center gap-3 mt-2 text-sm text-gray-600">
                                                        <span className="flex items-center gap-1"><Calendar size={14} /> {formatDate(leave.startDate)} - {formatDate(leave.endDate)}</span>
                                                        <StatusBadge value={leave.status} />
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    {canManage && (
                                                        <TableActions
                                                            items={[
                                                                ...(leave.status === 'Planlandı' ? [
                                                                    {
                                                                        label: 'Onayla',
                                                                        icon: CheckCircle,
                                                                        onClick: () => setApproveLeaveId(leave.id),
                                                                    }
                                                                ] : []),
                                                                ...(leave.status !== 'İptal Edildi' ? [
                                                                    {
                                                                        label: 'İptal Et',
                                                                        icon: X,
                                                                        onClick: () => setRejectLeaveId(leave.id),
                                                                    }
                                                                ] : []),
                                                                {
                                                                    label: 'Düzenle',
                                                                    icon: Edit2,
                                                                    onClick: () => openLeaveModal(leave),
                                                                    variant: 'default'
                                                                },
                                                                {
                                                                    label: 'Sil',
                                                                    icon: Trash2,
                                                                    onClick: () => handleDeleteLeave(leave.id),
                                                                    variant: 'danger'
                                                                }
                                                            ]}
                                                        />
                                                    )}
                                                </div>
                                            </div>
                                            {(leave.proxyUserId || leave.description) && (
                                                <div className="mt-4 pt-4 border-t border-slate-100 bg-slate-50/50 rounded-lg p-3 grid grid-cols-2 gap-4 text-sm">
                                                    {leave.proxyUser && (
                                                        <div>
                                                            <span className="text-gray-500 block mb-1">Vekalet Eden Kişi</span>
                                                            <span className="font-medium text-gray-800">{leave.proxyUser.displayName || leave.proxyUser.username}</span>
                                                        </div>
                                                    )}
                                                    {leave.description && (
                                                        <div className={!leave.proxyUser ? "col-span-2" : ""}>
                                                            <span className="text-gray-500 block mb-1">Açıklama</span>
                                                            <span className="text-gray-700">{leave.description}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Bağımsızlık ve Objektiflik Beyanı Sekmesi */}
                    {activeTab === 'independence' && editingStaff && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                            {/* Başlık ve Butonlar */}
                            <div className="flex justify-between items-center bg-slate-50 p-4 rounded-xl border border-slate-100">
                                <div>
                                    <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                                        <Shield size={18} className="text-indigo-600" /> Bağımsızlık ve Objektiflik Beyanı
                                    </h3>
                                    <p className="text-xs text-gray-500">İç denetim mesleki etik ve bağımsızlık ilkelerine uyum beyanları.</p>
                                </div>
                                {!isDeclaring && user?.id === editingStaff.id && (
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        onClick={() => setIsDeclaring(true)}
                                    >
                                        <Plus size={14} className="mr-1.5" /> Yeni Beyan Doldur
                                    </Button>
                                )}
                            </div>

                            {/* DOLDURMA FORMU (Dış form içinde nested form olmaması için div kullanıldı) */}
                            {isDeclaring ? (
                                <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-6 animate-in fade-in duration-200">
                                    <div className="flex justify-between items-center border-b pb-3">
                                        <h4 className="font-bold text-gray-800 flex items-center gap-2">
                                            <FileText size={16} className="text-primary" /> {new Date().getFullYear()} Yılı Yıllık Bağımsızlık Beyanı
                                        </h4>
                                        <Button 
                                            type="button" 
                                            variant="ghost"
                                            size="sm"
                                            className="px-2 text-slate-400 hover:text-slate-600"
                                            onClick={() => setIsDeclaring(false)}
                                        >
                                            <X size={16} />
                                        </Button>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <FormInput
                                            label="Beyan Yılı"
                                            type="number"
                                            value={declarationForm.year}
                                            disabled
                                        />
                                        <FormInput
                                            label="Beyan Türü"
                                            type="text"
                                            value={declarationForm.declarationType}
                                            disabled
                                        />
                                    </div>

                                    {/* BEYAN SORULARI */}
                                    <div className="space-y-4">
                                        {/* Soru 1 */}
                                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 space-y-3">
                                            <div className="flex items-start justify-between gap-4">
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2">
                                                        <h5 className="font-bold text-sm text-gray-900">1. Finansal İlişki / Çıkar Çatışması</h5>
                                                        <Tooltip content="Borsa İstanbul'daki halka açık hisse senetleri ve yatırım fonları kapsam dışıdır.">
                                                            <AlertCircle size={14} className="text-gray-400 cursor-help" />
                                                        </Tooltip>
                                                    </div>
                                                    <p className="text-xs text-gray-500 mt-1">
                                                        Denetlenen/denetlenecek birimlerde kendimin veya birinci derece yakınlarımın doğrudan/dolaylı finansal çıkarı, pay sahipliği veya ticari ortaklığı bulunmamaktadır.
                                                    </p>
                                                </div>
                                                <div className="flex items-center shrink-0">
                                                    <Checkbox 
                                                        id="hasFinancialLink"
                                                        label="İstisna Bildir"
                                                        checked={declarationForm.hasFinancialLink}
                                                        onChange={(checked) => setDeclarationForm({ ...declarationForm, hasFinancialLink: checked })}
                                                    />
                                                </div>
                                            </div>
                                            {declarationForm.hasFinancialLink && (
                                                <div className="animate-in slide-in-from-top-2 duration-200 mt-3 pt-3 border-t border-slate-100">
                                                    <FormTextarea 
                                                        label="Lütfen İlişki ve Çıkar Detaylarını Giriniz:"
                                                        className="text-sm bg-white" 
                                                        rows={2} 
                                                        placeholder="Örn: X AŞ'de eşimin %5 hisse ortaklığı bulunmaktadır..."
                                                        value={declarationForm.financialDetails}
                                                        onChange={(e) => setDeclarationForm({ ...declarationForm, financialDetails: e.target.value })}
                                                        required
                                                    />
                                                </div>
                                            )}
                                        </div>

                                        {/* Soru 2 */}
                                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 space-y-3">
                                            <div className="flex items-start justify-between gap-4">
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2">
                                                        <h5 className="font-bold text-sm text-gray-900">2. Aile / Yakınlık İlişkisi</h5>
                                                        <Tooltip content="Birinci derece: Anne, baba, eş, çocuk. İkinci derece: Kardeş, büyükanne/baba, torun.">
                                                            <AlertCircle size={14} className="text-gray-400 cursor-help" />
                                                        </Tooltip>
                                                    </div>
                                                    <p className="text-xs text-gray-500 mt-1">
                                                        Denetlenen/denetlenecek birimlerde veya bu birimlerin bağlı olduğu karar organlarında birinci veya ikinci derece akrabalarım üst düzey yönetici veya imza yetkilisi pozisyonunda çalışmamaktadır.
                                                    </p>
                                                </div>
                                                <div className="flex items-center shrink-0">
                                                    <Checkbox 
                                                        id="hasFamilyLink"
                                                        label="İstisna Bildir"
                                                        checked={declarationForm.hasFamilyLink}
                                                        onChange={(checked) => setDeclarationForm({ ...declarationForm, hasFamilyLink: checked })}
                                                    />
                                                </div>
                                            </div>
                                            {declarationForm.hasFamilyLink && (
                                                <div className="animate-in slide-in-from-top-2 duration-200 mt-3 pt-3 border-t border-slate-100">
                                                    <FormTextarea 
                                                        label="Lütfen Akrabalık ve Pozisyon Detaylarını Giriniz:"
                                                        className="text-sm bg-white" 
                                                        rows={2} 
                                                        placeholder="Örn: X Daire Müdürlüğünde öz ağabeyim birim müdürü olarak görev yapmaktadır..."
                                                        value={declarationForm.familyDetails}
                                                        onChange={(e) => setDeclarationForm({ ...declarationForm, familyDetails: e.target.value })}
                                                        required
                                                    />
                                                </div>
                                            )}
                                        </div>

                                        {/* Soru 3 */}
                                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 space-y-3">
                                            <div className="flex items-start justify-between gap-4">
                                                <div className="flex-1">
                                                    <h5 className="font-bold text-sm text-gray-900">3. Yakın Dönem Çalışma Geçmişi</h5>
                                                    <p className="text-xs text-gray-500 mt-1">
                                                        Son 1 yıl (12 ay) içerisinde denetlenen veya denetlenecek birimlerde operasyonel, idari, yönetimsel veya finansal bir görevde bulunmadım.
                                                    </p>
                                                </div>
                                                <div className="flex items-center shrink-0">
                                                    <Checkbox 
                                                        id="hasPreviousRole"
                                                        label="İstisna Bildir"
                                                        checked={declarationForm.hasPreviousRole}
                                                        onChange={(checked) => setDeclarationForm({ ...declarationForm, hasPreviousRole: checked })}
                                                    />
                                                </div>
                                            </div>
                                            {declarationForm.hasPreviousRole && (
                                                <div className="animate-in slide-in-from-top-2 duration-200 mt-3 pt-3 border-t border-slate-100">
                                                    <FormTextarea 
                                                        label="Lütfen Geçmiş Görev Detaylarını Giriniz:"
                                                        className="text-sm bg-white" 
                                                        rows={2} 
                                                        placeholder="Örn: Son 6 aya kadar Kredi Tahsis Birimi'nde Kıdemli Uzman olarak görev yapmaktaydım..."
                                                        value={declarationForm.previousRoleDetails}
                                                        onChange={(e) => setDeclarationForm({ ...declarationForm, previousRoleDetails: e.target.value })}
                                                        required
                                                    />
                                                </div>
                                            )}
                                        </div>

                                        {/* Soru 4 */}
                                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 space-y-3">
                                            <div className="flex items-start justify-between gap-4">
                                                <div className="flex-1">
                                                    <h5 className="font-bold text-sm text-gray-900">4. Diğer Objektiflik Riskleri ve Çıkar Çatışmaları</h5>
                                                    <p className="text-xs text-gray-500 mt-1">
                                                        Denetim faaliyetlerimi bağımsız ve tarafsız yürütmemi engelleyecek veya üçüncü şahıslar nezdinde bağımsızlığıma gölge düşürecek herhangi bir durum veya çıkar çatışması bulunmamaktadır.
                                                    </p>
                                                </div>
                                                <div className="flex items-center shrink-0">
                                                    <Checkbox 
                                                        id="hasConflict"
                                                        label="İstisna Bildir"
                                                        checked={declarationForm.hasConflict}
                                                        onChange={(checked) => setDeclarationForm({ ...declarationForm, hasConflict: checked })}
                                                    />
                                                </div>
                                            </div>
                                            {declarationForm.hasConflict && (
                                                <div className="animate-in slide-in-from-top-2 duration-200 mt-3 pt-3 border-t border-slate-100">
                                                    <FormTextarea 
                                                        label="Lütfen Çıkar Çatışması Detaylarını Giriniz:"
                                                        className="text-sm bg-white" 
                                                        rows={2} 
                                                        placeholder="Örn: Denetim kapsamındaki X tedarikçi firmasının yönetim kurulu üyesiyle doğrudan yakınlığım vardır..."
                                                        value={declarationForm.conflictDetails}
                                                        onChange={(e) => setDeclarationForm({ ...declarationForm, conflictDetails: e.target.value })}
                                                        required
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* TAAHHÜT METNİ VE İMZA */}
                                    <div className="p-4 bg-indigo-50/50 rounded-xl border border-indigo-100/50 space-y-3">
                                        <div className="py-2">
                                            <Checkbox 
                                                id="agreed-checkbox"
                                                checked={declarationForm.agreedToTerms}
                                                onChange={(checked) => setDeclarationForm({ ...declarationForm, agreedToTerms: checked })}
                                                label={
                                                    <span className="text-xs text-indigo-950 font-medium leading-relaxed select-none block mt-0.5">
                                                        <strong>TAAHHÜTNAMEDİR:</strong> Yukarıda beyan ettiğim bilgilerin doğru, güncel ve eksiksiz olduğunu beyan ederim. Denetim çalışmalarımı uluslararası mesleki standartlar, genel etik kurallar ve kurumumuz politikaları doğrultusunda tarafsız, objektif ve dürüstlük ilkelerine bağlı kalarak yürüteceğimi; bağımsızlığımı tehlikeye düşürecek veya çıkar çatışması doğurabilecek herhangi bir yeni durumu derhal Teftiş Kurulu Müdürlüğü'ne yazılı olarak bildireceğimi taahhüt ederim. İşbu beyan, dijital ortamda e-imza hükmünde onaylanmıştır.
                                                    </span>
                                                }
                                            />
                                        </div>
                                    </div>

                                    {/* FORM AKSİYONLARI */}
                                    <div className="flex gap-3 justify-end border-t pt-4">
                                        <Button type="button" variant="secondary" onClick={() => setIsDeclaring(false)} disabled={loading}>
                                            İptal
                                        </Button>
                                        <Button type="button" variant="primary" disabled={loading} isLoading={loading} onClick={(e) => handleCreateDeclaration(e as any)}>
                                            Beyanı Gönder ve İmzala
                                        </Button>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    {/* ÖZET DURUM KARTLARI */}
                                    {loadingDeclarations ? (
                                        <div className="py-8 flex justify-center"><RefreshCw className="animate-spin text-primary" size={24} /></div>
                                    ) : (
                                        (() => {
                                            const currentYear = new Date().getFullYear();
                                            const currentYearDecl = declarations.find(d => d.year === currentYear);

                                            if (currentYearDecl) {
                                                const hasIssues = currentYearDecl.hasConflict || currentYearDecl.hasFinancialLink ||
                                                    currentYearDecl.hasFamilyLink || currentYearDecl.hasPreviousRole || currentYearDecl.hasOtherIssue;

                                                if (currentYearDecl.status === 'Onaylandı') {
                                                    return (
                                                        <Alert
                                                            variant="success"
                                                            size="sm"
                                                            icon={<CheckCircle />}
                                                            title={`${currentYear} Yılı Bağımsızlık Beyanı Geçerli`}
                                                            description={
                                                                <>
                                                                    <div>Personelin {currentYear} yılı yıllık bağımsızlık ve objektiflik beyanı incelenmiş ve onaylanmıştır. Herhangi bir çıkar çatışması veya bağımsızlık ihlali bulunmamaktadır.</div>
                                                                    <div className="mt-2 font-semibold">Onay Tarihi: {formatDate(currentYearDecl.reviewedAt || currentYearDecl.updated_at)} {currentYearDecl.reviewNotes ? `• Not: ${currentYearDecl.reviewNotes}` : ''}</div>
                                                                </>
                                                            }
                                                        />
                                                    );
                                                } else if (currentYearDecl.status === 'Sorun Var' || hasIssues) {
                                                    return (
                                                        <Alert
                                                            variant="warning"
                                                            size="sm"
                                                            icon={<AlertCircle />}
                                                            title={`${currentYear} Yılı İstisna Bildirimi / Riskli Beyan`}
                                                            description={
                                                                <div className="space-y-2">
                                                                    <p>Bu personel için {currentYear} yılı beyanında çıkar çatışması oluşturabilecek istisna veya ilişkiler bildirilmiştir. Denetim görevlendirmelerinde bu ilişkilerin gözetilmesi gerekmektedir.</p>
                                                                    <div className="grid grid-cols-1 gap-1 text-xs">
                                                                        {currentYearDecl.hasFinancialLink && <div><strong>Finansal İlişki:</strong> {currentYearDecl.financialDetails}</div>}
                                                                        {currentYearDecl.hasFamilyLink && <div><strong>Akrabalık İlişkisi:</strong> {currentYearDecl.familyDetails}</div>}
                                                                        {currentYearDecl.hasPreviousRole && <div><strong>Yakın Dönem Çalışma:</strong> {currentYearDecl.previousRoleDetails}</div>}
                                                                        {currentYearDecl.hasConflict && <div><strong>Diğer Çıkar Çatışması:</strong> {currentYearDecl.conflictDetails}</div>}
                                                                    </div>
                                                                    <div className="mt-2 font-semibold">Beyan Tarihi: {formatDate(currentYearDecl.declaredAt)} {currentYearDecl.reviewedAt ? `• İncelenme: ${formatDate(currentYearDecl.reviewedAt)}` : ''}</div>
                                                                </div>
                                                            }
                                                        />
                                                    );
                                                } else {
                                                    return (
                                                        <Alert
                                                            variant="info"
                                                            size="sm"
                                                            icon={<Clock />}
                                                            title={`${currentYear} Yılı Beyanı İnceleniyor`}
                                                            description={
                                                                <>
                                                                    <div>Yıllık bağımsızlık beyanı başarıyla gönderilmiştir. Kurul Müdürü veya onaylayıcı yöneticinin incelemesi beklenmektedir.</div>
                                                                    <div className="mt-2 font-semibold">Beyan Tarihi: {formatDate(currentYearDecl.declaredAt)}</div>
                                                                </>
                                                            }
                                                        />
                                                    );
                                                }
                                            } else {
                                                return (
                                                    <Alert
                                                        variant="warning"
                                                        size="sm"
                                                        icon={<Shield />}
                                                        title={`${currentYear} Yılı Yıllık Beyanı Doldurulmamış`}
                                                        description={
                                                            user?.id === editingStaff.id 
                                                                ? 'Bu yıla ait bağımsızlık ve objektiflik beyanınız henüz oluşturulmamıştır. Her yıl ocak ayında veya göreve başlandığında beyanın yenilenmesi gerekmektedir.'
                                                                : 'Personel için bu yıla ait bağımsızlık ve objektiflik beyanı henüz oluşturulmamıştır. Personel tarafından beyan girişi yapılması beklenmektedir.'
                                                        }
                                                        action={
                                                            user?.id === editingStaff.id ? (
                                                                <Button
                                                                    type="button"
                                                                    variant="primary"
                                                                    size="sm"
                                                                    onClick={() => setIsDeclaring(true)}
                                                                >
                                                                    Şimdi Beyan Oluştur
                                                                </Button>
                                                            ) : undefined
                                                        }
                                                    />
                                                );
                                            }
                                        })()
                                    )}

                                    {/* YÖNETİCİ İNCELEME PANELİ (MODAL GİBİ DEĞİL, DETAYLARIN ALTINDA AÇILIR) */}
                                    {reviewingDeclarationId && (
                                        <div className="p-5 bg-indigo-50/50 rounded-xl border border-indigo-100 space-y-4 animate-in slide-in-from-top-2 duration-300">
                                            <h4 className="font-bold text-gray-800 flex items-center gap-2">
                                                <UserCheck size={16} className="text-primary" /> Bağımsızlık Beyanını Değerlendir
                                            </h4>
                                            <FormTextarea 
                                                label="Değerlendirme Notları / Tedbirler"
                                                className="bg-white" 
                                                rows={3} 
                                                placeholder="Örn: Bildirilen çıkar çatışması makuldür. İlgili personel X biriminin denetiminde görevlendirilmeyecektir..."
                                                value={reviewNotes}
                                                onChange={(e) => setReviewNotes(e.target.value)}
                                                required
                                            />
                                            <div className="flex gap-2 justify-end">
                                                <Button type="button" variant="secondary" size="sm" onClick={() => setReviewingDeclarationId(null)}>
                                                    İptal
                                                </Button>
                                                <Button type="button" variant="danger" size="sm" onClick={() => handleReviewDeclaration(reviewingDeclarationId, 'Sorun Var')}>
                                                    Riskli/Sorunlu İşaretle
                                                </Button>
                                                <Button type="button" variant="primary" size="sm" onClick={() => handleReviewDeclaration(reviewingDeclarationId, 'Onaylandı')}>
                                                    Uyumlu Olarak Onayla
                                                </Button>
                                            </div>
                                        </div>
                                    )}

                                    {/* BEYAN GEÇMİŞİ TABLOSU */}
                                    <div className="space-y-4">
                                        <h4 className="font-bold text-gray-800 text-sm flex items-center gap-2">
                                            <History size={16} className="text-slate-500" /> Beyan Geçmişi Logları
                                        </h4>
                                        <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
                                            <DataTable
                                                columns={[
                                                    { 
                                                        key: 'type',
                                                        header: 'Tür / Yıl', 
                                                        render: (item: any) => <span className="font-semibold text-gray-900">{item.year ? `${item.year} - Yıllık Beyan` : item.declarationType}</span>
                                                    },
                                                    { 
                                                        key: 'declaredAt',
                                                        header: 'Beyan Tarihi', 
                                                        type: 'date',
                                                        align: 'center' as const
                                                    },
                                                    { 
                                                        key: 'status',
                                                        header: 'Durum', 
                                                        render: (item: any) => (
                                                            <StatusBadge value={item.status === 'Onaylandı' ? 'Uyumlu' : item.status === 'Sorun Var' ? 'İstisna Mevcut' : 'Bekliyor'} />
                                                        )
                                                    },
                                                    { 
                                                        key: 'exception',
                                                        header: 'Bildirilen İstisna', 
                                                        render: (item: any) => {
                                                            const hasIssues = item.hasConflict || item.hasFinancialLink || item.hasFamilyLink || item.hasPreviousRole || item.hasOtherIssue;
                                                            return hasIssues ? (
                                                                <StatusBadge value="İnceleniyor" />
                                                            ) : (
                                                                <StatusBadge value="Tamamlandı" />
                                                            );
                                                        }
                                                    },
                                                    {
                                                        key: 'actions',
                                                        header: 'Aksiyonlar',
                                                        render: (item: any) => {
                                                            const actions = [];
                                                            if (item.status !== 'Onaylandı' && String(user?.id) !== String(item.userId) && (checkRole(hasRole, ROLES.TRASH_MANAGER) || hasRole('Teftiş Kurulu Müdürü') || hasRole('SYSTEM_ADMIN'))) {
                                                                actions.push({ label: 'Değerlendir', icon: UserCheck, onClick: () => { setReviewingDeclarationId(item.id); setReviewNotes(item.reviewNotes || ''); } });
                                                            }
                                                            if (item.status !== 'Onaylandı' && user?.id === item.userId) {
                                                                actions.push({ label: 'Geri Çek / Sil', icon: Trash2, variant: 'danger' as const, onClick: () => handleDeleteDeclaration(item.id) });
                                                            }
                                                            return (
                                                                <div className="flex gap-2 justify-center">
                                                                    {actions.length > 0 ? <TableActions items={actions} /> : <span className="text-gray-400">-</span>}
                                                                </div>
                                                            );
                                                        }
                                                    }
                                                ]}
                                                data={declarations}
                                                rowKey="id"
                                                emptyTitle="Kayıt Bulunamadı"
                                                emptyDescription="Henüz bağımsızlık beyanı kaydı bulunmamaktadır."
                                            />
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    )}

                    {/* Deneyim Sekmesi */}
                    {activeTab === 'experience' && editingStaff && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                            <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl border border-gray-100">
                                <div>
                                    <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                                        <Briefcase size={18} className="text-primary" /> İş Deneyimleri
                                    </h3>
                                    <p className="text-xs text-gray-500">Özgeçmişte görüntülenecek iş geçmişi.</p>
                                </div>
                                {!isViewMode && (
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        onClick={() => openExperienceModal()}
                                    >
                                        <Plus size={14} className="mr-1.5" /> Deneyim Ekle
                                    </Button>
                                )}
                            </div>

                            <div className="space-y-4">
                                {(editingStaff.experiences || []).length === 0 ? (
                                    <EmptyState
                                        title="Deneyim Bilgisi Yok"
                                        description="Bu personel için henüz deneyim bilgisi eklenmemiş."
                                    />
                                ) : (
                                    [...(editingStaff.experiences || [])].sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime()).map((exp: any) => (
                                        <div key={exp.id} className="p-4 bg-white border rounded-xl hover:shadow-md transition-shadow relative">
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <div className="font-bold text-gray-900">{exp.position}</div>
                                                    <div className="text-primary font-medium">{exp.companyName}</div>
                                                    <div className="text-xs text-gray-500 mt-1 flex items-center gap-2">
                                                        <Calendar size={12} />
                                                        {formatDate(exp.startDate)} -
                                                        {exp.isCurrent ? 'Devam Ediyor' : formatDate(exp.endDate)}
                                                    </div>
                                                </div>
                                                {!isViewMode && (
                                                    <div className="flex gap-2">
                                                        <TableActions items={[
                                                            { label: 'Düzenle', icon: Edit2, onClick: () => openExperienceModal(exp) },
                                                            { label: 'Sil', icon: Trash2, variant: 'danger' as const, onClick: () => handleDeleteExperience(exp.id) }
                                                        ]} />
                                                    </div>
                                                )}
                                            </div>
                                            {exp.description && <div className="mt-3 text-sm text-gray-600 border-t pt-2">{exp.description}</div>}
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}

                    {/* Eğitim Sekmesi */}
                    {activeTab === 'education' && editingStaff && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                            <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl border border-gray-100">
                                <div>
                                    <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                                        <Calendar size={18} className="text-primary" /> Eğitim Bilgileri
                                    </h3>
                                    <p className="text-xs text-gray-500">Üniversite ve akademik geçmiş.</p>
                                </div>
                                {!isViewMode && (
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        leftIcon={<Plus size={16} />}
                                        onClick={() => openEducationModal()}
                                    >
                                        Eğitim Ekle
                                    </Button>
                                )}
                            </div>

                            <div className="space-y-4">
                                {(editingStaff.education || []).length === 0 ? (
                                    <EmptyState
                                        title="Eğitim Bilgisi Yok"
                                        description="Henüz akademik eğitim bilgisi girilmemiş."
                                        icon={Calendar}
                                    />
                                ) : (
                                    [...(editingStaff.education || [])].sort((a, b) => (Number(b.graduationYear) || 0) - (Number(a.graduationYear) || 0)).map((edu: any) => (
                                        <div key={edu.id} className="p-4 bg-white border rounded-xl hover:shadow-md transition-shadow relative">
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <div className="font-bold text-gray-900">{String(edu.schoolName || '')}</div>
                                                    <div className="text-primary font-medium">{String(edu.department || '')} • {String(edu.degree || '')}</div>
                                                    <div className="text-xs text-gray-500 mt-1 flex items-center gap-2">
                                                        {edu.graduationYear ? (
                                                            <>
                                                                <Calendar size={12} />
                                                                Mezuniyet: {edu.graduationYear}
                                                            </>
                                                        ) : (
                                                            <span>Mezuniyet: Belirtilmedi</span>
                                                        )}
                                                    </div>
                                                </div>
                                                {!isViewMode && (
                                                    <div className="flex gap-2">
                                                        <TableActions items={[
                                                            { label: 'Düzenle', icon: Edit2, onClick: () => openEducationModal(edu) },
                                                            { label: 'Sil', icon: Trash2, variant: 'danger' as const, onClick: () => handleDeleteEducation(edu.id) }
                                                        ]} />
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}

                    {activeTab === 'trainings' && editingStaff && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                            <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl border border-gray-100">
                                <div>
                                    <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                                        <ShieldCheck size={18} className="text-primary" /> Mesleki Eğitim ve Gelişim
                                    </h3>
                                    <p className="text-xs text-gray-500">Kişisel gelişim ve teknik eğitim geçmişi.</p>
                                </div>
                                {!isViewMode && (
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        leftIcon={<Plus size={16} />}
                                        onClick={() => openTrainingModal()}
                                    >
                                        Eğitim Girişi
                                    </Button>
                                )}
                            </div>

                            <div className="space-y-4">
                                {(editingStaff.trainings || []).length === 0 ? (
                                    <EmptyState
                                        title="Eğitim Kaydı Yok"
                                        description="Bu personel için henüz bir mesleki eğitim girişi yapılmamış."
                                        icon={Award}
                                    />
                                ) : (
                                    [...(editingStaff.trainings || [])].sort((a, b) => new Date(b.startDate || 0).getTime() - new Date(a.startDate || 0).getTime()).map((trn: any) => (
                                        <div key={trn.id} className={`p-4 bg-white border rounded-xl hover:shadow-md transition-all relative ${trn.status === 'İptal Edildi' ? 'opacity-60 bg-gray-50' : ''}`}>
                                            <div className="flex justify-between items-start">
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <div className="font-bold text-gray-900">{String(trn.name || '')}</div>
                                                        <StatusBadge value={trn.status} />
                                                        
                                                    </div>
                                                    <div className="text-gray-600 text-sm font-medium">{String(trn.provider || 'Kurum İçi')}</div>
                                                    <div className="flex items-center gap-4 mt-2">
                                                        <DateDisplay
                                                            date={trn.startDate}
                                                            endDate={trn.endDate !== trn.startDate ? trn.endDate : undefined}
                                                            className="text-xs text-gray-500"
                                                        />
                                                        {trn.hours && (
                                                            <div className="flex items-center gap-1 text-xs text-blue-600 font-semibold bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                                                                <Award size={12} /> {trn.hours} Saat Eğitim
                                                            </div>
                                                        )}
                                                    </div>
                                                    {trn.batch && trn.status === 'İptal Edildi' && trn.batch.cancellationNotes && (
                                                        <div className="mt-3 text-xs text-red-600 bg-red-50 p-2.5 rounded-lg border border-red-100 flex items-start gap-2">
                                                            <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />
                                                            <div><strong>İptal Gerekçesi:</strong> {trn.batch.cancellationNotes}</div>
                                                        </div>
                                                    )}
                                                </div>
                                                {!isViewMode && (
                                                    <div className="flex gap-1">
                                                        <TableActions items={[
                                                            { label: 'Düzenle', icon: Edit2, onClick: () => openTrainingModal(trn) },
                                                            { label: 'Sil', icon: Trash2, variant: 'danger' as const, onClick: () => handleDeleteTraining(trn.id) }
                                                        ]} />
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </form>
            </Modal >

            <PromotionModal
                isOpen={isPromotionModalOpen}
                onClose={() => setIsPromotionModalOpen(false)}
                onSave={handlePromotionSave}
                promotionForm={promotionForm}
                setPromotionForm={setPromotionForm}
                loading={loading}
                selectedParentDept={selectedParentDept}
                setSelectedParentDept={setSelectedParentDept}
                editingStaffTitle={editingStaff?.title}
            />

            <ExperienceModal
                isOpen={isExperienceModalOpen}
                onClose={() => setIsExperienceModalOpen(false)}
                onSave={handleExperienceSave}
                experienceForm={experienceForm}
                setExperienceForm={setExperienceForm}
                isEditing={!!editingExperience}
                loading={loading}
                selectedParentExp={selectedParentExp}
                setSelectedParentExp={setSelectedParentExp}
            />

            <EducationModal
                isOpen={isEducationModalOpen}
                onClose={() => setIsEducationModalOpen(false)}
                onSave={handleEducationSave}
                educationForm={educationForm}
                setEducationForm={setEducationForm}
                isEditing={!!editingEducation}
                loading={loading}
            />

            {/* Silme Onay Modalleri */}
            <ConfirmModal
                isOpen={!!deleteLeaveId}
                onClose={() => setDeleteLeaveId(null)}
                onConfirm={confirmDeleteLeave}
                title="İzin Kaydını Sil"
                message="Bu izin kaydını silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
                type="danger"
            />

            {/* İzin Onaylama Teyit Modalı */}
            <ConfirmModal
                isOpen={!!approveLeaveId}
                onClose={() => setApproveLeaveId(null)}
                onConfirm={handleApproveLeaveSubmit}
                title="İzin Talebini Onayla"
                message="Bu izin talebini onaylamak istediğinize emin misiniz? Onaylanan izinler personel kapasitesinden düşülecektir."
                type="success"
                confirmText="Onayla"
            />

            {/* İzin Reddetme ve Gerekçe Modalı */}
            <Modal
                isOpen={!!rejectLeaveId}
                onClose={() => { setRejectLeaveId(null); setRejectReason(''); }}
                title="İzin Talebini Reddet / İptal Et"
                size="md"
                footer={
                    <div className="flex gap-3 justify-end w-full">
                        <Button variant="secondary" onClick={() => { setRejectLeaveId(null); setRejectReason(''); }}>İptal</Button>
                        <Button variant="danger" onClick={handleRejectLeaveSubmit} disabled={!rejectReason.trim()}>Reddet</Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <p className="text-sm text-gray-600">
                        Bu izin talebini reddetmek üzeresiniz. Lütfen personele iletilmek üzere bir ret gerekçesi veya alternatif tarih önerisi yazın.
                    </p>
                    <FormField label="Ret Gerekçesi / Yönetici Notu" required>
                        <FormTextarea
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all text-sm min-h-[100px]"
                            placeholder="Örn: Bu tarihlerde Şube denetimindesin, 15-20 Ağustos arası takvimin boş. Bu tarihler için tekrar talep girebilirsin."
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                        />
                    </FormField>
                </div>
            </Modal>

            <TrainingModal
                isOpen={isTrainingModalOpen}
                onClose={() => setIsTrainingModalOpen(false)}
                onSave={handleTrainingSave}
                trainingForm={trainingForm}
                setTrainingForm={setTrainingForm}
                isEditing={!!editingTraining}
                loading={loading}
            />

            <BulkTrainingModal
                isOpen={isBulkTrainingModalOpen}
                onClose={() => setIsBulkTrainingModalOpen(false)}
                onSave={handleBulkTrainingSave}
                bulkTrainingForm={bulkTrainingForm}
                setBulkTrainingForm={setBulkTrainingForm}
                staffList={staffList}
                loading={loading}
            />

            <LeaveModal
                isOpen={isLeaveModalOpen}
                onClose={() => setIsLeaveModalOpen(false)}
                onSave={handleLeaveSave}
                initialData={editingLeave}
                isViewMode={!canManage}
                staffList={staffList}
                currentStaffId={editingStaff?.id}
            />

            {/* Silme Onay Modalleri */}
            <ConfirmModal
                isOpen={!!deleteLeaveId}
                onClose={() => setDeleteLeaveId(null)}
                onConfirm={confirmDeleteLeave}
                title="İzin Kaydını Sil"
                message="Bu izin kaydını silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
                confirmText="Sil"
                type="danger"
            />
            < ConfirmModal
                isOpen={!!deleteConfirmId}
                onClose={() => setDeleteConfirmId(null)}
                onConfirm={confirmDelete}
                title="Personel Sil"
                message="Bu personeli silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
                confirmText="Sil"
                type="danger"
            />

            <ConfirmModal
                isOpen={!!deletePromotionId}
                onClose={() => setDeletePromotionId(null)}
                onConfirm={confirmDeletePromotion}
                title="Kayıt Sil"
                message="Bu kariyer kaydını silmek istediğinize emin misiniz?"
                confirmText="Sil"
                type="danger"
            />

            <ConfirmModal
                isOpen={!!deleteExperienceId}
                onClose={() => setDeleteExperienceId(null)}
                onConfirm={confirmDeleteExperience}
                title="Deneyim Sil"
                message="Bu deneyim kaydını silmek istediğinize emin misiniz?"
                confirmText="Sil"
                type="danger"
            />

            <ConfirmModal
                isOpen={!!deleteEducationId}
                onClose={() => setDeleteEducationId(null)}
                onConfirm={confirmDeleteEducation}
                title="Eğitim Sil"
                message="Bu eğitim kaydını silmek istediğinize emin misiniz?"
                confirmText="Sil"
                type="danger"
            />

            <ConfirmModal
                isOpen={!!deleteTrainingId}
                onClose={() => setDeleteTrainingId(null)}
                onConfirm={confirmDeleteTraining}
                title="Eğitimi Sil"
                message="Bu mesleki eğitim kaydını silmek istediğinize emin misiniz?"
                confirmText="Sil"
                type="danger"
            />

            {/* Neden Modalı */}
            <Modal
                isOpen={isReasonModalOpen}
                onClose={() => setIsReasonModalOpen(false)}
                title="Özgeçmiş Oluşturma Nedeni"
                size="md"
                footer={
                    <div className="flex gap-3 w-full justify-end">
                        <Button variant="secondary" onClick={() => setIsReasonModalOpen(false)}>İptal</Button>
                        <Button onClick={handleConfirmResume}>Özgeçmişi Hazırla</Button>
                    </div>
                }
            >
                <div className="space-y-6">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary shrink-0">
                            <Shield size={24} />
                        </div>
                        <div>
                            <p className="text-gray-500 text-sm">Özgeçmiş raporu oluşturulmadan önce, kurumsal politika veya yasal mevzuat gereği talep nedenini belirtmeniz gerekmektedir.</p>
                        </div>
                    </div>

                    <FormInput
                        label="Talep/Oluşturma Nedeni"
                        type="text"
                        placeholder="Örn: Denetim Talebi, Atama Süreci vb."
                        value={creationReason}
                        onChange={(e) => setCreationReason(e.target.value)}
                        autoFocus
                    />

                </div>
            </Modal>

        </div>
    );
    return pageContent;
}




export default function AuditStaffPage() {
    return (
        <RequireRole allowedRoles={['GOZETIM_SORUMLUSU', 'KURUL_BASKANI', 'ADMIN', 'SUPER_ADMIN']}>
            <AuditStaffPageContent />
        </RequireRole>
    );
}

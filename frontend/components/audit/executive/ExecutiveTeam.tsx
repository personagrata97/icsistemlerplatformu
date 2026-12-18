import FormTextarea from '@/components/ui/FormTextarea';
import React, { useState } from 'react';
import DashboardWidget from '@/components/ui/DashboardWidget';
import DashboardListItem from '@/components/ui/DashboardListItem';
import TableActions from '@/components/ui/TableActions';
import EmptyState from '@/components/ui/EmptyState';
import ConfirmModal from '@/components/ConfirmModal';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import Button from '@/components/ui/Button';
import StatCard from '@/components/ui/StatCard';
import CapacityCard from '@/components/ui/CapacityCard';
import Badge from '@/components/ui/Badge';
import CustomSelect from '@/components/ui/CustomSelect';
import StatusBadge from '@/components/ui/StatusBadge';
import Alert from '@/components/ui/Alert';
import SectionHeader from '@/components/ui/SectionHeader';
import { Calendar, CheckSquare, Clock, UserCheck, Users, XCircle, Target, Activity, CheckCircle, AlertTriangle, ArrowRight, Eye } from 'lucide-react';
import DateDisplay from '@/components/ui/DateDisplay';
import { formatDate } from '@/lib/audit-utils';
import { auditApi } from '@/lib/audit-api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';

type ExecutiveTeamProps = {
    pendingLeaves: any[];
    activeLeaves: any[];
    upcomingLeaves: any[];
    pendingDeclarations: any[];
    sortedSkills?: any[];
    weakestSkill?: any;
    strongestSkill?: any;
    minScore?: number;
    weakestSkillsList?: any[];
    staffs?: any[];
    onDataChange: () => void;
};

const ExecutiveTeam: React.FC<ExecutiveTeamProps> = ({ 
    pendingLeaves, 
    activeLeaves, 
    upcomingLeaves, 
    pendingDeclarations,
    sortedSkills = [],
    weakestSkill,
    strongestSkill,
    minScore = 0,
    weakestSkillsList = [],
    staffs = [],
    onDataChange
}) => {
    const { user: currentUser } = useAuth();
    const { showToast } = useToast();
    const [reviewLeave, setReviewLeave] = useState<any | null>(null);
    const [leaveManagerNote, setLeaveManagerNote] = useState('');
    const [reviewDeclaration, setReviewDeclaration] = useState<any | null>(null);
    const [declReviewNote, setDeclReviewNote] = useState('');
    const [isReviewingDecl, setIsReviewingDecl] = useState(false);
    const [rejectLeave, setRejectLeave] = useState<any | null>(null);
    const [rejectReason, setRejectReason] = useState('');
    const [selectedStaffForTimeline, setSelectedStaffForTimeline] = useState<any | null>(null);

    // Reassign / Remove Modals State
    const [removeAuditData, setRemoveAuditData] = useState<{auditId: string, currentStaffId: string, auditTitle: string, role: string} | null>(null);
    const [reassignAuditData, setReassignAuditData] = useState<{auditId: string, currentStaffId: string, auditTitle: string, role: string} | null>(null);
    const [selectedNewStaffIds, setSelectedNewStaffIds] = useState<string[]>([]);
    const [isProcessing, setIsProcessing] = useState(false);

    // --- Action Handlers ---
    const handleRemoveFromTeam = async () => {
        if (!removeAuditData) return;
        setIsProcessing(true);
        try {
            const audit = await auditApi.getAuditById(removeAuditData.auditId);
            let updatePayload: any = {};
            
            if (removeAuditData.role === 'Gözetmen') {
                updatePayload.supervisorId = null;
            } else {
                let teamArray = typeof audit.team === 'string' ? JSON.parse(audit.team || '[]') : (audit.team || []);
                teamArray = teamArray.filter((m: any) => {
                    const mId = typeof m === 'string' ? m : m.id;
                    return mId !== removeAuditData.currentStaffId;
                });
                updatePayload.team = teamArray;
            }

            await auditApi.updateAudit(removeAuditData.auditId, updatePayload);
            showToast('Personel başarıyla ekipten çıkarıldı.', 'success');
            setRemoveAuditData(null);
            
            // Eğer açılır takvim modalı açıksa, onu da kapat veya yenile
            setSelectedStaffForTimeline(null); 
            onDataChange();
        } catch (error) {
            console.error(error);
            showToast(getUserErrorMessage(error, 'İşlem sırasında bir hata oluştu.'), 'error');
        } finally {
            setIsProcessing(false);
        }
    };

    const handleReassignTask = async () => {
        if (!reassignAuditData || selectedNewStaffIds.length === 0) return;
        setIsProcessing(true);
        try {
            const audit = await auditApi.getAuditById(reassignAuditData.auditId);
            let updatePayload: any = {};
            
            if (reassignAuditData.role === 'Gözetmen') {
                updatePayload.supervisorId = selectedNewStaffIds[0];
            } else {
                let teamArray: any[] = [];
                try {
                    teamArray = typeof audit.team === 'string' ? JSON.parse(audit.team || '[]') : (Array.isArray(audit.team) ? [...audit.team] : []);
                } catch {
                    teamArray = [];
                }
                const usesObjectEntries = teamArray.some((m: any) => typeof m === 'object' && m !== null);
                // Çıkar
                teamArray = teamArray.filter((m: any) => {
                    const mId = typeof m === 'string' ? m : m?.id;
                    return String(mId) !== String(reassignAuditData.currentStaffId);
                });
                // Ekle (mükerrer kontrolü + veri yapısını koru)
                for (const newId of selectedNewStaffIds) {
                    const alreadyExists = teamArray.some((m: any) => String(typeof m === 'string' ? m : m?.id) === String(newId));
                    if (!alreadyExists) {
                        if (usesObjectEntries) {
                            const staffObj = staffs.find((s: any) => String(s.id) === String(newId) || String(s.userId) === String(newId));
                            teamArray.push({
                                id: newId,
                                name: staffObj?.name || staffObj?.displayName || String(newId),
                                role: reassignAuditData.role || 'Müfettiş',
                                email: staffObj?.email || '',
                                phone: staffObj?.phone || ''
                            });
                        } else {
                            teamArray.push(newId);
                        }
                    }
                }
                updatePayload.team = teamArray;
            }

            await auditApi.updateAudit(reassignAuditData.auditId, updatePayload);
            showToast('Görev başarıyla devredildi.', 'success');
            setReassignAuditData(null);
            setSelectedNewStaffIds([]);
            
            setSelectedStaffForTimeline(null);
            onDataChange();
        } catch (error) {
            console.error(error);
            showToast(getUserErrorMessage(error, 'İşlem sırasında bir hata oluştu.'), 'error');
        } finally {
            setIsProcessing(false);
        }
    };
    // -----------------------

    const calcWorkdays = (start?: string, end?: string, fallback?: number) => {
        if (typeof fallback === 'number' && fallback > 0) return fallback;
        if (!start || !end) return 0;
        let count = 0;
        const cur = new Date(start);
        cur.setHours(0, 0, 0, 0);
        const last = new Date(end);
        last.setHours(0, 0, 0, 0);
        while (cur <= last) {
            const d = cur.getDay();
            if (d !== 0 && d !== 6) count++;
            cur.setDate(cur.getDate() + 1);
        }
        return count;
    };

    const handleApproveLeaveSubmit = async () => {
        if (!reviewLeave) return;
        setIsProcessing(true);
        try {
            await auditApi.updateStaffLeave(reviewLeave.id, {
                status: 'Onaylandı',
                ...(leaveManagerNote.trim() ? { managerNote: leaveManagerNote.trim() } : {}),
            });
            showToast('İzin talebi onaylandı ve personele bildirildi.', 'success');
            setReviewLeave(null);
            setLeaveManagerNote('');
            onDataChange();
        } catch (error) {
            console.error(error);
            showToast(getUserErrorMessage(error, 'İşlem başarısız'), 'error');
        } finally {
            setIsProcessing(false);
        }
    };

    const handleRejectLeaveSubmit = async () => {
        const target = rejectLeave || reviewLeave;
        const note = (rejectLeave ? rejectReason : leaveManagerNote).trim();
        if (!target || !note) {
            showToast('Reddetme işlemi için yönetici notu / gerekçe yazmalısınız.', 'error');
            return;
        }
        setIsProcessing(true);
        try {
            await auditApi.updateStaffLeave(target.id, { status: 'İptal Edildi', managerNote: note });
            showToast('İzin talebi reddedildi ve notunuz personele iletildi.', 'success');
            setRejectLeave(null);
            setRejectReason('');
            setReviewLeave(null);
            setLeaveManagerNote('');
            onDataChange();
        } catch (error) {
            console.error(error);
            showToast(getUserErrorMessage(error, 'İşlem başarısız'), 'error');
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
            {/* 1. YETKİNLİK MATRİSİ (Skills) */}
            {sortedSkills.length > 0 && (
                <div className="mb-6">
                    <DashboardWidget 
                        widgetType="skills" 
                        title="Teftiş Kurulu Yetkinlik Envanteri"
                        icon={Target}
                        color="indigo"
                        infoTooltip="Tüm kadronun yetkinlik bazlı ortalama değerlendirme puanlarıdır. 4 üzerinden hesaplanır."
                        actionHref="/audit/universe"
                        actionLabel="Yetkinlik Matrisini Aç"
                    >
                        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4">
                            {sortedSkills.map((skill, index) => {
                                const isWeakest = skill.total === minScore;
                                const isStrongest = skill.total === strongestSkill?.total;
                                const percentage = (skill.total / 4) * 100;
                                
                                return (
                                    <StatCard
                                        key={index}
                                        title={skill.label}
                                        value={
                                            <div className="flex items-baseline gap-1">
                                                <span>{skill.total.toFixed(1)}</span>
                                                <span className="text-gray-400 font-semibold text-[13px]">/ 4.0</span>
                                            </div>
                                        }
                                        valueClassName={isWeakest ? "text-rose-600" : isStrongest ? "text-emerald-600" : "text-gray-900"}
                                        color={isWeakest ? 'rose' : isStrongest ? 'emerald' : 'indigo'}
                                        badgeText={isWeakest ? 'Gelişim Alanı' : isStrongest ? 'En Güçlü' : undefined}
                                        badgeColor={isWeakest ? 'bg-rose-100 text-rose-700' : isStrongest ? 'bg-emerald-100 text-emerald-700' : undefined}
                                        breakdowns={skill.breakdowns}
                                    >
                                        <div className="w-full bg-gray-200 rounded-full h-1.5 mt-2">
                                            <div 
                                                className={`h-1.5 rounded-full ${isWeakest ? 'bg-rose-500' : isStrongest ? 'bg-emerald-500' : 'bg-indigo-500'}`} 
                                                style={{ width: `${percentage}%` }}
                                            ></div>
                                        </div>
                                    </StatCard>
                                );
                            })}
                        </div>
                        {weakestSkill && (
                            <div className="mt-4">
                                <Alert 
                                    variant="info" 
                                    title="Öncelikli Gelişim Alanı" 
                                    description={`Ekibinizin en düşük ortalamaya sahip yetkinlik ${weakestSkillsList.length > 1 ? 'alanları' : 'alanı'} olan ${weakestSkillsList.map(s => s.label).join(', ')} (${minScore}/4.0) için gelecek yılın eğitim planlamasında (CPE) öncelik verilmesi, kurumsal risk kapasitesini artıracaktır.`} 
                                />
                            </div>
                        )}
                    </DashboardWidget>
                </div>
            )}

            {/* 2. İŞ YÜKÜ VE KAPASİTE DAĞILIMI (Workload) */}
            <div className="mb-6">
                <DashboardWidget 
                    widgetType="actions"
                    title="Personel İş Yükü ve Kapasite Dağılımı"
                    icon={Activity}
                    color="sky"
                    infoTooltip="Kadroda bulunan personelin anlık aktif görev/denetim yoğunluğunu gösterir."
                >
                    <div className="space-y-4">
                        {staffs.length === 0 ? (
                            <div className="flex items-center justify-center py-6 bg-gray-50/30 rounded-lg border border-dashed border-gray-200">
                                <EmptyState variant="minimal" icon={Users} title="Kayıt Yok" description="Kadro verisi bulunamadı." />
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[400px] overflow-y-auto px-1.5 py-1 -mx-1.5 custom-scrollbar">
                                {staffs.map((staff: any, idx: number) => {
                                    return (
                                        <CapacityCard 
                                            key={idx}
                                            id={staff.id || idx}
                                            name={staff.displayName || staff.user?.displayName || staff.firstName || 'Personel'}
                                            title={staff.title || 'Müfettiş'}
                                            activeCount={staff.activeAssignmentsCount || 0}
                                            activeAssignments={staff.activeAssignmentsList || []}
                                            maxCapacity={4}
                                            onClick={() => setSelectedStaffForTimeline(staff)}
                                        />
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </DashboardWidget>
            </div>

            {/* 3. İDARİ VE YASAL ONAYLAR (Inbox) */}
            <SectionHeader variant="plain" title="İdari Onaylar ve Beyanlar" icon={CheckCircle} />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <DashboardWidget 
                    widgetType="actions"
                    title="Onay Bekleyen İzinler"
                    infoTooltip="Yöneticinin onayını bekleyen güncel personel izin talepleri."
                    icon={Clock}
                    color="amber"
                >
                    <div className="space-y-2">
                        {pendingLeaves.length === 0 ? (
                            <div className="flex-1 flex items-center justify-center py-6 bg-gray-50/30 rounded-lg border border-dashed border-gray-200">
                                <EmptyState variant="minimal" icon={Calendar} title="Bekleyen İzin Yok" description="Tüm izin talepleri yanıtlandı." />
                            </div>
                        ) : (
                            pendingLeaves.map((l, i) => {
                                const days = calcWorkdays(l.startDate, l.endDate, l.workdays);
                                const dateRange = l.startDate && l.endDate
                                    ? `${formatDate(l.startDate)} - ${formatDate(l.endDate)}`
                                    : 'Tarih belirtilmedi';
                                const subtitleParts = [
                                    l.type,
                                    `${dateRange}${days > 0 ? ` (${days} iş günü)` : ''}`,
                                    l.proxyUser?.displayName ? `Vekil: ${l.proxyUser.displayName}` : null,
                                ].filter(Boolean).join(' • ');

                                return (
                                    <DashboardListItem
                                        key={l.id || i}
                                        title={l.name}
                                        subtitle={subtitleParts}
                                        status={l.status || 'Beklemede'}
                                        onClick={() => {
                                            setReviewLeave(l);
                                            setLeaveManagerNote('');
                                        }}
                                        rightContent={
                                            <TableActions
                                                items={[
                                                    {
                                                        label: 'Detayı İncele',
                                                        icon: Eye,
                                                        onClick: () => {
                                                            setReviewLeave(l);
                                                            setLeaveManagerNote('');
                                                        },
                                                    },
                                                    {
                                                        label: 'Onayla',
                                                        icon: CheckSquare,
                                                        variant: 'success',
                                                        onClick: () => {
                                                            setReviewLeave(l);
                                                            setLeaveManagerNote('');
                                                        },
                                                    },
                                                    {
                                                        label: 'Reddet',
                                                        icon: XCircle,
                                                        variant: 'danger',
                                                        onClick: () => {
                                                            setRejectLeave(l);
                                                            setRejectReason('');
                                                        },
                                                    },
                                                ]}
                                            />
                                        }
                                    />
                                );
                            })
                        )}
                    </div>
                </DashboardWidget>

                <DashboardWidget 
                    widgetType="actions"
                    title="Bağımsızlık Beyanları"
                    infoTooltip="Denetim atamaları öncesinde personelin sisteme girdiği bağımsızlık beyanları."
                    icon={UserCheck}
                    color="purple"
                >
                    <div className="space-y-2">
                        {pendingDeclarations.length === 0 ? (
                            <div className="flex-1 flex items-center justify-center py-6 bg-gray-50/30 rounded-lg border border-dashed border-gray-200">
                                <EmptyState variant="minimal" icon={UserCheck} title="Beyan Beklemiyor" description="Onay bekleyen bağımsızlık beyanı yok." />
                            </div>
                        ) : (
                            pendingDeclarations.map((d, i) => (
                                <DashboardListItem
                                    key={d.id || i}
                                    title={d.name}
                                    subtitle={[
                                        d.year ? `${d.year}` : null,
                                        d.declarationType || null,
                                        d.audit ? `${d.audit.auditCode ? `${d.audit.auditCode} — ` : ''}${d.audit.title}` : d.declarationType === 'Görev Bazlı' ? 'Görev Bazlı Beyan' : 'Yıllık Genel Beyan',
                                        d.hasConflict ? 'Çıkar Çatışması Beyanı Var' : null,
                                    ].filter(Boolean).join(' • ')}
                                    status={d.status || 'Bekliyor'}
                                    onClick={() => { setReviewDeclaration(d); setDeclReviewNote(d.reviewNotes || ''); }}
                                    rightContent={
                                        <div className="text-right flex flex-col items-end">
                                            <span className="text-xs text-slate-400 font-medium">Tarih</span>
                                            <DateDisplay value={d.createdAt} className="text-sm font-bold text-slate-700" />
                                        </div>
                                    }
                                />
                            ))
                        )}
                    </div>
                </DashboardWidget>
            </div>

            {/* Kadro Analizi (Takvim) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <DashboardWidget 
                    widgetType="actions"
                    title="Şu An İzinde Olanlar"
                    icon={Users}
                    color="emerald"
                    infoTooltip="Bugün itibariyle aktif olarak izinde olan personelin listesi."
                >
                    <div className="space-y-2">
                        {activeLeaves.length === 0 ? (
                            <div className="flex-1 flex items-center justify-center py-6 bg-gray-50/30 rounded-lg border border-dashed border-gray-200">
                                <EmptyState variant="minimal" icon={Users} title="İzinde Personel Yok" description="Şu an tüm kadro aktif görevde." />
                            </div>
                        ) : activeLeaves.map((l, i) => (
                            <DashboardListItem
                                key={i}
                                title={l.name}
                                subtitle={l.type}
                                status="Kapalı"
                                rightContent={
                                    <div className="text-right flex flex-col items-end">
                                        <DateDisplay value={l.eDate} className="text-sm font-bold text-slate-700" />
                                    </div>
                                }
                            />
                        ))}
                    </div>
                </DashboardWidget>

                <DashboardWidget 
                    widgetType="actions"
                    title="Yaklaşan İzinler (30 Gün)"
                    icon={Calendar}
                    color="indigo"
                    infoTooltip="Önümüzdeki 30 gün içerisinde başlayacak onaylı izin planları."
                    actionHref="/audit/staff?tab=calendar"
                    actionLabel="Tüm İzinleri Gör"
                >
                    <div className="space-y-2">
                        {upcomingLeaves.length === 0 ? (
                            <div className="flex-1 flex items-center justify-center py-6 bg-gray-50/30 rounded-lg border border-dashed border-gray-200">
                                <EmptyState variant="minimal" icon={Calendar} title="Yaklaşan İzin Yok" description="Önümüzdeki 30 gün için planlı izin bulunmuyor." />
                            </div>
                        ) : [...upcomingLeaves].sort((a, b) => new Date(a.sDate).getTime() - new Date(b.sDate).getTime()).slice(0, 5).map((l, i) => (
                            <DashboardListItem
                                key={i}
                                title={l.name}
                                subtitle={l.type}
                                status="Planlandı"
                                rightContent={
                                    <div className="text-right flex flex-col items-end">
                                        <span className="text-xs text-slate-400 font-medium">Tarih Aralığı</span>
                                        <DateDisplay value={l.sDate} endDate={l.eDate} className="text-sm font-bold text-slate-700" />
                                    </div>
                                }
                            />
                        ))}
                    </div>
                </DashboardWidget>
            </div>

            {/* İzin Talebi Detayı ve Onay/Red Modalı */}
            <Modal
                isOpen={!!reviewLeave}
                onClose={() => { setReviewLeave(null); setLeaveManagerNote(''); }}
                title="İzin Talebi Detayı"
                size="md"
                footer={
                    <div className="flex flex-wrap gap-2 justify-end w-full">
                        <Button variant="secondary" onClick={() => { setReviewLeave(null); setLeaveManagerNote(''); }} disabled={isProcessing}>
                            Vazgeç
                        </Button>
                        <Button
                            variant="danger"
                            onClick={handleRejectLeaveSubmit}
                            isLoading={isProcessing}
                            disabled={!leaveManagerNote.trim()}
                        >
                            Reddet
                        </Button>
                        <Button
                            variant="primary"
                            onClick={handleApproveLeaveSubmit}
                            isLoading={isProcessing}
                        >
                            Onayla
                        </Button>
                    </div>
                }
            >
                {reviewLeave && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                            <div>
                                <span className="text-slate-500 block mb-0.5">Personel</span>
                                <span className="font-bold text-slate-900">{reviewLeave.name}</span>
                                {(reviewLeave.staffTitle || reviewLeave.staffDepartment) && (
                                    <span className="block text-[11px] text-slate-500 mt-0.5">
                                        {[reviewLeave.staffTitle, reviewLeave.staffDepartment].filter(Boolean).join(' • ')}
                                    </span>
                                )}
                            </div>
                            <div>
                                <span className="text-slate-500 block mb-0.5">İzin Türü ve Durum</span>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold text-slate-900">{reviewLeave.type}</span>
                                    <StatusBadge value={reviewLeave.status || 'Beklemede'} size="sm" />
                                </div>
                            </div>
                            <div>
                                <span className="text-slate-500 block mb-0.5">Tarih Aralığı</span>
                                <span className="font-bold text-slate-900 tabular-nums">
                                    {reviewLeave.startDate ? formatDate(reviewLeave.startDate) : '-'} - {reviewLeave.endDate ? formatDate(reviewLeave.endDate) : '-'}
                                </span>
                            </div>
                            <div>
                                <span className="text-slate-500 block mb-0.5">Süre (İş Günü)</span>
                                <span className="font-bold text-primary tabular-nums">
                                    {calcWorkdays(reviewLeave.startDate, reviewLeave.endDate, reviewLeave.workdays)} iş günü
                                </span>
                            </div>
                            <div>
                                <span className="text-slate-500 block mb-0.5">Vekil Personel</span>
                                <span className="font-semibold text-slate-800">
                                    {reviewLeave.proxyUser?.displayName
                                        ? `${reviewLeave.proxyUser.displayName}${reviewLeave.proxyUser.title ? ` (${reviewLeave.proxyUser.title})` : ''}`
                                        : 'Atanmadı'}
                                </span>
                            </div>
                            <div>
                                <span className="text-slate-500 block mb-0.5">Talep Tarihi</span>
                                <span className="font-semibold text-slate-800 tabular-nums">
                                    {reviewLeave.createdAt ? formatDate(reviewLeave.createdAt) : '-'}
                                </span>
                            </div>
                        </div>

                        <div className="p-3.5 bg-white rounded-xl border border-slate-200 text-xs">
                            <span className="text-slate-500 font-semibold block mb-1">Personel Açıklaması</span>
                            <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                                {reviewLeave.description?.trim() ? reviewLeave.description : 'Açıklama girilmemiş.'}
                            </p>
                        </div>

                        <FormTextarea
                            label="Yönetici Notu (Ret işleminde zorunlu)"
                            rows={3}
                            placeholder="Onay notu veya ret gerekçesi yazabilirsiniz..."
                            value={leaveManagerNote}
                            onChange={(e) => setLeaveManagerNote(e.target.value)}
                        />
                    </div>
                )}
            </Modal>

            {/* İzin Reddetme ve Gerekçe Modalı */}
            <Modal
                isOpen={!!rejectLeave}
                onClose={() => { setRejectLeave(null); setRejectReason(''); }}
                title="İzin Talebini Reddet"
                size="md"
                footer={
                    <div className="flex gap-3 justify-end w-full">
                        <Button variant="secondary" onClick={() => { setRejectLeave(null); setRejectReason(''); }} disabled={isProcessing}>Vazgeç</Button>
                        <Button variant="danger" onClick={handleRejectLeaveSubmit} isLoading={isProcessing} disabled={!rejectReason.trim()}>Reddet</Button>
                    </div>
                }
            >
                {rejectLeave && (
                    <div className="space-y-4">
                        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs grid grid-cols-2 gap-2.5">
                            <div>
                                <span className="text-slate-500 block">Personel</span>
                                <span className="font-bold text-slate-900">{rejectLeave.name}</span>
                            </div>
                            <div>
                                <span className="text-slate-500 block">İzin Türü</span>
                                <span className="font-bold text-slate-900">{rejectLeave.type}</span>
                            </div>
                            <div>
                                <span className="text-slate-500 block">Tarih Aralığı</span>
                                <span className="font-bold text-slate-900 tabular-nums">
                                    {formatDate(rejectLeave.startDate)} - {formatDate(rejectLeave.endDate)}
                                </span>
                            </div>
                            <div>
                                <span className="text-slate-500 block">Süre</span>
                                <span className="font-bold text-primary tabular-nums">
                                    {calcWorkdays(rejectLeave.startDate, rejectLeave.endDate, rejectLeave.workdays)} iş günü
                                </span>
                            </div>
                        </div>
                        <FormTextarea
                            label="Ret Gerekçesi / Yönetici Notu"
                            required
                            rows={3}
                            placeholder="Örn: Bu tarihlerde şube denetimi planlı, alternatif tarih seçebilirsiniz."
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                        />
                    </div>
                )}
            </Modal>

            {/* Bağımsızlık Beyanı Detay Modalı */}
            <Modal
                isOpen={!!reviewDeclaration}
                onClose={() => { setReviewDeclaration(null); setDeclReviewNote(''); }}
                title="Bağımsızlık Beyanı Detayı"
                size="lg"
                footer={
                    <div className="flex flex-wrap justify-end gap-2 w-full">
                        <Button variant="secondary" onClick={() => { setReviewDeclaration(null); setDeclReviewNote(''); }} disabled={isReviewingDecl}>
                            Kapat
                        </Button>
                        {reviewDeclaration && (
                            <>
                                <Button
                                    variant="danger"
                                    disabled={isReviewingDecl || reviewDeclaration.userId === currentUser?.id || !declReviewNote.trim()}
                                    onClick={async () => {
                                        if (!declReviewNote.trim()) {
                                            showToast('Çıkar çatışması / atama kısıtı kararı için gerekçe yazmanız zorunludur.', 'warning');
                                            return;
                                        }
                                        setIsReviewingDecl(true);
                                        try {
                                            await auditApi.reviewIndependenceDeclaration(reviewDeclaration.id, {
                                                status: 'Sorun Var',
                                                reviewNotes: declReviewNote.trim(),
                                            });
                                            showToast('Çıkar çatışması / denetim atama kısıtı kaydedildi.', 'warning');
                                            setReviewDeclaration(null);
                                            setDeclReviewNote('');
                                            onDataChange();
                                        } catch (err) {
                                            showToast(getUserErrorMessage(err, 'Bağımsızlık beyanı güncellenemedi.'), 'error');
                                        } finally {
                                            setIsReviewingDecl(false);
                                        }
                                    }}
                                >
                                    Çıkar Çatışması / Atamayı Engelle
                                </Button>
                                <Button
                                    variant="primary"
                                    isLoading={isReviewingDecl}
                                    disabled={isReviewingDecl || reviewDeclaration.userId === currentUser?.id}
                                    onClick={async () => {
                                        setIsReviewingDecl(true);
                                        try {
                                            await auditApi.reviewIndependenceDeclaration(reviewDeclaration.id, {
                                                status: 'Onaylandı',
                                                reviewNotes: declReviewNote.trim() || undefined,
                                            });
                                            showToast('Bağımsızlık beyanı onaylandı.', 'success');
                                            setReviewDeclaration(null);
                                            setDeclReviewNote('');
                                            onDataChange();
                                        } catch (err) {
                                            showToast(getUserErrorMessage(err, 'Bağımsızlık beyanı onaylanamadı.'), 'error');
                                        } finally {
                                            setIsReviewingDecl(false);
                                        }
                                    }}
                                >
                                    Beyanı Onayla
                                </Button>
                            </>
                        )}
                    </div>
                }
            >
                {reviewDeclaration && (
                    <div className="space-y-4 text-xs">
                        <div className="grid grid-cols-2 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                            <div>
                                <span className="text-slate-500 block mb-0.5">Personel</span>
                                <span className="font-bold text-slate-900">{reviewDeclaration.name}</span>
                            </div>
                            <div>
                                <span className="text-slate-500 block mb-0.5">Durum</span>
                                <StatusBadge value={reviewDeclaration.status || 'Bekliyor'} size="sm" />
                            </div>
                            <div>
                                <span className="text-slate-500 block mb-0.5">Beyan Türü / Yıl</span>
                                <span className="font-bold text-slate-900">
                                    {reviewDeclaration.declarationType || 'Yıllık'} ({reviewDeclaration.year || '-'})
                                </span>
                            </div>
                            <div>
                                <span className="text-slate-500 block mb-0.5">Kapsam</span>
                                <span className="font-semibold text-slate-800">
                                    {reviewDeclaration.audit
                                        ? `${reviewDeclaration.audit.auditCode ? `${reviewDeclaration.audit.auditCode} — ` : ''}${reviewDeclaration.audit.title}`
                                        : reviewDeclaration.declarationType === 'Görev Bazlı'
                                          ? 'Görev Bazlı Beyan'
                                          : 'Yıllık Genel Beyan'}
                                </span>
                            </div>
                        </div>
                        <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                            <div className="flex justify-between">
                                <span className="text-slate-600">Finansal çıkar ilişkisi</span>
                                <Badge variant={reviewDeclaration.hasFinancialLink ? 'danger' : 'success'} size="sm">
                                    {reviewDeclaration.hasFinancialLink ? 'Beyan Edildi' : 'Yok'}
                                </Badge>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-600">İlgili birimde yakın/akraba</span>
                                <Badge variant={reviewDeclaration.hasFamilyLink ? 'danger' : 'success'} size="sm">
                                    {reviewDeclaration.hasFamilyLink ? 'Beyan Edildi' : 'Yok'}
                                </Badge>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-600">Son 2 yılda icrai görev</span>
                                <Badge variant={reviewDeclaration.hasPreviousRole ? 'danger' : 'success'} size="sm">
                                    {reviewDeclaration.hasPreviousRole ? 'Beyan Edildi' : 'Yok'}
                                </Badge>
                            </div>
                        </div>
                        {reviewDeclaration.conflictDetails && (
                            <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200">
                                <span className="text-amber-900 font-semibold block mb-1">Personel Açıklaması</span>
                                <p className="text-amber-950 leading-relaxed whitespace-pre-wrap">{reviewDeclaration.conflictDetails}</p>
                            </div>
                        )}
                        <FormTextarea
                            label="Yönetici Değerlendirme Notu"
                            rows={3}
                            value={declReviewNote}
                            onChange={(e) => setDeclReviewNote(e.target.value)}
                            placeholder="Onay veya denetim atama kısıtı gerekçesini yazınız..."
                        />
                        {reviewDeclaration.userId === currentUser?.id && (
                            <p className="text-[11px] font-medium text-amber-700">
                                Görev ayrılığı (4 Göz) ilkesi gereği kendi beyanınızı onaylayamazsınız.
                            </p>
                        )}
                    </div>
                )}
            </Modal>

            {/* Kapasite Takvimi ve Çakışma Modalı */}
            <Modal
                isOpen={!!selectedStaffForTimeline}
                onClose={() => setSelectedStaffForTimeline(null)}
                title={selectedStaffForTimeline ? `${selectedStaffForTimeline.displayName || selectedStaffForTimeline.firstName} - Aktif Görev Takvimi` : 'Görev Takvimi'}
                size="xl"
                footer={<ModalFooter onCancel={() => setSelectedStaffForTimeline(null)} cancelText="Kapat" />}
            >
                {selectedStaffForTimeline && (
                    <div className="space-y-4">
                        {(() => {
                            // Çakışma Analizi Mantığı
                            const assignments = selectedStaffForTimeline.activeAssignmentsList || [];
                            let hasConflict = false;
                            
                            // Tarih çakışmasını kabaca kontrol edelim (Statüleri 'Devam Ediyor' saydığımız için)
                            for (let i = 0; i < assignments.length; i++) {
                                for (let j = i + 1; j < assignments.length; j++) {
                                    const a = assignments[i];
                                    const b = assignments[j];
                                    if (a.startDate && a.endDate && b.startDate && b.endDate) {
                                        const aStart = new Date(a.startDate);
                                        const aEnd = new Date(a.endDate);
                                        const bStart = new Date(b.startDate);
                                        const bEnd = new Date(b.endDate);
                                        
                                        // Overlap check
                                        if (aStart <= bEnd && aEnd >= bStart) {
                                            hasConflict = true;
                                            a.isOverlapping = true;
                                            b.isOverlapping = true;
                                        }
                                    }
                                }
                            }

                            return (
                                <>
                                    {hasConflict && (
                                        <Alert 
                                            variant="error" 
                                            title="Tarih Çakışması" 
                                            description="İlgili personelin atandığı denetimlerin bazılarında tarih çakışması bulunmaktadır."
                                            icon={<AlertTriangle size={20} />}
                                        />
                                    )}
                                    
                                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 max-h-[400px] overflow-y-auto custom-scrollbar">
                                        {assignments.length === 0 ? (
                                            <EmptyState variant="minimal" icon={Calendar} title="Aktif Görev Yok" description="Personelin devam eden bir ataması bulunmuyor." />
                                        ) : (
                                            assignments.map((assignment: any, idx: number) => {
                                                const currentAuditId = assignment.id || assignment.auditId;
                                                const hasValidDates = assignment.startDate && assignment.endDate;
                                                const sDate = hasValidDates ? formatDate(assignment.startDate).slice(0, 5) : null;
                                                const eDate = hasValidDates ? formatDate(assignment.endDate) : null;
                                                
                                                return (
                                                    <DashboardListItem
                                                        key={idx}
                                                        title={
                                                            <a href={`/audit/audits/${currentAuditId}`} target="_blank" rel="noopener noreferrer" className="group inline-flex items-center font-semibold transition-all duration-200 text-sm text-slate-700 hover:text-primary">
                                                                <span className="border-b border-transparent group-hover:border-current transition-colors duration-200">
                                                                    {assignment.title}
                                                                </span>
                                                                <ArrowRight size={14} className="ml-1.5 shrink-0 transform transition-transform duration-200 group-hover:translate-x-1 opacity-60 group-hover:opacity-100" />
                                                            </a>
                                                        }
                                                        subtitle={assignment.role}
                                                        className={assignment.isOverlapping ? 'border-rose-200 bg-rose-50/30' : ''}
                                                        rightContent={
                                                            <div className="flex items-center gap-3">
                                                                {hasValidDates ? (
                                                                    <Badge variant={assignment.isOverlapping ? 'danger' : 'primary'} size="sm">
                                                                        <Calendar size={12} className="mr-1 inline-block"/> 
                                                                        {sDate} - {eDate}
                                                                    </Badge>
                                                                ) : (
                                                                    <Badge variant="outline" size="sm" className="text-slate-400">Planlanmadı</Badge>
                                                                )}
                                                                
                                                                <TableActions 
                                                                    items={[
                                                                        { label: 'Görevi Devret', icon: Target, onClick: () => setReassignAuditData({ auditId: currentAuditId, currentStaffId: selectedStaffForTimeline.id, auditTitle: assignment.title, role: assignment.role }) },
                                                                        { label: 'Ekipten Çıkar', icon: XCircle, variant: 'danger', onClick: () => setRemoveAuditData({ auditId: currentAuditId, currentStaffId: selectedStaffForTimeline.id, auditTitle: assignment.title, role: assignment.role }) }
                                                                    ]}
                                                                />
                                                            </div>
                                                        }
                                                    />
                                                );
                                            })
                                        )}
                                    </div>
                                </>
                            );
                        })()}
                    </div>
                )}
            </Modal>

            {/* Ekipten Çıkarma Onay Modalı */}
            <ConfirmModal
                isOpen={!!removeAuditData}
                onClose={() => setRemoveAuditData(null)}
                onConfirm={handleRemoveFromTeam}
                title="Ekipten Çıkarma İşlemi"
                message={`Bu personeli "${removeAuditData?.auditTitle}" görevinden çıkarmak istediğinize emin misiniz?`}
                type="danger"
                confirmText={isProcessing ? "İşleniyor..." : "Ekipten Çıkar"}
            />

            {/* Görev Devretme Modalı */}
            <Modal
                isOpen={!!reassignAuditData}
                onClose={() => { setReassignAuditData(null); setSelectedNewStaffIds([]); }}
                title="Görevi Devret"
                size="md"
                footer={
                    <div className="flex justify-end gap-3 w-full">
                        <Button variant="secondary" onClick={() => { setReassignAuditData(null); setSelectedNewStaffIds([]); }} disabled={isProcessing}>İptal</Button>
                        <Button variant="primary" onClick={handleReassignTask} disabled={selectedNewStaffIds.length === 0 || isProcessing}>
                            {isProcessing ? 'Devrediliyor...' : 'Görevi Devret'}
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <p className="text-sm text-gray-600">
                        <strong>"{reassignAuditData?.auditTitle}"</strong> görevi için yeni bir sorumlu seçin. Sadece uygun kapasiteye sahip personel listelenmektedir.
                    </p>
                    <CustomSelect
                        label={reassignAuditData?.role === 'Gözetmen' ? "Görevi Devralacak Gözetmen" : "Görevi Devralacak Personel (1'e 1 Değişim)"}
                        value={selectedNewStaffIds[0] || ""}
                        onChange={(val) => {
                            setSelectedNewStaffIds([val as string]);
                        }}
                        isMulti={false}
                        disabled={isProcessing}
                        placeholder="Lütfen seçiniz..."
                        options={staffs
                            .filter(s => s.id !== reassignAuditData?.currentStaffId)
                            .filter(s => (s.activeAssignmentsCount || 0) < 4)
                            .sort((a, b) => (a.activeAssignmentsCount || 0) - (b.activeAssignmentsCount || 0))
                            .map(s => ({
                                value: String(s.id),
                                label: `${s.displayName || s.firstName} (${s.title || 'Müfettiş'})`,
                                subtitle: `Mevcut Yük: ${s.activeAssignmentsCount || 0} / 4`
                            }))
                        }
                    />
                </div>
            </Modal>
        </div>
    );
};

export default ExecutiveTeam;

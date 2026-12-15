'use client';

import React from 'react';
import { Lock, ArrowLeft } from 'lucide-react';
import Button from '@/components/ui/Button';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import LoadingState from '@/components/ui/LoadingState';

interface RequireRoleProps {
    allowedRoles: string[];
    children: React.ReactNode;
}

const ROLE_ALIASES: Record<string, string[]> = {
    // Teftiş Kurulu rolleri
    MUFETTIS: ['AUDIT_INSPECTOR', 'INSPECTOR', 'AUDITOR', 'SENIOR_AUDITOR', 'JUNIOR_AUDITOR', 'ASSISTANT_AUDITOR', 'AUDIT_EXPERT', 'Müfettiş', 'Başmüfettiş', 'Kıdemli Müfettiş', 'Müfettiş Yardımcısı'],
    AUDITOR: ['AUDIT_INSPECTOR', 'INSPECTOR', 'AUDITOR', 'SENIOR_AUDITOR', 'MUFETTIS', 'Müfettiş'],
    AUDIT_INSPECTOR: ['AUDIT_INSPECTOR', 'INSPECTOR', 'AUDITOR', 'SENIOR_AUDITOR', 'MUFETTIS', 'Müfettiş', 'Başmüfettiş', 'Kıdemli Müfettiş', 'Müfettiş Yardımcısı'],
    GOZETIM_SORUMLUSU: ['AUDIT_SUPERVISOR', 'AUDIT_LEAD', 'Gözetim Sorumlusu'],
    AUDIT_LEAD: ['AUDIT_SUPERVISOR', 'AUDIT_LEAD', 'GOZETIM_SORUMLUSU', 'Gözetim Sorumlusu'],
    AUDIT_SUPERVISOR: ['AUDIT_SUPERVISOR', 'AUDIT_LEAD', 'GOZETIM_SORUMLUSU', 'Gözetim Sorumlusu'],
    KURUL_BASKANI: ['AUDIT_MANAGER', 'AUDIT_ADMIN', 'Teftiş Kurulu Müdürü', 'TEFTIS_KURULU_MUDURU', 'MANAGER'],
    AUDIT_MANAGER: ['AUDIT_MANAGER', 'AUDIT_ADMIN', 'KURUL_BASKANI', 'Teftiş Kurulu Müdürü', 'TEFTIS_KURULU_MUDURU', 'MANAGER'],
    AUDIT_ADMIN: ['AUDIT_ADMIN', 'AUDIT_MANAGER', 'KURUL_BASKANI', 'Teftiş Kurulu Müdürü'],

    // İç Kontrol ve Uyum rolleri
    DENETCI: ['CONTROL_OFFICER', 'CONTROL_MANAGER', 'CONTROL_ADMIN', 'COMPLIANCE_ADMIN', 'KONTROL_UZMANI', 'KONTROL_YONETICISI', 'IC_KONTROL_SORUMLUSU', 'İç Kontrolör', 'Kıdemli Kontrolör'],
    KONTROL_UZMANI: ['CONTROL_OFFICER', 'CONTROL_MANAGER', 'CONTROL_ADMIN', 'COMPLIANCE_ADMIN', 'DENETCI', 'KONTROL_YONETICISI', 'IC_KONTROL_SORUMLUSU', 'İç Kontrolör'],
    CONTROL_OFFICER: ['CONTROL_OFFICER', 'COMPLIANCE_ADMIN', 'KONTROL_UZMANI', 'DENETCI', 'IC_KONTROL_SORUMLUSU', 'İç Kontrolör'],
    KONTROL_YONETICISI: ['CONTROL_MANAGER', 'CONTROL_ADMIN', 'COMPLIANCE_ADMIN', 'İç Kontrol ve Uyum Müdürü'],
    CONTROL_MANAGER: ['CONTROL_MANAGER', 'CONTROL_ADMIN', 'COMPLIANCE_ADMIN', 'KONTROL_YONETICISI', 'İç Kontrol ve Uyum Müdürü'],
    CONTROL_ADMIN: ['CONTROL_ADMIN', 'CONTROL_MANAGER', 'COMPLIANCE_ADMIN', 'KONTROL_YONETICISI'],
    COMPLIANCE_ADMIN: ['COMPLIANCE_ADMIN', 'CONTROL_ADMIN', 'CONTROL_MANAGER', 'KONTROL_YONETICISI', 'SANCTION_ADMIN'],
    YONETICI: ['CONTROL_MANAGER', 'CONTROL_ADMIN', 'COMPLIANCE_ADMIN', 'KONTROL_YONETICISI'],

    // Risk Yönetimi rolleri (RISK_VIEWER yukarı doğru analist/uzman yetkisine yükseltilmez)
    RISK_UZMANI: ['RISK_ANALYST', 'RISK_MANAGER', 'RISK_ADMIN', 'RISK_YONETICI', 'RISK_YONETICISI', 'Risk Analisti', 'Risk Uzmanı'],
    RISK_ANALYST: ['RISK_ANALYST', 'RISK_UZMANI', 'RISK_MANAGER', 'RISK_ADMIN', 'Risk Analisti', 'Risk Uzmanı'],
    RISK_VIEWER: ['RISK_VIEWER', 'RISK_ANALYST', 'RISK_MANAGER', 'RISK_ADMIN', 'RISK_YONETICISI', 'RISK_UZMANI'],
    RISK_YONETICI: ['RISK_MANAGER', 'RISK_ADMIN', 'RISK_YONETICISI', 'Risk Yönetimi Müdürü'],
    RISK_YONETICISI: ['RISK_MANAGER', 'RISK_ADMIN', 'RISK_YONETICI', 'Risk Yönetimi Müdürü'],
    RISK_MANAGER: ['RISK_MANAGER', 'RISK_ADMIN', 'RISK_YONETICI', 'RISK_YONETICISI', 'Risk Yönetimi Müdürü'],
    RISK_ADMIN: ['RISK_ADMIN', 'RISK_MANAGER', 'RISK_YONETICI', 'RISK_YONETICISI'],

    // Yaptırım & MASAK Uyum rolleri (Officer rolleri Admin/Yönetici rolüne yükseltilmez)
    SANCTION_ADMIN: ['SANCTION_ADMIN', 'COMPLIANCE_ADMIN', 'UYUM_YONETICISI', 'CONTROL_MANAGER', 'CONTROL_ADMIN', 'Uyum Yöneticisi'],
    SANCTION_OFFICER: ['SANCTION_ADMIN', 'COMPLIANCE_ADMIN', 'SANCTION_OFFICER', 'COMPLIANCE_OFFICER', 'MASAK_OFFICER', 'UYUM_GOREVLISI', 'UYUM_YONETICISI', 'CONTROL_OFFICER', 'CONTROL_MANAGER', 'Uyum Görevlisi'],
    COMPLIANCE_OFFICER: ['COMPLIANCE_ADMIN', 'SANCTION_ADMIN', 'COMPLIANCE_OFFICER', 'SANCTION_OFFICER', 'MASAK_OFFICER', 'UYUM_GOREVLISI', 'UYUM_YONETICISI', 'CONTROL_OFFICER', 'CONTROL_MANAGER', 'Uyum Görevlisi'],
    MASAK_OFFICER: ['SANCTION_ADMIN', 'COMPLIANCE_ADMIN', 'MASAK_OFFICER', 'COMPLIANCE_OFFICER', 'SANCTION_OFFICER', 'UYUM_GOREVLISI', 'UYUM_YONETICISI', 'CONTROL_MANAGER', 'Uyum Görevlisi'],
    UYUM_GOREVLISI: ['COMPLIANCE_ADMIN', 'SANCTION_ADMIN', 'SANCTION_OFFICER', 'COMPLIANCE_OFFICER', 'MASAK_OFFICER', 'CONTROL_OFFICER', 'CONTROL_MANAGER', 'UYUM_YONETICISI', 'Uyum Görevlisi'],
    UYUM_YONETICISI: ['COMPLIANCE_ADMIN', 'SANCTION_ADMIN', 'CONTROL_MANAGER', 'CONTROL_ADMIN', 'KONTROL_YONETICISI', 'Uyum Yöneticisi'],

    // Denetlenen Birim / İzleyici
    BIRIM_KULLANICISI: ['AUDIT_UNIT', 'AUDIT_VIEWER', 'AUDITEE', 'UNIT_USER', 'Denetlenen Birim'],
    AUDIT_UNIT: ['AUDIT_UNIT', 'AUDIT_VIEWER', 'AUDITEE', 'BIRIM_KULLANICISI', 'Denetlenen Birim'],

    // Platform geneli yöneticiler (yalnızca gerçek sistem yöneticileri)
    SUPER_ADMIN: ['SUPER_ADMIN', 'ADMIN', 'SYSTEM_ADMIN', 'Admin', 'Sistem Yöneticisi'],
    ADMIN: ['ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN', 'Admin', 'Sistem Yöneticisi'],
    SYSTEM_ADMIN: ['SYSTEM_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'Sistem Yöneticisi'],
};

export default function RequireRole({ allowedRoles, children }: RequireRoleProps) {
    const { user, isLoading, hasRole } = useAuth();
    const pathname = usePathname();

    if (isLoading) {
        return (
            <div className="min-h-[300px] flex items-center justify-center">
                <LoadingState message="Yetki kontrolü yapılıyor..." className="bg-transparent" />
            </div>
        );
    }

    const expandedAllowedRoles = new Set<string>();
    for (const r of allowedRoles) {
        expandedAllowedRoles.add(r);
        const mapped = ROLE_ALIASES[r];
        if (mapped) {
            mapped.forEach((alias) => expandedAllowedRoles.add(alias));
        }
    }

    // Yalnızca platform geneli sistem yöneticileri tüm modüllerde otomatik geçiş hakkına sahiptir
    const isPlatformAdmin = user !== null && (hasRole('ADMIN') || hasRole('SYSTEM_ADMIN') || hasRole('SUPER_ADMIN'));
    const isAllowed =
        user !== null && (
            allowedRoles.includes('*') ||
            isPlatformAdmin ||
            Array.from(expandedAllowedRoles).some((role) => hasRole(role))
        );

    if (!isAllowed) {
        const isUnitUser = hasRole('AUDIT_UNIT') || hasRole('AUDIT_VIEWER') || hasRole('BIRIM_KULLANICISI');
        const currentMod = pathname?.startsWith('/control')
            ? 'control'
            : pathname?.startsWith('/risk')
            ? 'risk'
            : pathname?.startsWith('/audit')
            ? 'audit'
            : null;
        const fallbackHref = isUnitUser && currentMod ? `/${currentMod}/unit` : '/';
        const fallbackLabel = isUnitUser && currentMod ? "Birim Portalı'na Dön" : 'Modül Seçimine Dön';
        return (
            <div className="min-h-[400px] flex items-center justify-center p-6">
                <div className="max-w-md w-full bg-white border border-red-100 rounded-2xl p-8 text-center space-y-4 shadow-sm">
                    <div className="w-16 h-16 bg-red-50 text-red-700 rounded-2xl flex items-center justify-center mx-auto">
                        <Lock size={32} />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-gray-900">Erişim Engellendi / Yetki Yetersiz</h3>
                        <p className="text-xs text-gray-500 mt-1">Bu sayfaya erişim yetkiniz bulunmamaktadır. Erişim denemesi güvenlik kaydına işlenmiştir.</p>
                    </div>
                    <div className="pt-2">
                        <Link href={fallbackHref}>
                            <Button variant="secondary" leftIcon={<ArrowLeft size={16} />}>
                                {fallbackLabel}
                            </Button>
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return <>{children}</>;
}

'use client';

import React from 'react';
import { LucideIcon, Search, FolderOpen, AlertCircle } from 'lucide-react';
import Button from '@/components/ui/Button';
import EntityIcon from '@/components/ui/EntityIcon';
import { EntityType } from '@/lib/entity-config';

interface EmptyStateProps {
    icon?: LucideIcon;
    entityType?: EntityType;
    title?: string;
    description?: string;
    action?: { label: string; onClick: () => void; icon?: LucideIcon };
    /** `minimal`: kart içindeki kısa listelerde */
    variant?: 'default' | 'search' | 'error' | 'minimal';
    className?: string;
    /** Süzgeç yüzünden boşsa metin değişir ve süzgeci temizleme düğmesi çıkar */
    hasActiveFilters?: boolean;
    onClearFilters?: () => void;
}

const BICIM = {
    default: { kap: 'py-10', simge: 'text-slate-300', baslik: 'text-slate-600' },
    search: { kap: 'py-10', simge: 'text-slate-300', baslik: 'text-slate-600' },
    error: { kap: 'py-10', simge: 'text-red-300', baslik: 'text-red-700' },
    minimal: { kap: 'py-6', simge: 'text-slate-300', baslik: 'text-slate-500' },
};

export default function EmptyState({ icon, entityType, title = 'Kayıt yok', description, action, variant = 'default', className = '', hasActiveFilters = false, onClearFilters }: EmptyStateProps) {
    const b = BICIM[variant];
    const Simge = hasActiveFilters ? Search : icon ?? FolderOpen;
    const dugme = hasActiveFilters && onClearFilters ? { label: 'Süzgeci Temizle', onClick: onClearFilters, icon: undefined } : action;
    const boyut = variant === 'minimal' ? 28 : 40;

    return (
        <div className={`flex w-full flex-col items-center justify-center px-5 text-center ${b.kap} ${className}`}>
            <div className={`mb-3 ${b.simge}`}>
                {entityType && !hasActiveFilters ? <EntityIcon type={entityType} size={boyut} variant="text-only" className="opacity-50" /> : <Simge size={boyut} strokeWidth={1.5} />}
            </div>
            <p className={`text-sm font-semibold ${b.baslik}`}>{hasActiveFilters ? 'Aramanıza uyan kayıt yok' : title}</p>
            {description && !hasActiveFilters && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
            {dugme && (
                <Button size="sm" variant={variant === 'search' || hasActiveFilters ? 'secondary' : 'primary'} onClick={dugme.onClick} leftIcon={dugme.icon && <dugme.icon size={16} />} className="mt-4">
                    {dugme.label}
                </Button>
            )}
        </div>
    );
}

export function NoResultsState({ searchTerm, onClear }: { searchTerm?: string; onClear?: () => void }) {
    return <EmptyState icon={Search} variant="search" title={searchTerm ? `"${searchTerm}" için sonuç yok` : 'Aramanıza uyan kayıt yok'} action={onClear && { label: 'Süzgeci Temizle', onClick: onClear }} />;
}

export function NoDataState({
    entityName = 'kayıt',
    onAdd
}: {
    entityName?: string;
    onAdd?: () => void;
}) {
    return (
        <EmptyState
            icon={FolderOpen}
            title={`Henüz ${entityName} yok`}
            description={`İlk ${entityName}ınızı ekleyerek başlayın.`}
            action={onAdd ? { label: `${entityName.charAt(0).toLocaleUpperCase('tr-TR') + entityName.slice(1)} Ekle`, onClick: onAdd } : undefined}
        />
    );
}

export function ErrorState({
    title = 'Hata',
    message = 'Kayıtlar okunamadı',
    onRetry
}: {
    title?: string;
    message?: string;
    onRetry?: () => void;
}) {
    return (
        <EmptyState
            icon={AlertCircle}
            title={title}
            description={message}
            variant="error"
            action={onRetry ? { label: 'Tekrar Dene', onClick: onRetry } : undefined}
        />
    );
}

export function AccessDeniedState({
    title = 'Bu sayfayı açma yetkiniz yok',
    description = 'Erişim gerekiyorsa sistem yöneticinize başvurun.',
    backLabel = 'Modül Seçimine Dön',
    onBack
}: {
    title?: string;
    description?: string;
    backLabel?: string;
    onBack?: () => void;
}) {
    return (
        <EmptyState
            icon={AlertCircle}
            title={title}
            description={description}
            variant="error"
            action={onBack ? { label: backLabel, onClick: onBack } : undefined}
        />
    );
}

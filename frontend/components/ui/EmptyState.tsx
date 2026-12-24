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
    action?: {
        label: string;
        onClick: () => void;
        icon?: LucideIcon;
    };
    variant?: 'default' | 'search' | 'error' | 'minimal';
    className?: string;
    hasActiveFilters?: boolean;
    onClearFilters?: () => void;
}

export default function EmptyState({
    icon: IconProp,
    entityType,
    title: titleProp,
    description: descriptionProp,
    action,
    variant = 'default',
    className = '',
    hasActiveFilters,
    onClearFilters
}: EmptyStateProps) {
    const isFiltered = hasActiveFilters === true;

    const Icon = IconProp || (isFiltered ? Search : FolderOpen);

    let title = titleProp;
    let description = descriptionProp;
    let finalAction = action;

    if (hasActiveFilters !== undefined) {
        if (isFiltered) {
            if (!titleProp || titleProp === 'Kayıt Bulunamadı') {
                title = 'Arama kriterlerinize uygun kayıt bulunamadı';
            }
            if (!descriptionProp) {
                description = 'Filtreleri temizleyerek tüm kayıtları yeniden görüntüleyebilirsiniz.';
            }
            if (onClearFilters) {
                finalAction = {
                    label: 'Filtreleri Temizle',
                    onClick: onClearFilters
                };
            }
        } else {
            if (!titleProp || titleProp === 'Kayıt Bulunamadı' || titleProp === 'Arama kriterlerinize uygun kayıt bulunamadı') {
                title = 'Henüz kayıt bulunmuyor';
            }
            if (!descriptionProp) {
                description = 'Sistemde gösterilecek bir veri parçası henüz eklenmemiş.';
            }
            // If action was clear filters, suppress it when there are no active filters
            if (finalAction && (finalAction.label.toLowerCase().includes('temizle') || finalAction.label.toLowerCase().includes('clear'))) {
                finalAction = undefined;
            }
        }
    } else {
        // If hasActiveFilters prop is omitted but action is clear filters, check if description mentions filter
        if (finalAction && (finalAction.label.toLowerCase().includes('temizle') || finalAction.label.toLowerCase().includes('clear'))) {
            // Keep action as is for backward compatibility
        }
    }

    const variantStyles = {
        default: {
            container: 'py-12',
            icon: 'text-slate-300',
            title: 'text-slate-700',
            description: 'text-slate-500'
        },
        search: {
            container: 'py-8',
            icon: 'text-blue-200',
            title: 'text-slate-600',
            description: 'text-slate-400'
        },
        error: {
            container: 'py-12',
            icon: 'text-red-200',
            title: 'text-red-700',
            description: 'text-red-500'
        },
        minimal: {
            container: 'py-6',
            icon: 'text-slate-200',
            title: 'text-slate-500 text-sm',
            description: 'text-slate-400 text-xs'
        }
    }[variant];

    const iconSize = variant === 'minimal' ? 32 : 56;

    return (
        <div className={`w-full min-h-[220px] flex flex-col items-center justify-center text-center ${variantStyles.container} ${className}`}>
            <div className={`mb-4 ${variantStyles.icon}`}>
                {entityType ? (
                    <EntityIcon type={entityType} size={iconSize} variant="text-only" className="opacity-50" />
                ) : (
                    <Icon size={iconSize} strokeWidth={1.5} />
                )}
            </div>
            <h3 className={`font-semibold mb-1 ${variantStyles.title}`}>
                {title}
            </h3>
            {description && (
                <p className={`max-w-sm ${variantStyles.description}`}>
                    {description}
                </p>
            )}
            {finalAction && (() => {
                const isClearAction = Boolean(
                    finalAction.label.toLowerCase().includes('temizle') ||
                    finalAction.label.toLowerCase().includes('clear')
                );
                const useSearchButtonStyle = variant === 'search' || isFiltered || isClearAction;
                return (
                    <Button
                        variant={useSearchButtonStyle ? 'ghost' : 'primary'}
                        size={useSearchButtonStyle ? 'sm' : 'md'}
                        onClick={finalAction.onClick}
                        leftIcon={finalAction.icon ? <finalAction.icon size={16} /> : undefined}
                        className={useSearchButtonStyle ? "mt-2 text-primary hover:bg-primary/5 font-bold" : "mt-4 shadow-sm"}
                    >
                        {finalAction.label}
                    </Button>
                );
            })()}
        </div>
    );
}

// Pre-configured variants for common use cases
export function NoResultsState({
    searchTerm,
    onClear
}: {
    searchTerm?: string;
    onClear?: () => void;
}) {
    return (
        <EmptyState
            icon={Search}
            title="Sonuç bulunamadı"
            description={searchTerm ? `"${searchTerm}" için sonuç bulunamadı.` : 'Arama kriterlerinize uygun kayıt bulunamadı.'}
            variant="search"
            action={onClear ? { label: 'Filtreleri Temizle', onClick: onClear } : undefined}
            className="py-12 w-full"
        />
    );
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
    message = 'Bir hata oluştu',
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

'use client';
import React from 'react';
import Tooltip from '@/components/ui/Tooltip';
import Button from '@/components/ui/Button';
import IslemMenusu, { PASIF, TON } from '@/components/ui/IslemMenusu';
import { useYetki } from '@/context/AuthContext';
import type { KapaliNeden } from '@/lib/kapali';
import type { YetkiKodu } from '@/lib/permission-codes';
import { ISLEMLER, islemSirasi, type IslemKodu } from '@/lib/islemler';

/** Adı, simgesi, rengi ve menüdeki yeri işlem sözlüğünden gelir. */
export interface TableActionsItem {
    islem: IslemKodu;
    onClick: () => void;
    /** İşlem kapalıysa nedeni */
    disabled?: KapaliNeden;
    /** Başka bir işlem sürerken kapalı */
    bekle?: boolean;
    hidden?: boolean;
    /** Verilirse işlem yalnızca bu yetkilerden birine sahip kullanıcıya görünür. */
    yetki?: YetkiKodu | readonly YetkiKodu[];
}

interface TableActionsProps {
    items: TableActionsItem[];
    /** ghost: kart ve listelerdeki çerçevesiz görünüm */
    variant?: 'default' | 'ghost';
    className?: string;
}

export default function TableActions({ items, variant = 'default', className = '' }: TableActionsProps) {
    const yetkili = useYetki();
    const visibleItems = items
        .filter(item => !item.hidden && (!item.yetki || yetkili(...[item.yetki].flat())))
        .sort((a, b) => islemSirasi(a.islem) - islemSirasi(b.islem));
    const kaldirmaBasi = visibleItems.findIndex(item => islemSirasi(item.islem) >= islemSirasi('geriYukle'));

    const calistir = (item: TableActionsItem) => (e: React.MouseEvent) => {
        e.stopPropagation();
        item.onClick();
    };

    if (visibleItems.length === 0) return null;

    if (visibleItems.length === 1) {
        const [item] = visibleItems;
        const { ad, simge: Simge, ton } = ISLEMLER[item.islem];
        if (variant === 'ghost') {
            return (
                <Tooltip content={item.disabled ? `${ad}\n${item.disabled}` : ad} tiklayinca={!!item.disabled}>
                    <button type="button" aria-label={ad} disabled={item.bekle} aria-disabled={!!item.disabled || undefined} onClick={item.disabled ? e => e.stopPropagation() : calistir(item)} className={`p-2 rounded-lg flex items-center justify-center transition-colors ${item.disabled || item.bekle ? PASIF.satir : TON[ton].satir} ${className}`}>
                        <Simge size={18} />
                    </button>
                </Tooltip>
            );
        }
        return (
            <Button variant="secondary" size="sm" disabled={item.disabled} bekle={item.bekle} onClick={calistir(item)} leftIcon={<Simge size={16} />} className={`whitespace-nowrap ${ton === 'danger' ? '!text-red-600' : ''} ${className}`}>
                {ad}
            </Button>
        );
    }

    return (
        <IslemMenusu
            gorunum={variant === 'ghost' ? 'yalin' : 'satir'} className={className} cizgi={kaldirmaBasi}
            satirlar={visibleItems.map(({ islem, disabled, bekle, onClick }) => ({ anahtar: islem, ...ISLEMLER[islem], neden: disabled, bekle, onClick }))}
        />
    );
}

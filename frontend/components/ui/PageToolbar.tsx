'use client';

import React from 'react';
import { SearchInput } from './SearchInput';
import DataFilterPanel from './DataFilterPanel';
import DatePicker from './DatePicker';
import RefreshButton from './RefreshButton';
import { Filter, Download, Plus } from 'lucide-react';
import Button from './Button';
import { ALANLAR, aramaMetni, type ListeCubugu } from '@/lib/alanlar';
import type { YetkiKodu } from '@/lib/permission-codes';

interface PageToolbarProps {
    /** useListe ya da useSunucuListesi'nin verdiği arama ve süzgeçler */
    cubuk?: ListeCubugu;
    searchPlaceholder?: string;
    searchValue?: string;
    onSearchChange?: (val: string) => void;
    onRefresh?: () => Promise<void> | void;
    leftActions?: React.ReactNode;
    rightActions?: React.ReactNode;
    showAddButton?: boolean;
    onAddClick?: () => void;
    addButtonText?: string;
    /** Ekle düğmesi yalnızca bu yetkiyle görünür. */
    addYetki?: YetkiKodu | readonly YetkiKodu[];
    showExportButton?: boolean;
    onExportClick?: () => void;
    filters?: React.ReactNode;
    noSearch?: boolean;
}

const TarihSuzgeci = ({ tarih: { alan, bas, son, sec } }: { tarih: NonNullable<ListeCubugu['tarih']> }) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <DatePicker label={ALANLAR[alan]} value={bas} onChange={v => sec({ bas: v, son })} placeholder="Başlangıç" />
        <DatePicker label="&nbsp;" value={son} onChange={v => sec({ bas, son: v })} placeholder="Bitiş" />
    </div>
);

const PageToolbar: React.FC<PageToolbarProps> = ({
    cubuk,
    searchPlaceholder = cubuk?.aranan.length ? aramaMetni(cubuk.aranan) : 'Ara',
    searchValue = cubuk?.arama,
    onSearchChange = cubuk?.setArama,
    onRefresh = cubuk?.yenile,
    leftActions,
    rightActions,
    showAddButton = false,
    onAddClick,
    addButtonText = 'Yeni Ekle',
    addYetki,
    showExportButton = false,
    onExportClick,
    filters,
    noSearch = !!cubuk && !cubuk.aranan.length
}) => {
    /** Aranacak ve süzülecek bir şey yoksa kart çizilmez, düğmeler tek satırda durur */
    const sade = noSearch && !cubuk && !filters;
    return (
        <div className={`relative z-20 flex items-center justify-between ${sade ? `mb-4 gap-3 ${leftActions && (rightActions || showAddButton) ? 'max-sm:flex-col max-sm:items-stretch' : ''}` : 'mb-6 flex-col gap-4 rounded-xl border border-slate-100 bg-white/60 p-4 shadow-sm backdrop-blur-sm md:flex-row'}`}>
            {/* Left Side: Search & Primary Filters */}
            <div className={`flex min-w-0 flex-1 items-center gap-3 ${sade ? "" : "w-full md:w-auto"}`}>
                {!noSearch && (
                    <div className="w-full min-w-[180px] md:max-w-[380px]">
                        <SearchInput
                            placeholder={searchPlaceholder}
                            value={searchValue || ''}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => onSearchChange?.(e.target.value)}
                        />
                    </div>
                )}
                {leftActions}
                {/* Telefonda yenileme aramanın yanında durur */}
                {onRefresh && !noSearch && <RefreshButton onClick={onRefresh} className="shrink-0 sm:hidden" />}
            </div>

            {/* Right Side: Actions & Global Tools */}
            <div className={`flex flex-wrap items-center justify-end gap-2 ${sade ? "" : "w-full max-sm:[&>*]:grow max-sm:[&>*>button]:w-full md:w-auto xl:shrink-0 xl:flex-nowrap"}`}>
                {!!(cubuk?.suzgecler.length || cubuk?.tarih) && (
                    <DataFilterPanel
                        data={[]} onClear={cubuk.temizle}
                        fields={cubuk.suzgecler.map(s => ({ id: s.alan, label: ALANLAR[s.alan], accessor: () => null, value: s.secili, onChange: s.sec, staticOptions: s.secenekler, isMulti: !s.tek }))}
                        extraActiveCount={cubuk.tarih ? Number(!!cubuk.tarih.bas) + Number(!!cubuk.tarih.son) : 0}
                        extraContent={cubuk.tarih && <TarihSuzgeci tarih={cubuk.tarih} />}
                    />
                )}
                {filters}

                {showExportButton && (
                    <Button
                        variant="secondary"
                        className="gap-2"
                        onClick={onExportClick}
                        leftIcon={<Download size={18} />}
                    >
                        Dışa Aktar
                    </Button>
                )}

                {rightActions}

                {showAddButton && (
                    <Button
                        yetki={addYetki}
                        onClick={onAddClick}
                        className="gap-2 shadow-sm whitespace-nowrap"
                        leftIcon={<Plus size={18} />}
                    >
                        {addButtonText}
                    </Button>
                )}

                {onRefresh && <RefreshButton onClick={onRefresh} className={noSearch ? 'max-sm:!w-9 max-sm:!grow-0' : 'max-sm:hidden'} />}
            </div>
        </div>
    );
};

export default PageToolbar;

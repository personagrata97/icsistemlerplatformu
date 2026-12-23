'use client';
import FormInput from '@/components/ui/FormInput';

import React, { useState, useRef, useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, CheckCircle, X, Search } from 'lucide-react';
import OverflowTooltip from '@/components/ui/OverflowTooltip';

interface Option {
    value: string;
    label: string;
    subtitle?: string;
    disabled?: boolean;
    className?: string; // Color styling for the option
}

interface CustomSelectProps {
    value: string | string[];
    onChange: (value: string | string[]) => void;
    options: Option[];
    placeholder?: string;
    label?: string;
    required?: boolean;
    isMulti?: boolean;
    isCreatable?: boolean;
    disabled?: boolean;
    showSearch?: boolean;
    isSearchable?: boolean;
    error?: boolean;
    variant?: 'primary' | 'secondary' | 'ghost' | 'outline' | 'default';
    size?: 'sm' | 'md' | 'lg';
    className?: string; // Added for extra flexibility
    labelClassName?: string; // Added for custom label styling
    checkAllOption?: boolean;
    readOnlyView?: boolean;
}

export default function CustomSelect({
    value,
    onChange,
    options,
    placeholder = 'Seçiniz...',
    label,
    required = false,
    isMulti = false,
    isCreatable = false,
    disabled = false,
    showSearch = false,
    isSearchable = false,
    error = false,
    variant = 'default',
    size = 'md',
    className = '',
    labelClassName = '',
    checkAllOption = false,
    readOnlyView = false
}: CustomSelectProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [activeIndex, setActiveIndex] = useState(-1);
    const listId = useId();
    const triggerRef = useRef<HTMLDivElement>(null);

    // Internal showSearch determination
    const finalShowSearch = showSearch || isSearchable || isCreatable;
    const [position, setPosition] = useState({ top: 0 as number | undefined, bottom: undefined as number | undefined, left: 0, width: 0, maxHeight: 300 });
    const dropdownRef = useRef<HTMLDivElement>(null);
    const modalRef = useRef<HTMLDivElement>(null);

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node) &&
                modalRef.current && !modalRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        const handleScroll = (event: Event) => {
            // Sadece ana pencere veya doküman seviyesindeki gerçek kaydırmalarda kapat.
            // Modal içindeki kaydırmalar dropdown'ı kapatmamalı.
            if (event.target !== window && event.target !== document) {
                return;
            }
            setIsOpen(false);
        };

        const handleResize = () => setIsOpen(false);

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
            window.addEventListener('resize', handleResize);
            window.addEventListener('scroll', handleScroll, true);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('resize', handleResize);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, [isOpen]);

    // Calculate position when opening
    useEffect(() => {
        if (isOpen && dropdownRef.current) {
            const updatePosition = () => {
                if (dropdownRef.current) {
                    const rect = dropdownRef.current.getBoundingClientRect();
                    const spaceBelow = window.innerHeight - rect.bottom;
                    const spaceAbove = rect.top;
                    const dropdownHeight = 350;

                    const openUpwards = spaceBelow < dropdownHeight && spaceAbove > spaceBelow;

                    setPosition({
                        top: openUpwards ? undefined : rect.bottom + 4,
                        bottom: openUpwards ? window.innerHeight - rect.top + 4 : undefined,
                        left: rect.left,
                        width: rect.width,
                        maxHeight: openUpwards ? Math.max(spaceAbove - 20, 150) : Math.max(spaceBelow - 20, 150)
                    });
                }
            };

            updatePosition();
            // Recalculate on next frame to ensure correct placement if layout shifts
            requestAnimationFrame(updatePosition);
        }
    }, [isOpen]);

    // Filter options based on search
    const safeSearch = String(searchTerm || '').toLocaleLowerCase('tr-TR');
    const filteredOptions = (options || []).filter(option =>
        String(option?.label ?? '').toLocaleLowerCase('tr-TR').includes(safeSearch) ||
        String(option?.subtitle ?? '').toLocaleLowerCase('tr-TR').includes(safeSearch)
    );

    const handleSelect = (optionValue: string, optionDisabled?: boolean) => {
        if (optionDisabled) return;

        if (isMulti) {
            const currentValues = Array.isArray(value) ? value : [];
            const newValues = currentValues.includes(optionValue)
                ? currentValues.filter(v => v !== optionValue)
                : [...currentValues, optionValue];
            onChange(newValues);
        } else {
            onChange(optionValue);
            setIsOpen(false);
        }
        
        // Reset search term when a selection is made
        if (isCreatable) {
            setSearchTerm('');
        }
    };

    const exactMatchExists = (options || []).some(o => String(o?.label ?? '').toLocaleLowerCase('tr-TR') === safeSearch);
    
    // Create base display options
    let displayOptions = [...filteredOptions];
    
    // Add custom selected values to the dropdown so they can be unchecked
    if (isCreatable) {
        const currentValues = Array.isArray(value) ? value : (value ? [value] : []);
        currentValues.forEach(val => {
            const existsInOptions = (options || []).some(o => o.value === val);
            const existsInDisplay = displayOptions.some(o => o.value === val);
            if (!existsInOptions && !existsInDisplay) {
                // If it matches search term or search term is empty, show it
                if (searchTerm.trim() === '' || val.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR'))) {
                    displayOptions.push({
                        value: val,
                        label: val,
                        className: 'text-primary'
                    });
                }
            }
        });
    }

    if (isCreatable && searchTerm.trim() !== '' && !exactMatchExists) {
        displayOptions.push({
            value: searchTerm.trim(),
            label: `Ekle: "${searchTerm.trim()}"`,
            className: 'text-primary font-bold'
        });
    }

    const isSelected = (optionValue: string) => {
        if (isMulti) {
            return Array.isArray(value) && value.includes(optionValue);
        }
        return value === optionValue;
    };

    const toggleDropdown = () => {
        if (!disabled) {
            setIsOpen(!isOpen);
            setSearchTerm(''); // Reset search on open
            setActiveIndex((options || []).findIndex(o => o.value === value));
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        const inSearch = (e.target as HTMLElement).tagName === 'INPUT';
        if (!isOpen) {
            if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
                e.preventDefault();
                toggleDropdown();
            }
            return;
        }
        if (e.key === 'Escape') {
            // Yalnızca liste kapanır; içinde bulunduğu pencere açık kalır.
            e.preventDefault();
            e.stopPropagation();
            setIsOpen(false);
            triggerRef.current?.focus();
        } else if (e.key === 'Tab') {
            setIsOpen(false);
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const step = e.key === 'ArrowDown' ? 1 : -1;
            let next = activeIndex + step;
            while (displayOptions[next]?.disabled) next += step;
            if (displayOptions[next]) {
                setActiveIndex(next);
                document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
            }
        } else if (e.key === 'Enter' || (e.key === ' ' && !inSearch)) {
            const option = displayOptions[activeIndex];
            e.preventDefault();
            if (option) {
                handleSelect(option.value, option.disabled);
                if (!isMulti) triggerRef.current?.focus();
            }
        }
    };

    const selectedOption = isMulti ? undefined : (options || []).find(o => o.value === value);
    const containerDynamicClass = selectedOption?.className ? selectedOption.className : '';

    const variants = {
        default: "bg-white border border-slate-200 text-slate-900 rounded-xl px-3.5 text-sm transition-all duration-200 hover:border-slate-300",
        primary: "bg-[#009c45] hover:bg-[#007a36] text-white shadow-md rounded-lg font-semibold px-4 h-9",
        secondary: "bg-white text-slate-700 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 shadow-sm rounded-lg font-semibold px-4 h-9",
        ghost: "bg-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100 shadow-none rounded-lg font-semibold px-4 h-9",
        outline: "bg-transparent border border-slate-300 text-slate-700 hover:border-slate-400 hover:text-slate-900 shadow-none rounded-lg font-semibold px-4 h-9"
    };

    const sizes = {
        sm: 'h-8 px-3 text-xs',
        md: 'h-9 px-4 text-sm',
        lg: 'h-10 px-6 text-base',
    };

    const variantClass = variant !== 'default' ? variants[variant] : variants.default;
    const sizeClass = variant !== 'default' ? sizes[size] : '';

    return (
        <div className={`relative flex flex-col w-full ${disabled ? 'opacity-60 pointer-events-none' : ''} ${className}`} ref={dropdownRef}>
            {label && (
                <label title={label} className={labelClassName || "block text-xs font-semibold leading-5 min-h-[20px] text-slate-700 mb-1.5"}>
                    {label}
                    {required && !label.trim().endsWith('*') && (
                        <span className="text-rose-500 ml-0.5">*</span>
                    )}
                </label>
            )}

            {readOnlyView ? (
                <div className={`w-full h-[42px] flex items-center rounded-xl border border-transparent bg-slate-50/70 px-3.5 text-sm font-medium text-slate-900 ${className || ''}`}>
                    {!value || (Array.isArray(value) && value.length === 0) ? (
                        <span className="text-slate-400">-</span>
                    ) : isMulti ? (
                        <span className="text-slate-900 font-medium text-sm">{(value as string[]).join(', ')}</span>
                    ) : (
                        <span className="text-slate-900 font-medium">
                            {selectedOption?.label || value}
                        </span>
                    )}
                </div>
            ) : (
                <div
                    className={`
                        w-full flex items-center justify-between cursor-pointer transition-all gap-2 select-none outline-none focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/20
                        ${variantClass} ${sizeClass} ${variant === 'default' ? 'h-[42px] min-h-[42px]' : ''}
                        ${isOpen && variant === 'default' ? 'border-primary ring-4 ring-primary/10' : ''}
                        ${isOpen && variant !== 'default' ? 'ring-2 ring-primary/20 border-primary' : ''}
                        ${error ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-200' : ''}
                        ${containerDynamicClass} 
                    `}
                    style={{ WebkitTapHighlightColor: 'transparent' }}
                    onClick={toggleDropdown}
                    onKeyDown={handleKeyDown}
                    ref={triggerRef}
                    tabIndex={disabled ? -1 : 0}
                    role="combobox"
                    aria-label={label || placeholder}
                    aria-haspopup="listbox"
                    aria-expanded={isOpen}
                    aria-controls={isOpen ? listId : undefined}
                    aria-activedescendant={isOpen && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
                    aria-required={required || undefined}
                    aria-disabled={disabled || undefined}
                >
                    <div className="flex-1 overflow-hidden flex items-center">
                        {!value || (Array.isArray(value) && value.length === 0) ? (
                            <span className="text-slate-400 font-normal truncate">{selectedOption?.label ?? placeholder}</span>
                        ) : isMulti ? (
                            <span className="text-slate-800 font-medium text-sm">{(value as string[]).length} seçildi</span>
                        ) : (
                            <OverflowTooltip content={selectedOption?.label || value as string}>
                                <span className={`truncate font-medium block ${selectedOption?.className ? 'text-inherit' : 'text-slate-800'}`}>
                                    {selectedOption?.label || value}
                                </span>
                            </OverflowTooltip>
                        )}
                    </div>
                    <ChevronDown size={14} className={`text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''} ${selectedOption?.className ? 'text-current opacity-70' : ''}`} />
                </div>
            )}

            {
                isOpen && position.width > 0 && typeof document !== 'undefined' && createPortal(
                    <div
                        ref={modalRef}
                        onKeyDown={handleKeyDown}
                        data-ignore-outside-clicks="true"
                        className="fixed z-[999999] bg-white/95 backdrop-blur-md border border-slate-200/60 rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col"
                        style={{
                            ...(position.top !== undefined ? { top: position.top } : {}),
                            ...(position.bottom !== undefined ? { bottom: position.bottom } : {}),
                            left: position.left,
                            minWidth: position.width,
                            width: 'auto',
                            maxWidth: `calc(100vw - ${position.left + 16}px)`,
                            maxHeight: position.maxHeight
                        }}
                    >
                        {finalShowSearch && (
                            <div className="p-3 border-b border-slate-100 bg-slate-50/50">
                                <div className="relative">
                                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <FormInput
                                        type="text"
                                        className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all bg-white"
                                        placeholder="Ara..."
                                        value={searchTerm}
                                        onChange={(e) => { setSearchTerm(e.target.value); setActiveIndex(e.target.value ? 0 : -1); }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' && isCreatable && searchTerm.trim() !== '') {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                const exactMatch = filteredOptions.find(o => o.label.toLocaleLowerCase('tr-TR') === searchTerm.toLocaleLowerCase('tr-TR'));
                                                if (exactMatch) {
                                                    handleSelect(exactMatch.value);
                                                } else {
                                                    handleSelect(searchTerm.trim());
                                                }
                                            }
                                        }}
                                        ref={(input) => {
                                            if (input) input.focus({ preventScroll: true });
                                        }}
                                        onClick={(e) => e.stopPropagation()}
                                    />
                                </div>
                            </div>
                        )}

                        {isMulti && checkAllOption && (
                            <div className="px-3 py-2 border-b border-gray-100 flex justify-between items-center bg-gray-50/30">
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        const allValues = options.filter(o => !o.disabled).map(o => o.value);
                                        onChange(allValues);
                                    }}
                                    className="text-xs font-semibold text-primary hover:bg-primary/5 px-2 py-1 flex items-center gap-1.5 rounded transition-colors"
                                >
                                    <CheckCircle size={14} strokeWidth={2.5} />
                                    <span>Tümünü Seç</span>
                                </button>
                                {Array.isArray(value) && value.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onChange([]);
                                        }}
                                        className="text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2 py-1 flex items-center gap-1.5 rounded transition-colors"
                                    >
                                        <X size={14} strokeWidth={2.5} />
                                        <span>Temizle</span>
                                    </button>
                                )}
                            </div>
                        )}

                        <div id={listId} role="listbox" aria-label={label || placeholder} aria-multiselectable={isMulti || undefined} className="p-1.5 overflow-y-auto custom-scrollbar flex-1 min-h-0">
                            {displayOptions.length === 0 ? (
                                <div className="py-3 text-center text-xs text-gray-500">Sonuç bulunamadı</div>
                            ) : (
                                displayOptions.map((option, index) => {
                                    const selected = isSelected(option.value);
                                    return (
                                        <div
                                            key={option.value}
                                            id={`${listId}-${index}`}
                                            role="option"
                                            aria-selected={selected}
                                            aria-disabled={option.disabled || undefined}
                                            className={`
                                            ${index === activeIndex ? 'ring-1 ring-inset ring-primary/40' : ''}
                                            flex items-center justify-between px-3 py-2.5 text-sm rounded-lg transition-all duration-200 mb-0.5 last:mb-0
                                            ${option.disabled ? 'opacity-50 cursor-not-allowed bg-slate-50' : 'cursor-pointer'}
                                            ${selected && !option.disabled ? 'bg-primary/10 text-primary font-bold shadow-sm' : ''}
                                            ${!selected && !option.disabled ? 'text-slate-600 hover:bg-slate-50 hover:text-slate-900' : ''}
                                            ${option.className && !selected ? option.className.replace('bg-', 'hover:bg-').replace('border-', 'hover:border-') : ''}  
                                        `}
                                            onClick={() => handleSelect(option.value, option.disabled)}
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className={`
                                                    w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 transition-all
                                                    ${selected ? 'bg-primary border-primary' : 'border-gray-300 bg-white'}
                                                    ${option.disabled ? 'bg-gray-100' : ''}
                                                `}>
                                                    {selected && <Check size={12} className="text-white" />}
                                                </div>
                                                <div className="flex flex-col leading-tight">
                                                    <span className={option.className ? option.className.split(' ').filter(c => c.startsWith('text-')).join(' ') : ''}>
                                                        {option.label}
                                                    </span>
                                                    {option.subtitle && <span className="text-[10px] text-gray-400 font-normal">{option.subtitle}</span>}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                    </div>,
                    document.body
                )
            }
        </div >
    );
}

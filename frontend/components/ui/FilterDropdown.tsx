import { Filter, ChevronDown } from 'lucide-react';
import { useRef, useState, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { acilirKonum } from '@/lib/acilir-konum';
import Button from './Button';

const EN = 320;

interface FilterDropdownProps {
    label?: string;
    activeCount?: number;
    onClear?: () => void;
    children: React.ReactNode;
    onApply?: () => void;
    className?: string;
}

export function FilterDropdown({
    label = 'Filtrele',
    activeCount = 0,
    onClear,
    children,
    onApply,
    className
}: FilterDropdownProps) {
    const [isOpen, setIsOpen] = useState(false);
    const triggerRef = useRef<HTMLDivElement>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const [konum, setKonum] = useState<React.CSSProperties | null>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Element;
            
            // Eğer tıklanan element portal içindeyse (örn: CustomSelect dropdown'ı), kapatma.
            if (target.closest('[data-ignore-outside-clicks="true"]')) {
                return;
            }

            if (triggerRef.current && !triggerRef.current.contains(target) &&
                dropdownRef.current && !dropdownRef.current.contains(target)) {
                setIsOpen(false);
            }
        };

        const handleScroll = (event: Event) => {
            if (event.target !== window && event.target !== document) return;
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

    useLayoutEffect(() => {
        setKonum(isOpen && triggerRef.current ? acilirKonum(triggerRef.current, { en: EN, boy: 450, hiza: 'sag' }) : null);
    }, [isOpen]);

    const handleApply = () => {
        onApply?.();
        setIsOpen(false);
    };

    return (
        <div ref={triggerRef} className={`relative ${className || ''}`}>
            <Button
                variant={activeCount > 0 ? 'primary' : 'secondary'}
                onClick={() => setIsOpen(!isOpen)}
                leftIcon={<Filter size={18} />}
                rightIcon={<ChevronDown size={14} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />}
                className=""
            >
                {label}
                {activeCount > 0 && (
                    <span className="ml-2 bg-white text-primary px-1.5 py-0.5 rounded text-xs font-bold shadow-sm border border-primary/10">
                        {activeCount}
                    </span>
                )}
            </Button>

            {isOpen && konum && createPortal(
                <div 
                    ref={dropdownRef} data-acilir-sinir
                    className="bg-white rounded-lg shadow-xl border border-slate-100 z-[9000] p-4 animate-in fade-in zoom-in-95 duration-200 flex flex-col"
                    style={{ ...konum, width: EN }}
                >
                    <div className="flex justify-between items-center mb-4 border-b pb-2 flex-shrink-0">
                        <span className="font-semibold text-sm text-slate-800">Filtreler</span>
                        {onClear && (
                            <button
                                type="button"
                                onClick={() => { onClear(); }}
                                className="text-xs font-semibold text-primary hover:bg-primary/5 px-2 py-0.5 rounded transition-colors"
                            >
                                Temizle
                            </button>
                        )}
                    </div>

                    <div className="space-y-3 overflow-y-auto custom-scrollbar flex-1 px-1.5 py-1 -mx-1.5 -my-1">
                        {children}
                    </div>

                    <div className="pt-3 mt-4 border-t border-slate-100 flex-shrink-0">
                        <Button
                            onClick={handleApply}
                            className="w-full shadow-lg shadow-primary/20"
                        >
                            Uygula
                        </Button>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}


import React, { useState, useRef, useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import type { KapaliNeden } from '@/lib/kapali';

/**
 * Sistemdeki tek ipucu. Tarayıcının title özelliği kullanılmaz (merkezilik.spec.ts denetler).
 * Ne zaman konur: yazısı olmayan simge düğmesinde, kırpılan metinde (OverflowTooltip), kapalı düğme ya da sekmenin nedeninde,
 * bir de sayının nasıl hesaplandığını ya da neyi dışarıda bıraktığını söylemek için (infoTooltip).
 * Ekranda zaten yazanı yinelemez; mevzuat dayanağı ipucunda değil, detay penceresinde yer alır.
 */
interface TooltipProps {
    content: React.ReactNode;
    children: React.ReactElement;
    position?: 'top' | 'bottom' | 'left' | 'right';
    delay?: number;
    disabled?: boolean;
    /** Kapalı düğmede tıklayınca (dokunmatik ekranda) da görünür */
    tiklayinca?: boolean;
}

const Tooltip: React.FC<TooltipProps> = ({
    content,
    children,
    position = 'top',
    delay = 100,
    disabled = false,
    tiklayinca = false
}) => {
    const kimlik = useId();
    const [isVisible, setIsVisible] = useState(false);
    const [coords, setCoords] = useState({ top: 0, left: 0 });
    const triggerRef = useRef<HTMLElement>(null);
    const tooltipRef = useRef<HTMLDivElement>(null);
    const timerRef = useRef<NodeJS.Timeout | null>(null);

    const updateCoords = () => {
        if (triggerRef.current && tooltipRef.current) {
            const triggerRect = triggerRef.current.getBoundingClientRect();
            const tooltipRect = tooltipRef.current.getBoundingClientRect();

            let top = 0;
            let left = 0;
            let effectivePosition = position;

            const scrollY = window.pageYOffset || document.documentElement.scrollTop;
            const scrollX = window.pageXOffset || document.documentElement.scrollLeft;

            // SMART POSITIONING (FLIP): Check if tooltip overflows top boundary
            if (position === 'top' && triggerRect.top < tooltipRect.height + 20) {
                effectivePosition = 'bottom';
            } 
            // Check if tooltip overflows bottom boundary
            else if (position === 'bottom' && window.innerHeight - triggerRect.bottom < tooltipRect.height + 20) {
                effectivePosition = 'top';
            }

            // Simplified and robust positioning
            if (effectivePosition === 'top') {
                top = triggerRect.top + scrollY - tooltipRect.height - 10;
                left = triggerRect.left + scrollX + (triggerRect.width / 2) - (tooltipRect.width / 2);
            } else if (effectivePosition === 'bottom') {
                top = triggerRect.bottom + scrollY + 10;
                left = triggerRect.left + scrollX + (triggerRect.width / 2) - (tooltipRect.width / 2);
            } else if (effectivePosition === 'left') {
                top = triggerRect.top + scrollY + (triggerRect.height / 2) - (tooltipRect.height / 2);
                left = triggerRect.left + scrollX - tooltipRect.width - 10;
            } else if (effectivePosition === 'right') {
                top = triggerRect.top + scrollY + (triggerRect.height / 2) - (tooltipRect.height / 2);
                left = triggerRect.right + scrollX + 10;
            }

            // Viewport boundary protection (Horizontal)
            const padding = 10;
            if (left < padding) left = padding;
            if (left + tooltipRect.width > window.innerWidth - padding) {
                left = window.innerWidth - tooltipRect.width - padding;
            }

            setCoords({ top, left });
            return effectivePosition;
        }
        return position;
    };

    const handleMouseEnter = () => {
        if (disabled) return;
        timerRef.current = setTimeout(() => {
            setIsVisible(true);
        }, delay);
    };

    const handleMouseLeave = () => {
        if (timerRef.current) clearTimeout(timerRef.current);
        setIsVisible(false);
    };

    const [activePosition, setActivePosition] = useState(position);

    useEffect(() => {
        if (isVisible && !disabled) {
            const newPos = updateCoords();
            if (newPos) setActivePosition(newPos);

            // Double check position after render to ensure accuracy
            const timeoutId = setTimeout(() => {
                const updatedPos = updateCoords();
                if (updatedPos) setActivePosition(updatedPos);
            }, 0);
            return () => clearTimeout(timeoutId);
        }
    }, [isVisible, disabled]);

    // Clone the child to attach event listeners and merge refs
    const trigger = React.cloneElement(children, {
        ref: (node: HTMLElement) => {
            (triggerRef as React.MutableRefObject<HTMLElement | null>).current = node;
            const childRef = (children as any).ref;
            if (typeof childRef === 'function') {
                childRef(node);
            } else if (childRef && typeof childRef === 'object') {
                childRef.current = node;
            }
        },
        onMouseEnter: (e: React.MouseEvent) => {
            handleMouseEnter();
            if (children.props.onMouseEnter) children.props.onMouseEnter(e);
        },
        onMouseLeave: (e: React.MouseEvent) => {
            handleMouseLeave();
            if (children.props.onMouseLeave) children.props.onMouseLeave(e);
        },
        // Klavyeyle gezilirken de açılır; fareyle tıklanınca açık kalmaz.
        onFocus: (e: React.FocusEvent) => {
            if ((e.target as HTMLElement).matches(':focus-visible')) handleMouseEnter();
            children.props.onFocus?.(e);
        },
        onBlur: (e: React.FocusEvent) => {
            handleMouseLeave();
            children.props.onBlur?.(e);
        },
        onMouseDown: (e: React.MouseEvent) => {
            if (tiklayinca && !disabled) setIsVisible(true); else handleMouseLeave();
            children.props.onMouseDown?.(e);
        },
        'aria-describedby': isVisible && !disabled ? kimlik : children.props['aria-describedby'],
    });

    return (
        <>
            {trigger}
            {isVisible && !disabled && createPortal(
                <div
                    ref={tooltipRef}
                    id={kimlik}
                    role="tooltip"
                    style={{
                        position: 'absolute',
                        top: `${coords.top}px`,
                        left: `${coords.left}px`,
                        zIndex: 100010, // Must be higher than Toast (100001) and Modals (9999)
                        pointerEvents: 'none',
                        visibility: coords.top === 0 && coords.left === 0 ? 'hidden' : 'visible'
                    }}
                    className="tooltip-container z-[100010] pointer-events-none"
                >
                    <div className="relative bg-white/95 text-slate-700 text-xs font-medium py-1.5 px-3 rounded-lg shadow-xl border border-slate-200/80 backdrop-blur-md animate-tooltip-in w-max max-w-[320px] whitespace-pre-line break-words leading-relaxed">
                        {content}
                        {/* Arrow */}
                        <div className={`absolute w-2 h-2 bg-white border-slate-200/80 transform rotate-45 ${activePosition === 'top' ? 'bottom-[-5px] left-1/2 -translate-x-1/2 border-r border-b' :
                            activePosition === 'bottom' ? 'top-[-5px] left-1/2 -translate-x-1/2 border-l border-t' :
                                activePosition === 'left' ? 'right-[-5px] top-1/2 -translate-y-1/2 border-r border-t' :
                                    'left-[-5px] top-1/2 -translate-y-1/2 border-l border-b'
                            }`} />
                    </div>
                </div>,
                document.body
            )}
        </>
    );
};

export default Tooltip;

/** Kapalı düğme ya da alanın üzerine gelince nedenini gösterir. */
export const KapaliIpucu = ({ neden, children }: { neden: KapaliNeden; children: React.ReactElement }) => <Tooltip content={neden || ''} disabled={!neden} tiklayinca>{children}</Tooltip>;

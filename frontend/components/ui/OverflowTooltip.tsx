import React, { useRef, useState, useEffect, useCallback } from 'react';
import Tooltip from './Tooltip';

interface OverflowTooltipProps {
    content: React.ReactNode;
    children: React.ReactNode;
    className?: string;
}

export default function OverflowTooltip({ content, children, className = '' }: OverflowTooltipProps) {
    const textRef = useRef<HTMLDivElement>(null);
    const [isTruncated, setIsTruncated] = useState(false);

    const checkTruncation = useCallback(() => {
        if (textRef.current) {
            setIsTruncated(
                textRef.current.scrollWidth > textRef.current.clientWidth + 1 ||
                textRef.current.scrollHeight > textRef.current.clientHeight + 1
            );
        }
    }, []);

    useEffect(() => {
        checkTruncation();

        let resizeObserver: ResizeObserver | null = null;
        if (textRef.current && typeof ResizeObserver !== 'undefined') {
            resizeObserver = new ResizeObserver(() => {
                checkTruncation();
            });
            resizeObserver.observe(textRef.current);
        }

        window.addEventListener('resize', checkTruncation);

        return () => {
            window.removeEventListener('resize', checkTruncation);
            if (resizeObserver) resizeObserver.disconnect();
        };
    }, [checkTruncation, content, children]);

    return (
        <Tooltip content={content} disabled={!isTruncated}>
            <div
                ref={textRef}
                onMouseEnter={checkTruncation}
                className={`${className.includes('line-clamp') ? '' : 'truncate block'} w-full ${className}`}
            >
                {children}
            </div>
        </Tooltip>
    );
}

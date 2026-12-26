'use client';

import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import Tooltip from '@/components/ui/Tooltip';

interface ThemeToggleProps {
    variant?: 'default' | 'dark-bar';
    className?: string;
}

export default function ThemeToggle({ variant = 'default', className = '' }: ThemeToggleProps) {
    const { isDark, toggleTheme } = useTheme();
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    const activeDark = mounted && isDark;
    const label = activeDark ? 'Açık Görünüme Geç' : 'Koyu Görünüme Geç';

    const variantStyles =
        variant === 'dark-bar'
            ? 'text-slate-300 hover:text-white hover:bg-parlak/10 border border-transparent hover:border-white/15'
            : 'text-slate-400 hover:text-primary hover:bg-primary/5 border border-transparent';

    return (
        <Tooltip content={label} position="bottom">
            <button
                type="button"
                onClick={toggleTheme}
                aria-label={label}
                aria-pressed={activeDark}
                data-testid="theme-toggle"
                className={`p-2 rounded-lg transition-colors inline-flex items-center justify-center select-none ${variantStyles} ${className}`}
            >
                {activeDark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
        </Tooltip>
    );
}

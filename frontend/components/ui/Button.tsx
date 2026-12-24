'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import { useYetki } from '@/context/AuthContext';
import type { YetkiKodu } from '@/lib/permission-codes';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'danger' | 'danger-outline' | 'ghost' | 'outline' | 'success' | 'warning' | 'info' | 'view';
    size?: 'sm' | 'md' | 'lg';
    isLoading?: boolean;
    leftIcon?: React.ReactNode;
    rightIcon?: React.ReactNode;
    /** Verilirse düğme yalnızca bu yetkilerden birine sahip kullanıcıya görünür. */
    yetki?: YetkiKodu | readonly YetkiKodu[];
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({
    children,
    className = '',
    variant = 'primary',
    size = 'md',
    isLoading = false,
    leftIcon,
    rightIcon,
    yetki,
    disabled,
    ...props
}, ref) => {
    const yetkili = useYetki();
    if (yetki && !yetkili(...[yetki].flat())) return null;

    const baseClasses = "inline-flex items-center justify-center whitespace-nowrap font-semibold transition-all active:scale-[0.98] disabled:opacity-70 disabled:pointer-events-none rounded-lg";

    const variants: Record<string, string> = {
        primary: "bg-[#009c45] hover:bg-[#007a36] text-white shadow-md hover:shadow-lg hover:shadow-emerald-900/20",
        success: "bg-[#009c45] hover:bg-[#007a36] text-white shadow-md hover:shadow-lg hover:shadow-emerald-900/20",
        secondary: "bg-white text-slate-700 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 shadow-sm",
        'danger-outline': "bg-white border border-red-200 text-red-700 hover:bg-red-50 hover:border-red-300",
        danger: "bg-red-600 hover:bg-red-700 text-white shadow-md hover:shadow-red-900/20",
        warning: "bg-amber-700 hover:bg-amber-800 text-white shadow-md hover:shadow-amber-900/20",
        info: "bg-blue-600 hover:bg-blue-700 text-white shadow-md hover:shadow-blue-900/20",
        view: "bg-blue-600 hover:bg-blue-700 text-white shadow-md hover:shadow-blue-900/20",
        ghost: "bg-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100 shadow-none",
        outline: "bg-transparent border border-slate-300 text-slate-700 hover:border-slate-400 hover:text-slate-900 shadow-none"
    };

    const sizes = {
        sm: 'h-8 px-3 text-xs gap-1.5',
        md: 'h-9 px-4 text-sm gap-2',
        lg: 'h-10 px-6 text-base gap-2.5',
    };

    const resolvedVariant = variants[variant] || variants.secondary;
    const resolvedSize = sizes[size] || sizes.md;

    return (
        <button
            ref={ref}
            className={`${baseClasses} ${resolvedVariant} ${resolvedSize} ${className}`}
            disabled={disabled || isLoading}
            {...props}
        >
            {isLoading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
            {!isLoading && leftIcon && <span className="shrink-0">{leftIcon}</span>}
            {children}
            {!isLoading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
        </button>
    );
});

Button.displayName = 'Button';

export default Button;

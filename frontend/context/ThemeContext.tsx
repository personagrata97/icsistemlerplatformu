'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'pharos-theme';

interface ThemeContextValue {
    theme: ThemePreference;
    resolvedTheme: ResolvedTheme;
    isDark: boolean;
    setTheme: (next: ThemePreference) => void;
    toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
    theme: 'light',
    resolvedTheme: 'light',
    isDark: false,
    setTheme: () => {},
    toggleTheme: () => {},
});

function resolveTheme(pref: ThemePreference): ResolvedTheme {
    if (pref === 'dark') return 'dark';
    if (pref === 'light') return 'light';
    if (typeof window !== 'undefined' && window.matchMedia) {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
}

function applyTheme(resolved: ResolvedTheme) {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.classList.toggle('dark', resolved === 'dark');
    root.dataset.theme = resolved;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
    const [theme, setThemeState] = useState<ThemePreference>('light');
    const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>('light');

    useEffect(() => {
        let initialPref: ThemePreference = 'light';
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved === 'light' || saved === 'dark' || saved === 'system') {
                initialPref = saved;
            }
        } catch {
            // localStorage erişimi engelliyse varsayılan light kalır
        }
        const initialResolved = resolveTheme(initialPref);
        setThemeState(initialPref);
        setResolvedTheme(initialResolved);
        applyTheme(initialResolved);
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return;
        const mql = window.matchMedia('(prefers-color-scheme: dark)');

        const handleSystemChange = () => {
            if (theme === 'system') {
                const nextResolved = mql.matches ? 'dark' : 'light';
                setResolvedTheme(nextResolved);
                applyTheme(nextResolved);
            }
        };

        const handleStorage = (e: StorageEvent) => {
            if (e.key !== STORAGE_KEY) return;
            const nextPref: ThemePreference =
                e.newValue === 'dark' || e.newValue === 'system' || e.newValue === 'light'
                    ? e.newValue
                    : 'light';
            const nextResolved = resolveTheme(nextPref);
            setThemeState(nextPref);
            setResolvedTheme(nextResolved);
            applyTheme(nextResolved);
        };

        mql.addEventListener('change', handleSystemChange);
        window.addEventListener('storage', handleStorage);
        return () => {
            mql.removeEventListener('change', handleSystemChange);
            window.removeEventListener('storage', handleStorage);
        };
    }, [theme]);

    const setTheme = useCallback((next: ThemePreference) => {
        const nextResolved = resolveTheme(next);
        setThemeState(next);
        setResolvedTheme(nextResolved);
        applyTheme(nextResolved);
        try {
            localStorage.setItem(STORAGE_KEY, next);
        } catch {
            // ignore storage errors
        }
    }, []);

    const toggleTheme = useCallback(() => {
        setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
    }, [resolvedTheme, setTheme]);

    return (
        <ThemeContext.Provider
            value={{
                theme,
                resolvedTheme,
                isDark: resolvedTheme === 'dark',
                setTheme,
                toggleTheme,
            }}
        >
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    return useContext(ThemeContext);
}

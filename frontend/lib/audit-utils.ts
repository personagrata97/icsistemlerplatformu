import React from 'react';

/** Merkezi denetim kodu gösterimi. Ham veritabanı kimliği asla ekrana basılmaz. */
export const AUDIT_CODE_PLACEHOLDER = 'Kod Atanmamış';
export const getAuditCode = (audit: any, fallback: string = AUDIT_CODE_PLACEHOLDER): string => {
    const code = audit?.auditCode || audit?.code;
    return code && String(code).trim() && String(code) !== 'undefined' ? String(code) : fallback;
};

export const renderSmartText = (text: string): React.ReactNode[] | null => {
    if (!text) return null;
    const parts = text.split(/([\w.-]+@[\w.-]+\.\w+)|(".*?")|([A-Z]{2,4}-\d{4}-\d{3,4})|(Alıcı:|Sorumlu:|Gerekçe:|Açıklama:)/g);
    return parts.map((part, i) => {
        if (!part) return null;
        if (/^[\w.-]+@[\w.-]+\.\w+$/.test(part)) return React.createElement('a', { key: i, href: `mailto:${part}`, className: "font-bold text-blue-600 hover:text-blue-800 hover:underline" }, part);
        if (/^".*"$/.test(part)) return React.createElement('span', { key: i, className: "font-bold text-slate-900 bg-slate-100/50 px-1 rounded mx-0.5" }, part);
        if (/^[A-Z]{2,4}-\d{4}-\d{3,4}$/.test(part)) return React.createElement('span', { key: i, className: "inline-flex items-center px-1.5 py-0.5 bg-slate-200/70 text-slate-700 text-2xs font-bold rounded font-mono mx-0.5 border border-slate-300/50" }, part);
        if (/^(Alıcı:|Sorumlu:|Gerekçe:|Açıklama:)$/.test(part)) return React.createElement('span', { key: i, className: "font-extrabold text-slate-800" }, part);
        return React.createElement('span', { key: i }, part);
    });
};

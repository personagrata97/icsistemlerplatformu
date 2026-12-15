'use client';
import { ToastProvider } from '@/components/Toast';
import SharedAuditLayout from '@/components/audit/AuditLayout';
import { AuditTitleProvider } from '@/context/AuditTitleContext';
import '@/app/platform-shell.css';

export default function AuditLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <ToastProvider>
            <AuditTitleProvider>
                <SharedAuditLayout>
                    {children}
                </SharedAuditLayout>
            </AuditTitleProvider>
        </ToastProvider>
    );
}

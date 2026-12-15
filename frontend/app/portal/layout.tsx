'use client';

import { ToastProvider } from '@/components/Toast';
import PortalLayoutComponent from '@/components/portal/PortalLayout';
import { PageTitleProvider } from '@/context/PageTitleContext';

export default function PortalLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <ToastProvider>
            <PageTitleProvider initialTitle="Birim Portalı">
                <PortalLayoutComponent>
                    {children}
                </PortalLayoutComponent>
            </PageTitleProvider>
        </ToastProvider>
    )
}

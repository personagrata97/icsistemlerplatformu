'use client';

import React, { useState } from 'react';
import { ToastProvider } from '@/components/Toast';
import ControlSidebar from '@/components/control/ControlSidebar';
import ModuleHeader from '@/components/shared/ModuleHeader';
import '@/app/platform-shell.css';
import DevRoleSwitcher from '@/components/DevRoleSwitcher';
import { PageTitleProvider, usePageTitle } from '@/context/PageTitleContext';
import { useAuth } from '@/context/AuthContext';
import { checkRole, ROLES } from '@/lib/auth-constants';

export default function ControlLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <ToastProvider>
            <PageTitleProvider initialTitle="İç Kontrol ve Uyum">
                <ControlLayoutContent>
                    {children}
                </ControlLayoutContent>
            </PageTitleProvider>
        </ToastProvider>
    );
}

function ControlLayoutContent({ children }: { children: React.ReactNode }) {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const { hasRole } = useAuth();
    const { title, subtitle } = usePageTitle();

    const showSidebar =
        checkRole(hasRole, ROLES.CONTROL_ALL) ||
        checkRole(hasRole, ROLES.UNIT) ||
        hasRole('EXECUTIVE');

    return (
        <div id="app" className="app-container">
            <div className="app-body">
                {showSidebar && (
                    <div className={`sidebar-wrapper ${isSidebarOpen ? 'collapsed' : ''} h-full z-40 bg-white shrink-0`}>
                        <ControlSidebar />
                    </div>
                )}
                <main className="main-content">
                    <ModuleHeader
                        title={title || 'İç Kontrol ve Uyum'}
                        subtitle={subtitle || 'Süreç İçi Kontrol ve Risk İzleme'}
                        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
                        hideSidebarToggle={!showSidebar}
                        hideLogout={!showSidebar}
                    />
                    <div className="content-area">
                        {children}
                    </div>
                </main>
            </div>
            {isSidebarOpen && (
                <div
                    className="sidebar-overlay"
                    onClick={() => setIsSidebarOpen(false)}
                    style={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        background: 'rgba(0,0,0,0.5)',
                        zIndex: 40,
                        display: 'none',
                    }}
                />
            )}
            <DevRoleSwitcher />
        </div>
    );
}

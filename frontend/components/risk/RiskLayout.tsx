'use client';

import React, { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { checkRole, ROLES } from '@/lib/auth-constants';
import RiskSidebar from './RiskSidebar';
import ModuleHeader from '@/components/shared/ModuleHeader';
import '@/app/platform-shell.css';
import DevRoleSwitcher from '../DevRoleSwitcher';
import { useRiskTitle } from '@/context/RiskTitleContext';

/**
 * RiskLayout — Platform genelindeki ortak shell tasarımı.
 */
export default function RiskLayout({ children }: { children: React.ReactNode }) {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const { hasRole } = useAuth();
    const { title, subtitle } = useRiskTitle();

    // Risk personeli, birim kullanıcıları ve yöneticiler sidebar'ı görür
    const showSidebar =
        checkRole(hasRole, ROLES.RISK_ALL) ||
        checkRole(hasRole, ROLES.UNIT) ||
        hasRole('EXECUTIVE');

    return (
        <div id="app" className="app-container">
            <div className="app-body">
                {showSidebar && (
                    <div className={`sidebar-wrapper ${isSidebarOpen ? 'collapsed' : ''} h-full z-40 bg-white shrink-0`}>
                        <RiskSidebar />
                    </div>
                )}
                <main className="main-content">
                    <ModuleHeader
                        title={title}
                        subtitle={subtitle}
                        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
                        hideSidebarToggle={!showSidebar}
                        hideLogout={!showSidebar}
                    />
                    <div className="content-area">
                        {children}
                    </div>
                </main>
            </div>

            {/* Mobile Overlay */}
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
                        display: 'none'
                    }}
                />
            )}

            {/* Dev Helper */}
            <DevRoleSwitcher />
        </div>
    );
}

'use client';

import React, { useState } from 'react';
import PortalSidebar from './PortalSidebar';
import ModuleHeader from '@/components/shared/ModuleHeader';
import '@/app/platform-shell.css';
import { usePageTitle } from '@/context/PageTitleContext';

export default function PortalLayout({ children }: { children: React.ReactNode }) {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const { title, subtitle } = usePageTitle();

    return (
        <div id="app" className="app-container">
            <div className="app-body">
                <div className={`sidebar-wrapper ${isSidebarOpen ? 'collapsed' : ''} h-full z-40 bg-white shrink-0`}>
                    <PortalSidebar />
                </div>
                <main className="main-content">
                    <ModuleHeader
                        title={title || 'Birim Portalı'}
                        subtitle={subtitle}
                        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
                        hideSidebarToggle={false}
                        hideLogout={false}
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
                    }}
                />
            )}
        </div>
    );
}

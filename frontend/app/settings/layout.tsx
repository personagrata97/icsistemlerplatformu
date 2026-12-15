'use client';

import React from 'react';
import ModuleHeader from '@/components/shared/ModuleHeader';
import { usePageTitle } from '@/context/PageTitleContext';
import '@/app/platform-shell.css';

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
    const { title, subtitle } = usePageTitle();

    return (
        <div id="app" className="app-container">
            <div className="app-body">
                <main className="main-content">
                    <ModuleHeader
                        title={title && title !== 'Genel Bakış' ? title : 'Platform Ayarları'}
                        subtitle={subtitle || 'Tüm İç Sistemler Ortak Yapılandırması'}
                        hideSidebarToggle={true}
                        hideLogout={false}
                    />
                    <div className="content-area">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}

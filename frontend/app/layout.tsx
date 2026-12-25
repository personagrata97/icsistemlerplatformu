import { Suspense } from 'react'
import './globals.css'
import './dark-mode.css'
import type { Metadata } from 'next'
import { KURUM_ADRESI, KURUM_TEMASI } from '@/lib/kurum-adresi'
import localFont from 'next/font/local'
import LayoutWrapper from '@/components/LayoutWrapper'
import { ToastProvider } from '@/components/Toast'
import { BackgroundTaskProvider } from '@/context/BackgroundTaskContext'
import BackgroundTaskTray from '@/components/ui/BackgroundTaskTray'
import { ModalProvider } from '@/context/ModalContext'
import { GlobalModalPresenter } from '@/components/modals/GlobalModalPresenter'
import { AuthProvider } from '@/context/AuthContext'
import { PageTitleProvider } from '@/context/PageTitleContext'
import { ThemeProvider } from '@/context/ThemeContext'
import LoadingState from '@/components/ui/LoadingState'

const poppins = localFont({
    src: [
        {
            path: '../public/fonts/Poppins-Light.ttf',
            weight: '300',
            style: 'normal',
        },
        {
            path: '../public/fonts/Poppins-Regular.ttf',
            weight: '400',
            style: 'normal',
        },
        {
            path: '../public/fonts/Poppins-Medium.ttf',
            weight: '500',
            style: 'normal',
        },
        {
            path: '../public/fonts/Poppins-SemiBold.ttf',
            weight: '600',
            style: 'normal',
        },
        {
            path: '../public/fonts/Poppins-Bold.ttf',
            weight: '700',
            style: 'normal',
        },
    ],
    variable: '--font-poppins',
    display: 'swap',
})

export const metadata: Metadata = {
    title: 'Pharos İç Sistemler Platformu',
    description: 'Teftiş, iç kontrol, risk yönetimi ve MASAK uyum',
    icons: { icon: KURUM_ADRESI.simge },
}

export default function RootLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <html lang="tr" suppressHydrationWarning>
            <head>
                <link id={KURUM_TEMASI} rel="stylesheet" href={KURUM_ADRESI.tema} />
                <script
                    dangerouslySetInnerHTML={{
                        __html: `try{var t=localStorage.getItem('pharos-theme');var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d){document.documentElement.classList.add('dark');document.documentElement.dataset.theme='dark';}}catch(e){}`,
                    }}
                />
            </head>
            <body className={`${poppins.variable} font-sans antialiased text-main-text bg-slate-50`}>
                <ThemeProvider>
                    <AuthProvider>
                        <PageTitleProvider>
                            <ToastProvider>
                                <BackgroundTaskProvider>
                                    <ModalProvider>
                                        <LayoutWrapper>
                                            <Suspense fallback={<LoadingState message="Yükleniyor..." />}>{children}</Suspense>
                                        </LayoutWrapper>
                                        <GlobalModalPresenter />
                                        <BackgroundTaskTray />
                                    </ModalProvider>
                                </BackgroundTaskProvider>
                            </ToastProvider>
                        </PageTitleProvider>
                    </AuthProvider>
                </ThemeProvider>
            </body>
        </html>
    )
}


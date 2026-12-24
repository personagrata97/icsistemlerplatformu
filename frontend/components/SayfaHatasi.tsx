'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/components/ui/EmptyState';

/** Sayfa beklenmeyen bir hatayla çizilemediğinde menü yerinde kalır, içerik yerine bu görünür. */
export default function SayfaHatasi({ error }: { error: Error & { digest?: string } }) {
    useEffect(() => { console.error(error); }, [error]);
    return (
        <div className="min-h-[60vh] flex items-center justify-center p-6">
            <ErrorState
                title="Sayfa açılamadı"
                message="Beklenmeyen bir hata oluştu. Sorun sürerse sistem yöneticinize bildirin."
                onRetry={() => window.location.reload()}
            />
        </div>
    );
}

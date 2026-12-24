'use client';

import { FileQuestion } from 'lucide-react';
import EmptyState from '@/components/ui/EmptyState';

export default function Bulunamadi() {
    return (
        <div className="min-h-screen flex items-center justify-center p-6">
            <EmptyState
                icon={FileQuestion}
                title="Aradığınız sayfa bulunamadı"
                description="Adres değişmiş ya da yanlış yazılmış olabilir."
                action={{ label: 'Modül Seçimine Dön', onClick: () => window.location.assign('/') }}
            />
        </div>
    );
}

'use client';

import { Clock } from 'lucide-react';
import SectionHeader from '@/components/ui/SectionHeader';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import type { IslemKaydi } from '@/lib/logs-api';

export default function AuditHistoryTab({ auditLogs }: { auditLogs: IslemKaydi[] }) {
    return (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <SectionHeader
                title="Süreç Geçmişi"
                subtitle="Denetim, bulgu ve onay aşamalarına ait işlem kayıtları"
                icon={Clock}
            />
            <div className="p-6 max-h-[80vh] overflow-y-auto">
                <HistoryTimeline logs={auditLogs} kayitTuruGoster emptyMessage="Bu denetimde henüz bir işlem yapılmamış." />
            </div>
        </div>
    );
}

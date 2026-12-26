'use client';

import React from 'react';
import { Download } from 'lucide-react';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import CodeBadge from '@/components/ui/CodeBadge';
import StatusBadge from '@/components/ui/StatusBadge';
import { denetimBelgesiAdi } from '@/lib/belgeler';

interface AuditDetailHeaderProps {
    denetim: { code?: string | null; type: string; department?: string | null; status: string; isConfidential?: boolean };
    onExport: () => void;
}

/** Denetimin numarası, durumu ve birimi. Adı üst çubukta yazar. */
export default function AuditDetailHeader({ denetim, onExport }: AuditDetailHeaderProps) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
                {denetim.code && <CodeBadge code={denetim.code} kopyala="Denetim No" />}
                <StatusBadge value={denetim.status} size="sm" />
                {denetim.isConfidential && <Badge variant="danger" size="sm">Gizli</Badge>}
                <span className="text-sm text-slate-600">{[denetim.type, denetim.department].filter(Boolean).join(' · ')}</span>
            </div>
            <Button yetki="AUDIT:EXPORT" variant="secondary" size="sm" leftIcon={<Download size={15} />} className="whitespace-nowrap shrink-0" onClick={onExport}>
                {denetimBelgesiAdi(denetim.status, denetim.type)} (PDF)
            </Button>
        </div>
    );
}

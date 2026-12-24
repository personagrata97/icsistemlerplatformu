'use client';

import React from 'react';
import { Download } from 'lucide-react';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import StatusBadge from '@/components/ui/StatusBadge';
import { BackButton } from '@/components/ui/BackButton';
import { denetimBelgesiAdi } from '@/lib/belgeler';

interface AuditDetailHeaderProps {
    denetim: { type: string; department?: string | null; status: string; isConfidential?: boolean };
    backUrl: string;
    onExport: () => void;
}

/** Denetimin adı ve numarası üst çubukta yazar; burada durumu ve birimi yer alır. */
export default function AuditDetailHeader({ denetim, backUrl, onExport }: AuditDetailHeaderProps) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
                <BackButton href={backUrl} />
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

'use client';

import React from 'react';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import Alert from '@/components/ui/Alert';
import { DENETIM } from '@/lib/denetim-durumu';
import type { DenetimAkisi } from '@/lib/audit-api';
import { formatDate } from '@/lib/format-utils';

const ASAMALAR: string[] = [DENETIM.TASLAK, DENETIM.PLANLANDI, DENETIM.SAHADA, DENETIM.INCELEMEDE, DENETIM.MUDURDE, DENETIM.TAMAMLANDI];

interface AuditWorkflowStepperProps {
    denetim: { status: string; previousStatus?: string | null; deletionReason?: string | null };
    sureTalebi?: DenetimAkisi['sureTalebi'];
    /** Akış düğmeleri */
    children: React.ReactNode;
}

/** Denetimin aşaması, bekleyen talepleri ve yapılabilecek işlemler */
export default function AuditWorkflowStepper({ denetim, sureTalebi, children }: AuditWorkflowStepperProps) {
    const asama = denetim.status === DENETIM.SILME_ONAYINDA ? denetim.previousStatus ?? '' : denetim.status;
    return (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-4">
            {denetim.status === DENETIM.IPTAL
                ? <Alert variant="error" size="sm" title="Bu denetim iptal edildi" description="Denetimde artık çalışma yapılamaz. İptal gerekçesi Geçmiş sekmesindedir." />
                : <WorkflowStepper steps={ASAMALAR} currentIndex={asama === DENETIM.TAMAMLANDI ? ASAMALAR.length : ASAMALAR.indexOf(asama)} />}
            {denetim.status === DENETIM.SILME_ONAYINDA && (
                <Alert variant="warning" size="sm" title="Silme talebi onay bekliyor" description={denetim.deletionReason ? `Gerekçe: ${denetim.deletionReason}` : undefined} />
            )}
            {sureTalebi && (
                <Alert
                    variant="info" size="sm" title={`Bitiş tarihinin ${formatDate(sureTalebi.requestedEndDate)} olması istendi`}
                    description={`${sureTalebi.requestedBy.displayName ?? 'Denetim ekibi'}: ${sureTalebi.reason}`}
                />
            )}
            <div className="border-t border-slate-100 pt-4 empty:hidden">{children}</div>
        </div>
    );
}

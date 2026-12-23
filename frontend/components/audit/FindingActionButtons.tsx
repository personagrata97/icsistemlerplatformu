import React from 'react';
import { Eye, Edit2, FileText } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Finding } from '@/lib/audit-api';
import { bulguDuzenlenebilir } from '@/lib/finding-status';
import TableActions from '@/components/ui/TableActions';

interface FindingActionButtonsProps {
    finding: Finding;
    onView: (finding: Finding) => void;
    /** Verilmezse kayıt bu listeden düzenlenemez */
    onEdit?: (finding: Finding) => void;
}

/** Onay, tebliğ ve kapanış işlemleri bulgunun kendisi görülmeden yapılmaz; hepsi bulgu penceresi ve sayfasındadır. */
export default function FindingActionButtons({ finding, onView, onEdit }: FindingActionButtonsProps) {
    const router = useRouter();
    return (
        <div className="flex justify-center" onClick={e => e.stopPropagation()}>
            <TableActions items={[
                { label: 'Detayı İncele', icon: Eye, onClick: () => onView(finding) },
                { label: 'Bulgu Sayfası', icon: FileText, onClick: () => router.push(`/audit/findings/${finding.id}`) },
                { label: 'Düzenle', icon: Edit2, yetki: 'AUDIT:EDIT', hidden: !onEdit || !bulguDuzenlenebilir(finding), onClick: () => onEdit?.(finding) },
            ]} />
        </div>
    );
}

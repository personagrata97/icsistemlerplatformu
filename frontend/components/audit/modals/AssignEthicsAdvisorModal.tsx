import { useState } from 'react';
import KisiSecimi from '@/components/shared/KisiSecimi';
import { useToast } from '@/components/Toast';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { auditApi } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';

/** Etik bildirimini inceleyecek kişinin seçimi. Sorumlu değişiyorsa gerekçe istenir. */
export default function AssignEthicsAdvisorModal({ reportId, currentAssigneeId, onClose, onAssign }: { reportId: string; currentAssigneeId?: string | null; onClose: () => void; onAssign: () => void }) {
    const { showToast } = useToast();
    const [sorumlu, setSorumlu] = useState(currentAssigneeId ?? '');
    const [gerekce, setGerekce] = useState('');
    const [mesgul, setMesgul] = useState(false);
    const degisiyor = !!currentAssigneeId && sorumlu !== currentAssigneeId;

    const ata = async () => {
        setMesgul(true);
        try {
            await auditApi.assignEthicsReport(reportId, sorumlu, false, gerekce.trim() || undefined);
            showToast('İnceleme sorumlusu atandı.', 'success');
            onAssign();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İnceleme sorumlusu atanamadı.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} isBusy={mesgul} title="İnceleme Sorumlusu Ata" size="md"
            footer={<ModalFooter onCancel={onClose} onSubmit={ata} submitText="Ata" loading={mesgul} disabled={!sorumlu || sorumlu === currentAssigneeId || (degisiyor && !gerekce.trim())} />}
        >
            <div className="space-y-4">
                <KisiSecimi label="İnceleme Sorumlusu" required value={sorumlu} onChange={k => setSorumlu(String(k))} />
                {degisiyor && <FormTextarea label="Değişiklik Gerekçesi" required rows={3} value={gerekce} onChange={e => setGerekce(e.target.value)} helperText="Önceki sorumlu bildirimi artık göremez" />}
            </div>
        </Modal>
    );
}

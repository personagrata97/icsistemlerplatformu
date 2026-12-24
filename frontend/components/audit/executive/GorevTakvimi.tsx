'use client';

import { useState } from 'react';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import CustomSelect from '@/components/ui/CustomSelect';
import DashboardListItem from '@/components/ui/DashboardListItem';
import DateDisplay from '@/components/ui/DateDisplay';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import TableActions from '@/components/ui/TableActions';
import useCakismaOnayi from '@/hooks/useCakismaOnayi';
import { auditApi } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { EkipKisisi, GorevKaydi } from '@/lib/panel';

/** Tarihleri başka bir göreviyle kesişen görevler */
export const cakisanlar = (gorevler: GorevKaydi[]) => gorevler.filter(a => gorevler.some(b => a !== b && a.startDate && a.endDate && b.startDate && b.endDate && a.startDate <= b.endDate && a.endDate >= b.startDate));

/** Kişinin süren denetimleri; görev buradan devredilir ya da kişi ekipten çıkarılır. */
export default function GorevTakvimi({ kisi, ekip, onKapat, onDegisti }: { kisi: EkipKisisi; ekip: EkipKisisi[]; onKapat: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const cakisma = useCakismaOnayi();
    const [cikarilan, setCikarilan] = useState<GorevKaydi | null>(null);
    const [devredilen, setDevredilen] = useState<GorevKaydi | null>(null);
    const [yeniKisi, setYeniKisi] = useState('');
    const [mesgul, setMesgul] = useState(false);
    const cakisan = cakisanlar(kisi.gorevler);

    const yap = async (is: () => Promise<unknown>, ileti: string) => {
        setMesgul(true);
        try {
            if (!(await is())) return;
            showToast(ileti, 'success');
            onDegisti();
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Denetim ekibi değiştirilemedi.'), 'error');
        } finally {
            setMesgul(false);
        }
    };
    const cikar = () => cikarilan && yap(async () => {
        const { members } = await auditApi.getAuditTeam(cikarilan.auditId);
        const uye = members.find((m: any) => m.userId === kisi.id);
        if (!uye) throw new Error('Bu kişi artık ekipte değil.');
        return auditApi.removeTeamMember(cikarilan.auditId, uye.id);
    }, 'Kişi denetim ekibinden çıkarıldı.');
    const devret = () => devredilen && yeniKisi && yap(async () => {
        const { auditId, gozetim } = devredilen;
        if (gozetim) return cakisma.calistir(kabul => auditApi.updateAudit(auditId, { supervisorId: yeniKisi, ...kabul }));
        const { members } = await auditApi.getAuditTeam(auditId);
        const auditors = members.filter((m: any) => m.rol !== 'GOZETIM').map((m: any) => (m.userId === kisi.id ? yeniKisi : m.userId));
        return cakisma.calistir(kabul => auditApi.updateAudit(auditId, { auditors: [...new Set(auditors)], ...kabul }));
    }, 'Görev devredildi.');

    return (
        <>
            <Modal isOpen onClose={onKapat} title="Süren Görevler" altBaslik={kisi.displayName} size="lg" footer={<ModalFooter onCancel={onKapat} />}>
                <div className="space-y-4">
                    {cakisan.length > 0 && <Alert variant="error" title={`${cakisan.length} görevin tarihleri çakışıyor.`} />}
                    {kisi.gorevler.length ? (
                        <div className="space-y-2">
                            {kisi.gorevler.map(g => (
                                <DashboardListItem
                                    key={g.auditId} href={`/audit/audits/${g.auditId}`} title={g.title}
                                    subtitle={<>{g.role} · {g.startDate && g.endDate ? <DateDisplay value={g.startDate} endDate={g.endDate} /> : 'Tarih girilmedi'}</>}
                                    status={cakisan.includes(g) ? 'Tarihi Çakışıyor' : undefined}
                                    rightContent={<TableActions items={[{ islem: 'devret', onClick: () => setDevredilen(g) }, { islem: 'cikar', hidden: g.gozetim, onClick: () => setCikarilan(g) }]} />}
                                />
                            ))}
                        </div>
                    ) : <EmptyState variant="minimal" title="Süren görev yok" />}
                </div>
            </Modal>
            <ConfirmModal
                isOpen={!!cikarilan} onClose={() => setCikarilan(null)} onConfirm={cikar} isLoading={mesgul} title="Ekipten Çıkar" type="danger" confirmText="Çıkar"
                message={`${kisi.displayName}, "${cikarilan?.title}" denetiminin ekibinden çıkarılacak.`}
            />
            <Modal
                isOpen={!!devredilen} onClose={() => setDevredilen(null)} isBusy={mesgul} title="Görevi Devret" altBaslik={devredilen?.title} size="md"
                footer={<ModalFooter onCancel={() => setDevredilen(null)} onSubmit={devret} submitText="Devret" loading={mesgul} disabled={!yeniKisi} />}
            >
                <CustomSelect
                    label={devredilen?.gozetim ? 'Yeni Gözetim Sorumlusu' : 'Görevi Devralacak Kişi'} required value={yeniKisi} onChange={v => setYeniKisi(String(v))} placeholder="Kişi seçin"
                    options={ekip.filter(k => k.id !== kisi.id).sort((a, b) => a.gorevler.length - b.gorevler.length).map(k => ({ value: k.id, label: k.displayName, subtitle: [k.title, `${k.gorevler.length} süren görev`, k.izinli && 'bugün izinli'].filter(Boolean).join(' · ') }))}
                />
            </Modal>
            {cakisma.pencere}
        </>
    );
}

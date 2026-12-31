'use client';

import { useState } from 'react';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';
import DashboardListItem from '@/components/ui/DashboardListItem';
import DateDisplay from '@/components/ui/DateDisplay';
import EmptyState from '@/components/ui/EmptyState';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import TableActions from '@/components/ui/TableActions';
import { auditApi } from '@/lib/audit-api';
import { devirApi } from '@/lib/devir-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { EkipKisisi, GorevKaydi } from '@/lib/panel';
import { eksikler, yazin } from '@/lib/kapali';

/** Tarihleri başka bir göreviyle kesişen görevler */
export const cakisanlar = (hepsi: GorevKaydi[]) => {
    const gorevler = hepsi.filter(g => !g.gozetim);
    return gorevler.filter(a => gorevler.some(b => a !== b && a.startDate && a.endDate && b.startDate && b.endDate && a.startDate <= b.endDate && a.endDate >= b.startDate));
};

/** Kişinin süren denetimleri; görev buradan devredilir ya da kişi ekipten çıkarılır. */
export default function GorevTakvimi({ kisi, ekip, onKapat, onDegisti }: { kisi: EkipKisisi; ekip: EkipKisisi[]; onKapat: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [cakisma, setCakisma] = useState(false);
    const [cakismaKabul, setCakismaKabul] = useState(false);
    const [engel, setEngel] = useState('');
    const [cikarilan, setCikarilan] = useState<GorevKaydi | null>(null);
    const [devredilen, setDevredilen] = useState<GorevKaydi | null>(null);
    const [yeniKisi, setYeniKisi] = useState('');
    const [gerekce, setGerekce] = useState('');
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
        const { kalan } = await devirApi.devret('audit', kisi.id, { isler: [{ tur: 'DENETIM', id: devredilen.auditId, devralanId: yeniKisi }], gerekce: gerekce.trim(), cakismaKabul });
        if (!kalan.length) return true;
        setCakisma(kalan[0].cakisma);
        setEngel(kalan[0].neden);
        return false;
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
                                    rightContent={<TableActions items={[{ islem: 'devret', yetki: 'AUDIT:STAFF_MANAGE', onClick: () => { setEngel(''); setCakisma(false); setCakismaKabul(false); setGerekce(''); setYeniKisi(''); setDevredilen(g); } }, { islem: 'cikar', hidden: g.gozetim, onClick: () => setCikarilan(g) }]} />}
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
                footer={<ModalFooter onCancel={() => setDevredilen(null)} onSubmit={devret} submitText="Devret" loading={mesgul} disabled={eksikler(!yeniKisi && 'Görevi devralacak kişiyi seçin.', yazin(gerekce, 'Gerekçeyi', 10))} />}
            >
                <div className="space-y-4">
                {engel && <Alert variant="warning" title={engel} description={cakisma ? <Checkbox checked={cakismaKabul} onChange={setCakismaKabul} label="Takvim çakışması olsa da devret" /> : undefined} />}
                <CustomSelect
                    label={devredilen?.gozetim ? 'Yeni Gözetim Sorumlusu' : 'Görevi Devralacak Kişi'} required value={yeniKisi} onChange={v => setYeniKisi(String(v))} placeholder="Kişi seçin"
                    options={ekip.filter(k => k.id !== kisi.id).sort((a, b) => a.gorevler.length - b.gorevler.length).map(k => ({ value: k.id, label: k.displayName, subtitle: [k.title, `${k.gorevler.length} süren görev`, k.izinli && 'bugün izinli'].filter(Boolean).join(' · ') }))}
                />
                <FormTextarea label="Gerekçe" required rows={2} maxLength={500} helperText="En az 10 karakter" value={gerekce} onChange={e => setGerekce(e.target.value)} />
                </div>
            </Modal>
        </>
    );
}

'use client';

import { useState } from 'react';
import { Users } from 'lucide-react';
import BeyanAyrintisi from '@/components/audit/beyan/BeyanAyrintisi';
import GorevTakvimi, { cakisanlar } from '@/components/audit/executive/GorevTakvimi';
import YetkinlikOzeti from '@/components/audit/executive/YetkinlikOzeti';
import PendingDeletionsModal from '@/components/audit/PendingDeletionsModal';
import YoneticiPaneli from '@/components/panel/YoneticiPaneli';
import PanelListesi from '@/components/panel/PanelListesi';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import PersonCell from '@/components/ui/PersonCell';
import TableActions from '@/components/ui/TableActions';
import { auditApi } from '@/lib/audit-api';
import { formatDate } from '@/lib/format-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import { panelApi, type EkipKisisi } from '@/lib/panel';

/** Müdürün kararını bekleyen işler ve ekibin iş yükü */
export default function DenetimYoneticiPaneli() {
    const { showToast } = useToast();
    const [silmeler, setSilmeler] = useState(false);
    const [beyan, setBeyan] = useState<string | null>(null);
    const [kisi, setKisi] = useState<EkipKisisi | null>(null);

    const silmeKarari = (yukle: () => Promise<void>, islem: 'SILME_ONAY' | 'SILME_RED', ileti: string) => async (id: string, tur: 'Audit' | 'Finding') => {
        try {
            await (tur === 'Audit' ? auditApi.applyAuditWorkflow(id, islem) : auditApi.applyFindingWorkflow(id, islem));
            showToast(ileti, 'success');
            await yukle();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Karar kaydedilemedi.'), 'error');
        }
    };

    return (
        <YoneticiPaneli
            modul="audit" oku={panelApi.yonetici}
            ust={panel => (
                <>
                    {panel.silmeTalepleri.length > 0 && (
                        <Alert variant="warning" title={`${panel.silmeTalepleri.length} silme talebi kararınızı bekliyor`} action={<Button variant="secondary" size="sm" onClick={() => setSilmeler(true)}>İncele</Button>} />
                    )}

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <PanelListesi
                            tur="audits" baslik="Süren Denetimler" yol="/audit/audits?status=Devam%20Ediyor" kayitlar={panel.surenDenetimler} bos="Süren denetim yok"
                            satir={d => ({ id: d.id, href: `/audit/audits/${d.id}`, code: d.auditCode ?? undefined, title: d.title, subtitle: [d.birim, d.type].filter(Boolean).join(' · '), status: d.status })}
                        />
                        <PanelListesi
                            tur="tasks" baslik="Bağımsızlık Beyanları" yol="/audit/staff/independence" kayitlar={panel.personel.flatMap(k => k.declarations.map(d => ({ kisi: k.displayName, kayit: d })))} bos="İnceleme bekleyen beyan yok"
                            satir={b => ({
                                id: b.kayit.id, title: b.kisi, status: b.kayit.hasConflict ? 'Çıkar Çatışması' : b.kayit.status, onClick: () => setBeyan(b.kayit.id),
                                subtitle: [b.kayit.audit ? [b.kayit.audit.auditCode, b.kayit.audit.title].filter(Boolean).join(' ') : `${b.kayit.year} yılı beyanı`, formatDate(b.kayit.createdAt)].join(' · '),
                            })}
                        />
                    </div>
                </>
            )}
        >
            {(panel, yukle) => (
                <>
                    <DataTable
                        title="Ekibin İş Yükü" icon={Users} data={panel.personel} rowKey="id" paginated itemsPerPage={10} onRowClick={setKisi} emptyTitle="Ekipte kimse yok" emptyDescription=""
                        columns={[
                            { key: 'displayName', header: 'Personel', align: 'left', sortable: true, render: k => <PersonCell name={k.displayName} title={k.title ?? undefined} foto={k.photoUrl} size="sm" /> },
                            { key: 'gorevler', header: 'Süren Görev', render: k => <span className="tabular-nums">{k.gorevler.length}</span> },
                            { key: 'bitis', header: 'Son Görevin Bitişi', render: k => <DateDisplay value={k.gorevler.map(g => g.endDate).filter(Boolean).sort().at(-1)} /> },
                            {
                                key: 'durum', header: 'Durum', render: k => (
                                    k.izinli ? <Badge variant="warning" size="sm">Bugün İzinli</Badge> : cakisanlar(k.gorevler).length ? <Badge variant="danger" size="sm">Tarihi Çakışıyor</Badge>
                                        : k.gorevler.length ? <Badge variant="info" size="sm">Görevde</Badge> : <Badge variant="success" size="sm">Görevi Yok</Badge>
                                ),
                            },
                            { key: 'actions', render: k => <TableActions items={[{ islem: 'incele', onClick: () => setKisi(k) }]} /> },
                        ]}
                    />
                    <YetkinlikOzeti />

                    {beyan && <BeyanAyrintisi id={beyan} onKapat={() => setBeyan(null)} onDegisti={yukle} />}
                    {kisi && <GorevTakvimi kisi={kisi} ekip={panel.personel} onKapat={() => setKisi(null)} onDegisti={yukle} />}
                    <PendingDeletionsModal isOpen={silmeler} onClose={() => setSilmeler(false)} items={panel.silmeTalepleri} onApprove={silmeKarari(yukle, 'SILME_ONAY', 'Kayıt silindi.')} onReject={silmeKarari(yukle, 'SILME_RED', 'Silme talebi reddedildi.')} />
                </>
            )}
        </YoneticiPaneli>
    );
}

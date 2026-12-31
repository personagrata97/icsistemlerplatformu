'use client';

import { Building2, Users } from 'lucide-react';
import PanelListesi from '@/components/panel/PanelListesi';
import YoneticiPaneli from '@/components/panel/YoneticiPaneli';
import ActionLink from '@/components/ui/ActionLink';
import Alert from '@/components/ui/Alert';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import PersonCell from '@/components/ui/PersonCell';
import UnitBadge from '@/components/ui/UnitBadge';
import { panelApi } from '@/lib/panel';

export default function RiskYoneticiPaneli() {
    return (
        <YoneticiPaneli
            modul="risk" oku={panelApi.riskYonetici}
            ust={panel => (
                <>
                    {panel.atanmamis > 0 && <Alert variant="warning" title={`${panel.atanmamis} risk uyarısı henüz bir birime atanmadı`} action={<ActionLink href="/risk/alerts?durum=OPEN">Uyarılara Git</ActionLink>} />}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <PanelListesi
                            tur="actions" baslik="Termini Geçen Aksiyonlar" yol="/risk/actions?status=GECIKMIS" kayitlar={panel.geciken} bos="Termini geçen aksiyon yok"
                            satir={a => ({ id: a.id, href: `/risk/alerts/${a.uyariId}`, title: a.aksiyonTanimi, subtitle: [a.birim, a.gosterge].filter(Boolean).join(' · '), rightContent: <DateDisplay value={a.terminTarihi} className="text-xs font-semibold !text-red-600" /> })}
                        />
                        <PanelListesi
                            tur="risk" baslik="Süresi 60 Gün İçinde Dolacak Risk Kabulleri" yol="/risk/acceptances" kayitlar={panel.dolacakKabuller} bos="Süresi dolmak üzere olan risk kabulü yok"
                            satir={k => ({ id: k.id, href: `/risk/acceptances/${k.id}`, code: k.kayitNo ?? undefined, title: k.konu, subtitle: k.birim, rightContent: <DateDisplay value={k.bitisTarihi} className="text-xs font-semibold" /> })}
                        />
                    </div>
                </>
            )}
        >
            {panel => (
                <>
                    <DataTable
                        title="Birimlerin Durumu" icon={Building2} data={panel.birimler} rowKey="ad" paginated itemsPerPage={10} emptyTitle="Birimlerde açık uyarı ya da kabul edilen risk yok" emptyDescription=""
                        columns={[
                            { key: 'ad', header: 'Birim', align: 'left', sortable: true, render: b => <UnitBadge name={b.ad} /> },
                            { key: 'uyari', header: 'Açık Uyarı', sortable: true, render: b => b.uyari },
                            { key: 'limitAsimi', header: 'Limit Aşımı', sortable: true, infoTooltip: 'Açık uyarılardan limiti aşanlar, kalanı erken uyarıdır', render: b => b.limitAsimi },
                            { key: 'geciken', header: 'Geciken Aksiyon', sortable: true, render: b => b.geciken },
                            { key: 'kabul', header: 'Kabul Edilen Risk', sortable: true, render: b => b.kabul },
                        ]}
                    />
                    <DataTable
                        title="Ekibin İş Yükü" icon={Users} data={panel.ekip} rowKey="id" paginated itemsPerPage={10} emptyTitle="Ekipte kimse yok" emptyDescription=""
                        columns={[
                            { key: 'displayName', header: 'Personel', align: 'left', sortable: true, render: k => <PersonCell name={k.displayName} title={k.title ?? undefined} foto={k.photoUrl} size="sm" /> },
                            { key: 'aksiyon', header: 'İzlediği Aksiyon', sortable: true, render: k => k.aksiyon },
                            { key: 'kapatilan', header: `${panel.yil} Yılında Kapattığı Uyarı`, sortable: true, render: k => k.kapatilan },
                            { key: 'gorus', header: 'Risk Kabulü Görüşü', sortable: true, infoTooltip: `${panel.yil} yılında verdiği görüşler`, render: k => k.gorus },
                            { key: 'egitimSaati', header: 'Eğitim Saati', sortable: true, infoTooltip: `${panel.yil} yılında tamamladığı eğitimler`, render: k => k.egitimSaati },
                        ]}
                    />
                </>
            )}
        </YoneticiPaneli>
    );
}

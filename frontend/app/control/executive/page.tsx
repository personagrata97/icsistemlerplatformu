'use client';

import { Building2, Users } from 'lucide-react';
import PanelListesi from '@/components/panel/PanelListesi';
import YoneticiPaneli from '@/components/panel/YoneticiPaneli';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import PersonCell from '@/components/ui/PersonCell';
import ProgressBar from '@/components/ui/ProgressBar';
import UnitBadge from '@/components/ui/UnitBadge';
import { panelApi } from '@/lib/panel';

export default function KontrolYoneticiPaneli() {
    return (
        <YoneticiPaneli modul="control" oku={panelApi.kontrolYonetici}
            ust={panel => (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <PanelListesi
                        tur="actions" baslik="Termini Geçen Aksiyonlar" yol="/control/actions?status=GECIKMIS" kayitlar={panel.geciken} bos="Termini geçen aksiyon yok"
                        satir={a => ({ id: a.id, href: `/control/deficiencies/${a.eksiklikId}`, code: a.kod, title: a.aksiyonTanimi, subtitle: a.birim, rightContent: <DateDisplay value={a.terminTarihi} className="text-xs font-semibold !text-red-600" /> })}
                    />
                    <PanelListesi
                        tur="audits" baslik="Testi Geciken Kontroller" yol="/control/inventory?test=GECIKEN" kayitlar={panel.testiGeciken} bos="Testi geciken kontrol yok"
                        satir={k => ({ id: k.id, href: `/control/inventory/${k.id}`, code: k.code, title: k.title, subtitle: k.birim, rightContent: <DateDisplay value={k.testTarihi} className="text-xs font-semibold !text-red-600" /> })}
                    />
                </div>
            )}
        >
            {panel => (
                <>
                    <DataTable
                        title={`Birimlerin ${panel.yil} Yılı Kontrol Sonuçları`} icon={Building2} data={panel.birimler} rowKey="ad" paginated itemsPerPage={10} emptyTitle="Bu yıl test ya da açık eksiklik yok" emptyDescription=""
                        columns={[
                            { key: 'ad', header: 'Birim', align: 'left', sortable: true, render: b => <UnitBadge name={b.ad} /> },
                            { key: 'test', header: 'Kontrol Testi', sortable: true, render: b => b.test },
                            { key: 'etkin', header: 'Etkin Bulunan', width: '220px', render: b => (b.test ? <ProgressBar value={Math.round((b.etkin / b.test) * 100)} anlam="success" /> : '-') },
                            { key: 'acikEksiklik', header: 'Açık Eksiklik', sortable: true, render: b => b.acikEksiklik },
                        ]}
                    />
                    <DataTable
                        title="Ekibin İş Yükü" icon={Users} data={panel.ekip} rowKey="id" paginated itemsPerPage={10} emptyTitle="Ekipte kimse yok" emptyDescription=""
                        columns={[
                            { key: 'displayName', header: 'Personel', align: 'left', sortable: true, render: k => <PersonCell name={k.displayName} title={k.title ?? undefined} foto={k.photoUrl} size="sm" /> },
                            { key: 'test', header: `${panel.yil} Yılında Yaptığı Test`, sortable: true, render: k => k.test },
                            { key: 'egitimSaati', header: 'Eğitim Saati', sortable: true, infoTooltip: `${panel.yil} yılında tamamladığı eğitimler`, render: k => k.egitimSaati },
                        ]}
                    />
                </>
            )}
        </YoneticiPaneli>
    );
}

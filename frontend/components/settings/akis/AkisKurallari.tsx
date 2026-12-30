import React, { useState } from 'react';
import { Bell, ChevronRight, ClipboardCheck, MessageSquare, SlidersHorizontal, Plus, Workflow } from 'lucide-react';
import { clsx } from 'clsx';
import AyarSatiri from '@/components/settings/AyarSatiri';
import SayiAlani from '@/components/settings/SayiAlani';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import SectionCard from '@/components/ui/SectionCard';
import Switch from '@/components/ui/Switch';
import TableActions from '@/components/ui/TableActions';
import type { AkisAdimi, AkisAyari, AkisDetayi, EkOnay } from '@/lib/is-akisi-api';
import EkOnayPenceresi from './EkOnayPenceresi';

const EN_COK_EK_ONAY = 3, ONAY_BEKLIYOR = 'Bu akışta onay bekleyen bir değişiklik var.';
const NOT_VARSAYILANI = 10, GUN_VARSAYILANI = 3;

/** Kaydın baştan sona geçtiği aşamalar; eklenen onaylar aralarında görünür */
function Asamalar({ akis, ayar }: { akis: AkisDetayi; ayar: AkisAyari }) {
    const kutular = akis.durumlar.filter(d => d.yolda).flatMap(d => [
        { ad: d.ad, ek: false }, ...akis.islemler.filter(i => i.kaynak.includes(d.kod)).flatMap(i => ayar.ekOnaylar.filter(o => o.islem === i.islem)).map(o => ({ ad: o.ad, ek: true })),
    ]);
    return (
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
            {kutular.map((k, i) => (
                <li key={`${k.ad}-${i}`} className="flex items-center gap-1.5">
                    <span className={clsx('rounded-lg border px-3 py-1.5 text-sm font-medium', k.ek ? 'border-primary/30 bg-primary/10 text-primary' : 'border-slate-200 bg-slate-50 text-slate-700')}>{k.ad}</span>
                    {i < kutular.length - 1 && <ChevronRight size={16} className="shrink-0 text-slate-400" />}
                </li>
            ))}
        </ol>
    );
}

const yapanlar = (i: AkisAdimi) => [...i.roller.map(r => `${r.ad} (${r.kisiSayisi} kişi)`), ...(i.gozetimSorumlusu ? ['Denetimin gözetim sorumlusu'] : [])].join(', ') || 'Yetkisi olan rol yok';

export default function AkisKurallari({ akis, ayar, onDegis, kilitli }: { akis: AkisDetayi; ayar: AkisAyari; onDegis: (a: AkisAyari) => void; kilitli: boolean }) {
    /** sira boşsa yeni onay eklenir */
    const [pencere, setPencere] = useState<{ onay: EkOnay; sira?: number } | null>(null);
    const rolAdi = (kod: string) => akis.roller.find(r => r.kod === kod)?.ad ?? 'Pasif rol';
    const durumAdi = (kod: string) => akis.durumlar.find(d => d.kod === kod)?.ad ?? kod;
    const islemAdi = (kod: string) => akis.islemler.find(i => i.islem === kod)?.ad ?? '';
    const onaylar = (ekOnaylar: EkOnay[]) => onDegis({ ...ayar, ekOnaylar });
    const tasi = (sira: number, hedef: number) => {
        const l = [...ayar.ekOnaylar];
        [l[sira], l[hedef]] = [l[hedef], l[sira]];
        onaylar(l);
    };
    const kural = (alan: 'notlar' | 'hatirlatmalar' | 'kurallar', kod: string, deger: number | null) => {
        const { [kod]: _, ...kalan } = ayar[alan];
        onDegis({ ...ayar, [alan]: deger === null ? kalan : { ...kalan, [kod]: deger } });
    };
    const ekAlanlar = akis.islemler.filter(i => i.ekOnayAlir), notlular = akis.islemler.filter(i => i.not?.ayarlanir), beklenenler = akis.durumlar.filter(d => d.hatirlatilir);

    return (
        <div className="space-y-5">
            <SectionCard title="Aşamalar" icon={<Workflow size={16} />} compact><Asamalar akis={akis} ayar={ayar} /></SectionCard>

            {akis.kurallar.length > 0 && (
                <SectionCard title="Genel Kurallar" icon={<SlidersHorizontal size={16} />} compact>
                    <div className="divide-y divide-slate-100">
                        {akis.kurallar.map(k => {
                            const deger = ayar.kurallar[k.kod] ?? k.varsayilan, yaz = (n: number) => kural('kurallar', k.kod, n === k.varsayilan ? null : n);
                            return k.acKapa ? <AyarSatiri key={k.kod} ad={k.ad} acik={!!deger} disabled={kilitli && ONAY_BEKLIYOR} onDegis={acik => yaz(acik ? 1 : 0)} /> : (
                                <div key={k.kod} className="flex items-center justify-between gap-4 py-3 text-sm first:pt-0 last:pb-0">
                                    <span className="font-medium text-slate-800">{k.ad}</span>
                                    <span className="flex shrink-0 items-center gap-2 text-slate-600">{kilitli ? deger : <SayiAlani ad={k.ad} gizliAd enAz={k.enAz} enCok={k.enCok} className="w-20" deger={deger} onDegis={yaz} />}{k.birim}</span>
                                </div>
                            );
                        })}
                    </div>
                </SectionCard>
            )}

            {ekAlanlar.length > 0 && (
                <SectionCard title="Onaylar" icon={<ClipboardCheck size={16} />} compact>
                    <div className="divide-y divide-slate-100">
                        {ekAlanlar.map(i => {
                            const ekler = ayar.ekOnaylar.map((o, sira) => ({ o, sira })).filter(({ o }) => o.islem === i.islem);
                            return (
                                <div key={i.islem} className="py-4 first:pt-0 last:pb-0">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="min-w-0 flex-1 basis-64">
                                            <p className="text-sm font-semibold text-slate-900">{i.ad}</p>
                                            <p className="mt-0.5 text-xs text-slate-500">{yapanlar(i)}</p>
                                        </div>
                                        {!kilitli && ekler.length < EN_COK_EK_ONAY && <Button size="sm" variant="secondary" leftIcon={<Plus size={16} />} onClick={() => setPencere({ onay: { islem: i.islem, ad: '', roller: [] } })}>Ek Onay Ekle</Button>}
                                    </div>
                                    {ekler.length > 0 && (
                                        <ul className="mt-3 space-y-2">
                                            {ekler.map(({ o, sira }, n) => (
                                                <li key={o.id ?? `yeni-${sira}`} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2">
                                                    <span className="w-14 shrink-0 text-xs font-semibold tabular-nums text-slate-500">{n + 1}. onay</span>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-sm font-medium text-slate-800">{o.ad}</p>
                                                        <p className="text-xs text-slate-500">{o.roller.map(rolAdi).join(' ya da ')}</p>
                                                    </div>
                                                    {!kilitli && (
                                                        <TableActions variant="ghost" items={[
                                                            { islem: 'duzenle', onClick: () => setPencere({ onay: o, sira }) },
                                                            { islem: 'yukariAl', hidden: n === 0, onClick: () => tasi(sira, ekler[n - 1].sira) },
                                                            { islem: 'asagiAl', hidden: n === ekler.length - 1, onClick: () => tasi(sira, ekler[n + 1].sira) },
                                                            { islem: 'cikar', onClick: () => onaylar(ayar.ekOnaylar.filter((_, x) => x !== sira)) },
                                                        ]} />
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </SectionCard>
            )}

            {notlular.length > 0 && (
                <SectionCard title="Zorunlu Notlar" icon={<MessageSquare size={16} />} compact noPadding>
                    <DataTable
                        data={notlular} rowKey="islem"
                        columns={[
                            { key: 'ad', header: 'İşlem', sortable: false, align: 'left', grow: true, render: i => <div className="min-w-[200px]"><p className="cell-title">{i.ad}</p><p className="cell-subtitle">{i.kaynak.map(durumAdi).join(', ')}</p></div> },
                            { key: 'etiket', header: 'Not', sortable: false, align: 'left', width: '220px', render: i => i.not!.etiket },
                            {
                                key: 'zorunlu', header: 'Zorunlu', sortable: false, width: '130px', infoTooltip: 'Baştan zorunlu olan notlar kapatılmaz',
                                render: i => (i.not!.zorunlu ? 'Her zaman' : <div className="flex justify-center"><Switch ariaLabel={`${i.ad}, not zorunlu`} disabled={kilitli && ONAY_BEKLIYOR} checked={i.islem in ayar.notlar} onChange={acik => kural('notlar', i.islem, acik ? Math.max(NOT_VARSAYILANI, i.not!.enAz) : null)} /></div>),
                            },
                            {
                                key: 'enAz', header: 'En Az Karakter', sortable: false, width: '150px',
                                render: i => {
                                    const { zorunlu, enAz } = i.not!, deger = ayar.notlar[i.islem] ?? enAz;
                                    if (!zorunlu && !(i.islem in ayar.notlar)) return '-';
                                    return kilitli ? deger : <SayiAlani ad={`${i.ad}, en az karakter`} gizliAd enAz={enAz} enCok={500} className="mx-auto w-24" deger={deger} onDegis={n => kural('notlar', i.islem, zorunlu && n === enAz ? null : n)} />;
                                },
                            },
                        ]}
                    />
                </SectionCard>
            )}

            {beklenenler.length > 0 && (
                <SectionCard title="Hatırlatmalar" icon={<Bell size={16} />} compact noPadding>
                    <DataTable
                        data={beklenenler} rowKey="kod"
                        columns={[
                            { key: 'ad', header: 'Durum', sortable: false, align: 'left', grow: true, render: d => <span className="cell-title">{d.ad}</span> },
                            { key: 'acik', header: 'Hatırlat', sortable: false, width: '130px', infoTooltip: 'Sırası gelen işlemi yapabilecek kişilere, süre dolunca ve aynı aralıkla yeniden bildirim gider', render: d => <div className="flex justify-center"><Switch ariaLabel={`${d.ad}, hatırlat`} disabled={kilitli && ONAY_BEKLIYOR} checked={d.kod in ayar.hatirlatmalar} onChange={acik => kural('hatirlatmalar', d.kod, acik ? GUN_VARSAYILANI : null)} /></div> },
                            { key: 'gun', header: 'Kaç İş Günü Sonra', sortable: false, width: '170px', render: d => (!(d.kod in ayar.hatirlatmalar) ? '-' : kilitli ? ayar.hatirlatmalar[d.kod] : <SayiAlani ad={`${d.ad}, iş günü`} gizliAd enAz={1} enCok={60} className="mx-auto w-24" deger={ayar.hatirlatmalar[d.kod]} onDegis={n => kural('hatirlatmalar', d.kod, n)} />) },
                        ]}
                    />
                </SectionCard>
            )}
            {pencere && (
                <EkOnayPenceresi
                    onay={pencere.onay} islemAdi={islemAdi(pencere.onay.islem)} roller={akis.roller} onKapat={() => setPencere(null)}
                    onTamam={o => { onaylar(pencere.sira === undefined ? [...ayar.ekOnaylar, o] : ayar.ekOnaylar.map((x, n) => (n === pencere.sira ? o : x))); setPencere(null); }}
                />
            )}
        </div>
    );
}

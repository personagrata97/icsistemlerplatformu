'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, MailX, UserRoundX, Network, UserX } from 'lucide-react';
import BirimPasifPenceresi from '@/components/settings/BirimPasifPenceresi';
import BirimPenceresi, { type BirimBaslangici } from '@/components/settings/BirimPenceresi';
import EslestirmePenceresi from '@/components/settings/EslestirmePenceresi';
import { useToast } from '@/components/Toast';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { getUserErrorMessage } from '@/lib/error-utils';
import { useSecenekler } from '@/lib/listeler-api';
import { modulAdi, organizationApi, type Calisan, type TanimsizBirim, type YonetilenBirim } from '@/lib/organization-api';

const VAR = 'Girilmiş', YOK = 'Girilmemiş', KIMSE_VAR = 'Belli', KIMSE_YOK = 'Kimse yok', AKTIF = 'Aktif', PASIF = 'Pasif';
const sayi = (n: number) => n.toLocaleString('tr-TR');
/** Ayrılmış kişi sorumlu sayılmaz; yerine yenisi seçilir. */
const eksik = (b: YonetilenBirim) => b.isActive && !b.sorumlu?.aktif;
/** Birime gelen bulgu, eksiklik ya da uyarıyı yanıtlayacak kimse yok */
const yanitsiz = (b: YonetilenBirim) => b.yanitsiz.length > 0;
const epostasiz = (b: YonetilenBirim) => b.isActive && !b.eposta;

export default function OrganizasyonYapisi() {
    return <Suspense><Icerik /></Suspense>;
}

function Icerik() {
    const { showToast } = useToast();
    const [veri, setVeri] = useState<{ birimler: YonetilenBirim[]; tanimsiz: TanimsizBirim[] } | null>(null);
    const [kisiler, setKisiler] = useState<Calisan[]>([]);
    const [kapaliDallar, setKapaliDallar] = useState<ReadonlySet<string>>(new Set());
    const [form, setForm] = useState<BirimBaslangici | null>(null);
    const [pasifAlinan, setPasifAlinan] = useState<YonetilenBirim | null>(null);
    const [silinecek, setSilinecek] = useState<YonetilenBirim | null>(null);
    const [baglanan, setBaglanan] = useState<TanimsizBirim | null>(null);
    const [suruyor, setSuruyor] = useState(false);

    const yukle = useCallback(async () => {
        try {
            const [v, k] = await Promise.all([organizationApi.yonetim(), organizationApi.kisiler()]);
            setVeri(v);
            setKisiler(k);
        } catch (e) {
            setVeri(v => v ?? { birimler: [], tanimsiz: [] });
            showToast(getUserErrorMessage(e, 'Organizasyon yapısı okunamadı.'), 'error');
        }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    const uygula = async (islem: () => Promise<unknown>, ileti?: string) => {
        setSuruyor(true);
        try {
            await islem();
            await yukle();
            setSilinecek(null);
            if (ileti) showToast(ileti, 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem yapılamadı.'), 'error');
        } finally {
            setSuruyor(false);
        }
    };
    const kapatVeYenile = () => { setForm(null); setPasifAlinan(null); setBaglanan(null); yukle(); };

    const birimler = useMemo(() => veri?.birimler ?? [], [veri]), tanimsiz = veri?.tanimsiz ?? [];
    const altiOlan = useMemo(() => new Set(birimler.map(b => b.parentId)), [birimler]);
    const kardesler = (b: YonetilenBirim) => birimler.filter(x => x.parentId === b.parentId);
    const turler = useSecenekler('BIRIM_TURU');
    const liste = useListe(birimler, {
        ara: { birim: b => b.name, birimKodu: b => b.code, sorumlu: b => b.sorumlu?.ad, ePosta: b => b.eposta },
        suzgec: {
            birimTuru: { deger: b => b.type, secenekler: turler.map(t => ({ value: t.ad, label: t.ad })) },
            sorumlu: { deger: b => (eksik(b) ? YOK : VAR) }, yanitlayacaklar: { deger: b => (yanitsiz(b) ? KIMSE_YOK : KIMSE_VAR) }, ePosta: { deger: b => (epostasiz(b) ? YOK : VAR) }, durum: { deger: b => (b.isActive ? AKTIF : PASIF) },
        },
        yenile: yukle,
    });
    // Süzülmüş listede ağaç bozulacağı için birimler düz yazılır, bağlı olduğu birim altında görünür.
    const gorunen = useMemo(() => {
        if (liste.suzulu) return liste.satirlar;
        const gizli = new Set<string>();
        return liste.satirlar.filter(b => {
            const saklanir = !!b.parentId && (kapaliDallar.has(b.parentId) || gizli.has(b.parentId));
            if (saklanir) gizli.add(b.id);
            return !saklanir;
        });
    }, [liste.satirlar, liste.suzulu, kapaliDallar]);
    const dal = (id: string) => setKapaliDallar(k => { const y = new Set(k); if (!y.delete(id)) y.add(id); return y; });
    const ustAdi = (b: YonetilenBirim) => birimler.find(x => x.id === b.parentId)?.name;

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard title="Aktif Birim" value={veri ? birimler.filter(b => b.isActive).length : '-'} icon={Network} tone="success" {...liste.kart('durum', [AKTIF])} />
                <StatCard title="Sorumlusu Olmayan" value={veri ? birimler.filter(eksik).length : '-'} icon={UserX} tone="warning" infoTooltip="Sorumlusu seçilmemiş ya da sorumlusu görevden ayrılmış aktif birimler" {...liste.kart('sorumlu', [YOK])} />
                <StatCard title="E-postası Olmayan" value={veri ? birimler.filter(epostasiz).length : '-'} icon={MailX} tone="warning" infoTooltip="Pasif birimler sayılmaz" {...liste.kart('ePosta', [YOK])} />
                <StatCard title="Yanıtlayanı Olmayan" value={veri ? birimler.filter(yanitsiz).length : '-'} icon={UserRoundX} tone="warning" infoTooltip="Gönderilen bulgu, eksiklik ya da risk uyarısından en az birini yanıtlayacak kimsesi olmayan aktif birimler" {...liste.kart('yanitlayacaklar', [KIMSE_YOK])} />
            </div>

            {tanimsiz.length > 0 && birimler.length > 0 && (
                <DataTable<TanimsizBirim>
                    title="Şemada Olmayan Birim Adları" description="Kayıtlarda geçen bu adları bir birime bağlayın ya da birim olarak ekleyin."
                    data={tanimsiz} rowKey="ad" paginated itemsPerPage={5} itemUnit="ad"
                    columns={[
                        { key: 'ad', header: 'Kayıtlardaki Ad', grow: true, align: 'left' },
                        { key: 'personel', header: 'Kişi', width: '110px', align: 'right' }, { key: 'toplam', header: 'Kayıt', width: '110px', align: 'right' },
                        { key: 'actions', render: t => <TableActions items={[{ islem: 'birimeBagla', onClick: () => setBaglanan(t) }, { islem: 'listeyeEkle', onClick: () => setForm({ ad: t.ad }) }]} /> },
                    ]}
                />
            )}

            <div>
                <PageToolbar cubuk={liste.cubuk} showAddButton addButtonText="Yeni Birim" onAddClick={() => setForm({})} />
                <DataTable<YonetilenBirim>
                    data={gorunen} rowKey="id" loading={!veri} emptyIcon={Network} emptyTitle="Birim yok" emptyDescription="Birimleri tek tek ekleyin ya da örnek yapıyla başlayıp kurumunuza göre düzenleyin."
                    onRowClick={b => setForm({ birim: b })}
                    {...liste.tablo}
                    {...(!liste.suzulu && { emptyAction: { label: 'Örnek Yapıyı Ekle', onClick: () => uygula(organizationApi.ornek, 'Örnek yapı eklendi.') } })}
                    columns={[
                        {
                            key: 'name', header: 'Birim', sortable: false, grow: true, align: 'left', render: b => {
                                const acilir = altiOlan.has(b.id) && !liste.suzulu, kapali = kapaliDallar.has(b.id), Ok = kapali ? ChevronRight : ChevronDown;
                                return (
                                    <div className="flex min-w-[260px] items-start gap-1.5" style={liste.suzulu ? undefined : { paddingLeft: `calc(var(--girinti, 1.5rem) * ${b.derinlik})` }}>
                                        {!liste.suzulu && (acilir
                                            ? <Button variant="ghost" size="sm" className="!h-6 !w-6 shrink-0 !p-0" aria-label={kapali ? 'Bağlı birimleri göster' : 'Bağlı birimleri gizle'} aria-expanded={!kapali} onClick={e => { e.stopPropagation(); dal(b.id); }}><Ok size={16} /></Button>
                                            : <span className="w-6 shrink-0" />)}
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                                <span className={`cell-title ${b.isActive ? '' : 'text-slate-500'}`}>{b.name}</span>
                                                <span className="shrink-0"><CodeBadge code={b.code} /></span>
                                                {b.moduller.map(m => <Badge key={m} size="sm" variant="info">{modulAdi(m)}</Badge>)}
                                            </div>
                                            <span className="cell-subtitle block">{[b.type, liste.suzulu && ustAdi(b)].filter(Boolean).join(' · ')}</span>
                                        </div>
                                    </div>
                                );
                            },
                        },
                        { key: 'sorumlu', header: 'Sorumlu', sortable: false, width: '190px', align: 'left', render: b => (b.sorumlu ? <div className="whitespace-nowrap text-sm text-slate-800">{b.sorumlu.ad}<span className="block text-xs text-slate-600">{b.sorumlu.aktif ? b.vekil && `Vekil: ${b.vekil.ad}` : 'Görevden ayrıldı'}</span></div> : '-') },
                        { key: 'eposta', header: 'E-posta', sortable: false, width: '200px', align: 'left', render: b => b.eposta ?? '-' },
                        {
                            key: 'yanitlayanlar', header: 'Yanıtlayacaklar', sortable: false, width: '190px', align: 'left', render: b => (!b.isActive ? '-' : !b.yanitlayanlar.length ? <Badge size="sm" variant="warning">Kimse yok</Badge> : (
                                <div className="text-sm text-slate-800">{b.yanitlayanlar.slice(0, 2).join(', ')}{b.yanitlayanlar.length > 2 && ` ve ${b.yanitlayanlar.length - 2} kişi daha`}
                                    {yanitsiz(b) && <span className="block text-xs text-slate-600">{b.yanitsiz.map(modulAdi).join(', ')} için kimse yok</span>}
                                </div>
                            )),
                        },
                        { key: 'durum', header: 'Durum', sortable: false, width: '110px', render: b => <StatusBadge value={b.isActive ? AKTIF : PASIF} /> },
                        {
                            key: 'actions', render: b => {
                                const k = kardesler(b), yer = k.indexOf(b);
                                return (
                                    <TableActions items={[
                                        { islem: 'duzenle', onClick: () => setForm({ birim: b }) },
                                        { islem: 'altBirimEkle', hidden: !b.isActive, onClick: () => setForm({ ustId: b.id }) },
                                        { islem: 'yukariAl', hidden: liste.suzulu || yer === 0, onClick: () => uygula(() => organizationApi.sirala(b.id, 'yukari')) },
                                        { islem: 'asagiAl', hidden: liste.suzulu || yer === k.length - 1, onClick: () => uygula(() => organizationApi.sirala(b.id, 'asagi')) },
                                        { islem: 'etkinlestir', hidden: b.isActive, onClick: () => uygula(() => organizationApi.etkinlestir(b.id), 'Birim etkinleştirildi.') },
                                        { islem: 'pasifeAl', hidden: !b.isActive, onClick: () => setPasifAlinan(b) },
                                        { islem: 'sil', hidden: b.kayit.toplam > 0 || altiOlan.has(b.id), onClick: () => setSilinecek(b) },
                                    ]} />
                                );
                            },
                        },
                    ]}
                />
            </div>

            {form && <BirimPenceresi baslangic={form} birimler={birimler} kisiler={kisiler} onClose={() => setForm(null)} onKaydedildi={kapatVeYenile} />}
            {pasifAlinan && <BirimPasifPenceresi birim={pasifAlinan} birimler={birimler} onClose={() => setPasifAlinan(null)} onBitti={kapatVeYenile} />}
            {baglanan && (
                <EslestirmePenceresi
                    baslik="Birime Bağla" ad={baglanan.ad} alan="Birim" aciklama={`Bu adın geçtiği ${sayi(baglanan.toplam)} kayda seçtiğiniz birimin adı yazılır.`}
                    secenekler={birimler.filter(b => b.isActive).map(b => ({ value: b.id, label: b.name, subtitle: ustAdi(b) }))}
                    uygula={async id => `${sayi((await organizationApi.bagla(baglanan.ad, id)).degisenKayit)} kayıt güncellendi.`} onClose={() => setBaglanan(null)} onBitti={kapatVeYenile}
                />
            )}
            <ConfirmModal
                isOpen={!!silinecek} onClose={() => setSilinecek(null)} isLoading={suruyor} title="Birimi Sil" confirmText="Sil" message={`${silinecek?.name} silinecek. Hiçbir kayıtta kullanılmamış.`}
                onConfirm={() => silinecek && uygula(() => organizationApi.sil(silinecek.id), 'Birim silindi.')}
            />
        </div>
    );
}

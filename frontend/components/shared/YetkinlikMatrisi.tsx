'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Download, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable, { type Column } from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageToolbar from '@/components/ui/PageToolbar';
import PersonCell from '@/components/ui/PersonCell';
import RatingStars from '@/components/ui/RatingStars';
import RefreshButton from '@/components/ui/RefreshButton';
import StatCard from '@/components/ui/StatCard';
import TableActions from '@/components/ui/TableActions';
import Timeline from '@/components/ui/Timeline';
import { useAuth } from '@/context/AuthContext';
import { ekipApi, type PersonelYetkinligi, type YetkinlikAlani, type YetkinlikKaydi, type YetkinlikModulu } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { exportRecordsToExcel } from '@/lib/export-utils';
import { formatDate, formatDateTime } from '@/lib/format-utils';
import type { YetkiKodu } from '@/lib/permission-codes';

const DUZEYLER = ['Başlangıç', 'Temel', 'Orta', 'İleri', 'Uzman'].map((ad, i) => ({ value: String(i), label: `${i} - ${ad}` }));

const ort = (l: number[]) => (l.length ? l.reduce((t, n) => t + n, 0) / l.length : null);
const yaz = (n: number | null) => (n === null ? '-' : `${n.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 4`);
const kisiOrtalamasi = (p: PersonelYetkinligi) => ort(Object.values(p.puanlar));

/** Ekibin yetkinlik puanları; Teftiş ve İç Kontrol aynı ekranı kullanır, alanlar sunucudan gelir. */
export default function YetkinlikMatrisi({ modul, yonetimYetkisi }: { modul: YetkinlikModulu; yonetimYetkisi: YetkiKodu }) {
    const { showToast } = useToast();
    const { user, yetkili } = useAuth();
    const yonetici = yetkili(yonetimYetkisi);
    const [alanlar, setAlanlar] = useState<YetkinlikAlani[]>([]);
    const [ekip, setEkip] = useState<PersonelYetkinligi[]>([]);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [arama, setArama] = useState('');
    const [unvan, setUnvan] = useState<string[]>([]);
    const [secili, setSecili] = useState<PersonelYetkinligi | null>(null);
    const [gecmisi, setGecmisi] = useState<PersonelYetkinligi | null>(null);

    const oku = useCallback(async () => {
        try {
            const veri = await ekipApi.yetkinlikler(modul);
            setAlanlar(veri.alanlar);
            setEkip(veri.ekip);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Yetkinlikler okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [modul, showToast]);
    useEffect(() => { oku(); }, [oku]);

    const gorunen = useMemo(() => {
        const aranan = arama.trim().toLocaleLowerCase('tr-TR');
        return ekip.filter(p => (!unvan.length || unvan.includes(p.title ?? '')) && [p.displayName, p.registerNumber ?? ''].some(m => m.toLocaleLowerCase('tr-TR').includes(aranan)));
    }, [ekip, unvan, arama]);
    const temizle = () => { setArama(''); setUnvan([]); };

    const disaAktar = () => exportRecordsToExcel(gorunen.map(p => ({
        'Sicil No': p.registerNumber ?? '', 'Ad Soyad': p.displayName, 'Ünvan': p.title ?? '',
        ...Object.fromEntries(alanlar.map(y => [y.ad, p.puanlar[y.alan] ?? ''])), 'Ortalama': kisiOrtalamasi(p) ?? '', 'Son Değerlendirme': p.sonDegerlendirme ? formatDate(p.sonDegerlendirme) : '',
    })), 'Yetkinlik Matrisi', 'Yetkinlikler');

    const degerlendirilen = ekip.filter(p => Object.keys(p.puanlar).length);
    const siralama = alanlar.map(y => ({ ad: y.ad, puan: ort(degerlendirilen.filter(p => p.puanlar[y.alan] !== undefined).map(p => p.puanlar[y.alan])) })).filter(y => y.puan !== null).sort((a, b) => a.puan! - b.puan!);

    return (
        <>
            {yonetici && <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Değerlendirilen" value={`${degerlendirilen.length} / ${ekip.length}`} icon={Users} color="blue" infoTooltip="Değerlendirilen kişi sayısı ve aktif personel sayısı" />
                <StatCard title="Ekip Ortalaması" value={yaz(ort(degerlendirilen.map(p => kisiOrtalamasi(p)!)))} icon={TrendingUp} color="emerald" />
                <StatCard title="En Güçlü Alan" value={siralama.length ? siralama[siralama.length - 1].ad : '-'} icon={Award} color="purple" />
                <StatCard title="Geliştirilecek Alan" value={siralama[0]?.ad ?? '-'} icon={TrendingDown} color="amber" infoTooltip="Ekip ortalaması en düşük olan yetkinlik" />
            </div>}

            <PageToolbar
                searchPlaceholder="Ad ya da sicil no ara..." searchValue={arama} onSearchChange={setArama}
                filters={<DataFilterPanel data={ekip} onClear={temizle} fields={[{ id: 'unvan', label: 'Ünvan', accessor: 'title', value: unvan, onChange: setUnvan }]} />}
                rightActions={
                    <>
                        <RefreshButton onClick={oku} />
                        {yonetici && <Button variant="secondary" leftIcon={<Download size={16} />} disabled={!gorunen.length} onClick={disaAktar}>Excel İndir</Button>}
                    </>
                }
            />

            <DataTable<PersonelYetkinligi>
                data={gorunen} rowKey="id" loading={yukleniyor} paginated itemsPerPage={20} itemUnit="kişi"
                columns={[
                    { key: 'displayName', header: 'Personel', grow: true, align: 'left', sortable: true, render: p => <PersonCell name={p.displayName} title={p.title ?? undefined} /> },
                    ...alanlar.map((y): Column<PersonelYetkinligi> => ({
                        key: y.alan, header: y.ad, width: '120px', align: 'center', sortable: true, sortValue: p => p.puanlar[y.alan] ?? -1,
                        render: p => (p.puanlar[y.alan] === undefined ? <span className="text-slate-400">-</span> : <RatingStars level={p.puanlar[y.alan]} maxLevel={4} size={14} />),
                    })),
                    { key: 'ortalama', header: 'Ortalama', width: '100px', align: 'right', sortable: true, sortValue: p => kisiOrtalamasi(p) ?? -1, render: p => <span className="text-sm font-semibold tabular-nums text-slate-900">{yaz(kisiOrtalamasi(p))}</span> },
                    {
                        key: 'actions', header: 'İşlemler', width: '90px', render: p => (
                            <TableActions items={[
                                { islem: 'degerlendir', yetki: yonetimYetkisi, hidden: p.id === user?.id, onClick: () => setSecili(p) },
                                { islem: 'gecmis', hidden: !p.sonDegerlendirme, onClick: () => setGecmisi(p) },
                            ]} />
                        ),
                    },
                ]}
                hasActiveFilters={!!arama || !!unvan.length} onClearFilters={temizle} emptyIcon={Users} emptyTitle="Personel bulunamadı"
            />

            {gecmisi && <GecmisPenceresi modul={modul} alanlar={alanlar} kisi={gecmisi} onClose={() => setGecmisi(null)} />}
            {secili && <DegerlendirmePenceresi modul={modul} yonetimYetkisi={yonetimYetkisi} alanlar={alanlar} kisi={secili} onClose={() => setSecili(null)} onKaydedildi={() => { setSecili(null); oku(); }} />}
        </>
    );
}

function DegerlendirmePenceresi({ modul, yonetimYetkisi, alanlar, kisi, onClose, onKaydedildi }: { modul: YetkinlikModulu; yonetimYetkisi: YetkiKodu; alanlar: YetkinlikAlani[]; kisi: PersonelYetkinligi; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const [puanlar, setPuanlar] = useState<Record<string, number>>(kisi.puanlar);
    const [gerekce, setGerekce] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const degisen = Object.entries(puanlar).filter(([alan, puan]) => kisi.puanlar[alan] !== puan).map(([alan, puan]) => ({ alan, puan }));

    const kaydet = async () => {
        setBekliyor(true);
        try {
            await ekipApi.yetkinlikKaydet(modul, kisi.id, degisen, gerekce.trim());
            showToast('Değerlendirme kaydedildi.', 'success');
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Değerlendirme kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title="Yetkinlik Değerlendirmesi" altBaslik={kisi.displayName} size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" submitYetki={yonetimYetkisi} loading={bekliyor} disabled={!degisen.length || gerekce.trim().length < 10} onSubmit={kaydet} />}
        >
            <div className="space-y-4">
                <DetailMetaGrid
                    columns={2}
                    items={[
                        { label: 'Sertifikalar', value: kisi.certifications.length ? <div className="flex flex-wrap gap-1">{kisi.certifications.map(c => <Badge key={c} size="sm" variant="info">{c}</Badge>)}</div> : null },
                        { label: 'Son İki Yılda Tamamlanan Eğitimler', value: kisi.egitimler.length ? <ul className="space-y-0.5">{kisi.egitimler.map((e, i) => <li key={i}>{e.name}{e.hours ? ` (${e.hours} saat)` : ''}</li>)}</ul> : null },
                    ]}
                />
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                    {alanlar.map(y => (
                        <div key={y.alan} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <div className="text-sm font-semibold text-slate-900">{y.ad}</div>
                                <div className="text-xs text-slate-500">{y.aciklama}</div>
                            </div>
                            <div className="w-full shrink-0 sm:w-48"><CustomSelect options={DUZEYLER} placeholder="Düzey seçin" value={puanlar[y.alan] === undefined ? '' : String(puanlar[y.alan])} onChange={v => setPuanlar(p => ({ ...p, [y.alan]: Number(v) }))} /></div>
                        </div>
                    ))}
                </div>
                <FormTextarea label="Gerekçe" required rows={3} maxLength={1000} helperText="Puanların dayandığı çalışma ya da gözlemi yazın (en az 10 karakter)" value={gerekce} onChange={e => setGerekce(e.target.value)} />
            </div>
        </Modal>
    );
}

function GecmisPenceresi({ modul, alanlar, kisi, onClose }: { modul: YetkinlikModulu; alanlar: YetkinlikAlani[]; kisi: PersonelYetkinligi; onClose: () => void }) {
    const { showToast } = useToast();
    const [kayitlar, setKayitlar] = useState<YetkinlikKaydi[] | null>(null);
    useEffect(() => {
        ekipApi.yetkinlikGecmisi(modul, kisi.id).then(setKayitlar).catch(e => { showToast(getUserErrorMessage(e, 'Değerlendirme geçmişi okunamadı.'), 'error'); onClose(); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [modul, kisi.id, showToast]);
    const duzey = (p: number) => DUZEYLER[p]?.label ?? String(p);

    return (
        <Modal isOpen onClose={onClose} title="Değerlendirme Geçmişi" altBaslik={kisi.displayName} size="lg" footer={<ModalFooter onCancel={onClose} />}>
            {!kayitlar ? <LoadingState message="Geçmiş okunuyor..." /> : (
                <Timeline
                    emptyStateMessage="Bu kişi henüz değerlendirilmemiş."
                    events={kayitlar.map(k => ({
                        id: k.id, timestamp: formatDateTime(k.tarih), user: k.degerlendiren ?? '-', actionType: k.onceki === null ? 'create' as const : 'update' as const,
                        title: `${alanlar.find(y => y.alan === k.alan)?.ad ?? k.alan}: ${k.onceki === null ? '' : `${duzey(k.onceki)} → `}${duzey(k.puan)}`, description: k.gerekce,
                    }))}
                />
            )}
        </Modal>
    );
}

'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Clock, ShieldCheck, Users } from 'lucide-react';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import CustomSelect from '@/components/ui/CustomSelect';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import DatePicker from '@/components/ui/DatePicker';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageToolbar from '@/components/ui/PageToolbar';
import PersonCell from '@/components/ui/PersonCell';
import RefreshButton from '@/components/ui/RefreshButton';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { useAuth } from '@/context/AuthContext';
import { ekipApi, type EkipModulu, type EkipUyesi, type EkipUyesiGirisi } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, formatPhone } from '@/lib/format-utils';
import { organizationApi } from '@/lib/organization-api';
import type { YetkiKodu } from '@/lib/permission-codes';

const durumu = (u: EkipUyesi) => (u.isActive ? 'Aktif' : 'Pasif');

/** Modülün ekibi: kişiler, sertifikaları ve eğitim süreleri. Risk ve İç Kontrol aynı listeyi kullanır. */
export default function EkipListesi({ modul, yonetimYetkisi }: { modul: EkipModulu; yonetimYetkisi: YetkiKodu }) {
    const { showToast } = useToast();
    const { user } = useAuth();
    const [ekip, setEkip] = useState<EkipUyesi[]>([]);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [arama, setArama] = useState('');
    const [durum, setDurum] = useState<string[]>([]);
    const [unvan, setUnvan] = useState<string[]>([]);
    const [incelenen, setIncelenen] = useState<EkipUyesi | null>(null);
    const [duzenlenen, setDuzenlenen] = useState<EkipUyesi | 'yeni' | null>(null);
    const [durumuDegisen, setDurumuDegisen] = useState<EkipUyesi | null>(null);

    const oku = useCallback(async () => {
        try {
            setEkip(await ekipApi.liste(modul));
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Ekip okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [modul, showToast]);
    useEffect(() => { oku(); }, [oku]);

    const durumDegistir = async () => {
        if (!durumuDegisen) return;
        try {
            await ekipApi.durum(modul, durumuDegisen.id, !durumuDegisen.isActive);
            showToast(durumuDegisen.isActive ? 'Personel pasife alındı.' : 'Personel yeniden etkinleştirildi.', 'success');
            setDurumuDegisen(null);
            await oku();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Personelin durumu değiştirilemedi.'), 'error');
        }
    };

    const gorunen = useMemo(() => {
        const aranan = arama.trim().toLocaleLowerCase('tr-TR');
        return ekip.filter(u => (!durum.length || durum.includes(durumu(u))) && (!unvan.length || unvan.includes(u.title ?? ''))
            && [u.displayName, u.title, u.registerNumber, u.email].some(m => m?.toLocaleLowerCase('tr-TR').includes(aranan) || !aranan));
    }, [ekip, durum, unvan, arama]);
    const temizle = () => { setArama(''); setDurum([]); setUnvan([]); };
    const yalnizAktif = durum.length === 1 && durum[0] === 'Aktif';
    const aktifler = ekip.filter(u => u.isActive);

    return (
        <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Toplam Personel" value={ekip.length} icon={Users} color="blue" />
                <StatCard title="Aktif Personel" value={aktifler.length} icon={ShieldCheck} color="emerald" active={yalnizAktif} onClick={() => setDurum(yalnizAktif ? [] : ['Aktif'])} />
                <StatCard title="Mesleki Sertifika" value={aktifler.reduce((t, u) => t + u.certifications.length, 0)} icon={Award} color="purple" infoTooltip="Aktif personelin sertifika sayısı" />
                <StatCard title="Tamamlanan Eğitim" value={`${aktifler.reduce((t, u) => t + u.egitimSaati, 0).toLocaleString('tr-TR')} saat`} icon={Clock} color="amber" infoTooltip="Aktif personelin tamamladığı eğitimlerin toplam süresi" />
            </div>

            <PageToolbar
                searchPlaceholder="Ad, ünvan, sicil no ya da e-posta ara..." searchValue={arama} onSearchChange={setArama}
                filters={
                    <DataFilterPanel
                        data={ekip} onClear={temizle}
                        fields={[{ id: 'durum', label: 'Durum', accessor: durumu, value: durum, onChange: setDurum }, { id: 'unvan', label: 'Ünvan', accessor: 'title', value: unvan, onChange: setUnvan }]}
                    />
                }
                rightActions={<RefreshButton onClick={oku} />}
                showAddButton addButtonText="Yeni Personel" addYetki={yonetimYetkisi} onAddClick={() => setDuzenlenen('yeni')}
            />

            <DataTable<EkipUyesi>
                data={gorunen} rowKey="id" loading={yukleniyor} paginated itemsPerPage={20} itemUnit="kişi" onRowClick={setIncelenen}
                columns={[
                    { key: 'displayName', header: 'Personel', grow: true, align: 'left', sortable: true, render: u => <PersonCell name={u.displayName} title={u.title ?? undefined} /> },
                    { key: 'registerNumber', header: 'Sicil No', width: '120px', align: 'left', sortable: true, render: u => <span className="text-sm tabular-nums text-slate-700">{u.registerNumber || '-'}</span> },
                    { key: 'email', header: 'İletişim', width: '260px', align: 'left', render: u => <div className="text-sm text-slate-700">{u.email || '-'}{u.phoneNumber && <div className="text-xs text-slate-500">{formatPhone(u.phoneNumber)}</div>}</div> },
                    { key: 'certifications', header: 'Sertifikalar', width: '200px', align: 'left', render: u => (u.certifications.length ? <div className="flex flex-wrap gap-1">{u.certifications.map(s => <Badge key={s} size="sm" variant="info">{s}</Badge>)}</div> : <span className="text-slate-400">-</span>) },
                    { key: 'egitimSaati', header: 'Eğitim', width: '100px', align: 'right', sortable: true, render: u => <span className="text-sm tabular-nums text-slate-700">{u.egitimSaati} saat</span> },
                    { key: 'isActive', header: 'Durum', width: '110px', align: 'center', render: u => <StatusBadge value={durumu(u)} /> },
                    {
                        key: 'actions', header: 'İşlemler', width: '90px', render: u => (
                            <TableActions items={[
                                { islem: 'incele', onClick: () => setIncelenen(u) },
                                { islem: 'duzenle', yetki: yonetimYetkisi, hidden: !u.duzenlenebilir, onClick: () => setDuzenlenen(u) },
                                { islem: u.isActive ? 'pasifeAl' : 'etkinlestir', yetki: yonetimYetkisi, hidden: !u.duzenlenebilir || u.id === user?.id, onClick: () => setDurumuDegisen(u) },
                            ]} />
                        ),
                    },
                ]}
                hasActiveFilters={!!arama || !!durum.length || !!unvan.length} onClearFilters={temizle}
                emptyIcon={Users} emptyTitle="Personel bulunamadı" emptyDescription="Seçtiğiniz süzgece uyan kişi yok."
            />

            {incelenen && (
                <Modal isOpen onClose={() => setIncelenen(null)} title="Personel Detayı" altBaslik={incelenen.displayName} size="lg" footer={<ModalFooter onCancel={() => setIncelenen(null)} />}>
                    <div className="space-y-4">
                        <DetailMetaGrid
                            columns={2}
                            items={[
                                { label: 'Ünvan', value: incelenen.title }, { label: 'Birim', value: incelenen.department }, { label: 'Sicil No', value: incelenen.registerNumber }, { label: 'Kullanıcı Adı', value: incelenen.username },
                                { label: 'E-posta', value: incelenen.email }, { label: 'Telefon', value: incelenen.phoneNumber && formatPhone(incelenen.phoneNumber) },
                                { label: 'İşe Başlama Tarihi', value: incelenen.jobStartDate && formatDate(incelenen.jobStartDate) }, { label: 'Tamamlanan Eğitim', value: `${incelenen.egitimSaati} saat` },
                                { label: 'Rol', value: incelenen.roller.join(', ') }, { label: 'Durum', value: <StatusBadge value={durumu(incelenen)} /> },
                                { label: 'Sertifikalar', value: incelenen.certifications.join(', '), colSpan: 2 },
                            ]}
                        />
                        {!incelenen.duzenlenebilir && <Alert size="sm" variant="info" title="Bu kişinin başka modülde de görevi var" description="Bilgilerini Ayarlar ekranından sistem yöneticisi değiştirir." />}
                    </div>
                </Modal>
            )}
            {duzenlenen && <PersonelPenceresi modul={modul} uye={duzenlenen === 'yeni' ? null : duzenlenen} yonetimYetkisi={yonetimYetkisi} onClose={() => setDuzenlenen(null)} onKaydedildi={() => { setDuzenlenen(null); oku(); }} />}
            <ConfirmModal
                isOpen={!!durumuDegisen} onClose={() => setDurumuDegisen(null)} onConfirm={durumDegistir}
                title={durumuDegisen?.isActive ? 'Personeli Pasife Al' : 'Personeli Etkinleştir'} confirmText={durumuDegisen?.isActive ? 'Pasife Al' : 'Etkinleştir'} variant={durumuDegisen?.isActive ? 'danger' : 'info'}
                message={durumuDegisen?.isActive ? `${durumuDegisen.displayName} sisteme giriş yapamaz, açık oturumu kapanır. Geçmiş kayıtları korunur.` : `${durumuDegisen?.displayName ?? ''} yeniden sisteme giriş yapabilir.`}
            />
        </>
    );
}

function PersonelPenceresi({ modul, uye, yonetimYetkisi, onClose, onKaydedildi }: { modul: EkipModulu; uye: EkipUyesi | null; yonetimYetkisi: YetkiKodu; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const [kullaniciAdi, setKullaniciAdi] = useState('');
    const [form, setForm] = useState<Omit<EkipUyesiGirisi, 'certifications'> & { sertifikalar: string }>({
        displayName: uye?.displayName ?? '', title: uye?.title ?? '', registerNumber: uye?.registerNumber ?? '', email: uye?.email ?? '', phoneNumber: uye?.phoneNumber ?? '', jobStartDate: uye?.jobStartDate?.slice(0, 10) ?? '',
        sertifikalar: uye?.certifications.join(', ') ?? '',
    });
    const [unvanlar, setUnvanlar] = useState<string[]>([]);
    const [bekliyor, setBekliyor] = useState(false);
    useEffect(() => {
        organizationApi.getTitles(modul).then((l: { name: string; isActive: boolean }[]) => setUnvanlar(l.filter(t => t.isActive).map(t => t.name)));
    }, [modul]);
    const yaz = (alan: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [alan]: e.target.value }));
    const secenekler = [...new Set([...unvanlar, ...(uye?.title ? [uye.title] : [])])].map(t => ({ value: t, label: t }));

    const kaydet = async () => {
        setBekliyor(true);
        try {
            const { sertifikalar, ...bilgi } = form;
            const giris = { ...bilgi, certifications: sertifikalar.split(',').map(s => s.trim()).filter(Boolean) };
            if (uye) await ekipApi.guncelle(modul, uye.id, giris); else await ekipApi.ekle(modul, { ...giris, username: kullaniciAdi.trim() });
            showToast(uye ? 'Personel bilgileri kaydedildi.' : 'Personel ekibe eklendi.', 'success');
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Personel kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title={uye ? 'Personeli Düzenle' : 'Yeni Personel'} altBaslik={uye?.displayName} size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" submitYetki={yonetimYetkisi} loading={bekliyor} disabled={form.displayName.trim().length < 3 || (!uye && kullaniciAdi.trim().length < 3)} onSubmit={kaydet} />}
        >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormInput label="Ad soyad" required maxLength={150} value={form.displayName} onChange={yaz('displayName')} />
                {uye ? <FormInput label="Kullanıcı adı" value={uye.username} disabled /> : <FormInput label="Kullanıcı adı" required maxLength={60} helperText="Kişinin bilgisayarını açarken kullandığı ad" value={kullaniciAdi} onChange={e => setKullaniciAdi(e.target.value)} />}
                <CustomSelect label="Ünvan" options={secenekler} value={form.title} onChange={v => setForm(f => ({ ...f, title: v as string }))} placeholder="Ünvan seçin" />
                <FormInput label="Sicil no" maxLength={40} value={form.registerNumber} onChange={yaz('registerNumber')} />
                <FormInput label="E-posta" type="email" maxLength={200} value={form.email} onChange={yaz('email')} />
                <FormInput label="Telefon" type="tel" maxLength={30} value={form.phoneNumber} onChange={yaz('phoneNumber')} />
                <DatePicker label="İşe başlama tarihi" value={form.jobStartDate} onChange={jobStartDate => setForm(f => ({ ...f, jobStartDate }))} />
                <FormInput label="Sertifikalar" helperText="Birden çoksa virgülle ayırın" value={form.sertifikalar} onChange={yaz('sertifikalar')} />
            </div>
        </Modal>
    );
}

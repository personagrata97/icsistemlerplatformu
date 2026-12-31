'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, CheckCheck, Download, FileText, ListChecks, MessageSquare, Plus, ShieldCheck, Upload } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { useKayitBasligi } from '@/context/PageTitleContext';
import { PortalActionModal, PortalCompleteModal, PortalEvidenceModal, PortalExtensionModal, PortalRiskKabuluModal } from '@/components/portal/PortalModals';
import PortalResponseForm from '@/components/portal/PortalResponseForm';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import { ErrorState } from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import SectionCard from '@/components/ui/SectionCard';
import StatusBadge from '@/components/ui/StatusBadge';
import { useBirimEkrani } from '@/lib/birim-ekrani';
import { getUserErrorMessage } from '@/lib/error-utils';
import { AKSIYON_DURUMU } from '@/lib/aksiyon';
import { formatDate, formatDateTime } from '@/lib/format-utils';
import { ASAMA, Kaynak, KAYNAK_ADI, portalApi, PortalDetayi } from '@/lib/portal-api';

const BELGE_DURUMU = {
    BEKLIYOR: { ad: 'İnceleniyor', renk: 'info' },
    KABUL: { ad: 'Kabul Edildi', renk: 'success' },
    RED: { ad: 'Reddedildi', renk: 'danger' },
} as const;

type AcikPencere = 'aksiyon' | 'belge' | 'tamamla' | 'sure' | 'risk' | null;

function siradakiAdim(k: PortalDetayi): string {
    if (k.riskKabulu) return k.riskKabulu.durum === 'IADEDE' ? 'Risk kabulü talebiniz iade edildi. Düzeltip yeniden gönderin ya da geri çekip aksiyon alın.' : 'Risk kabulü talebinizin sonucu bekleniyor. Talep reddedilirse riski gidermek için aksiyon alırsınız.';
    if (k.kabulSonucu?.durum === 'KABUL') return 'Riskin kabulü onaylandı. Kabulün bitiş tarihinde kayıt yeniden açılır.';
    if (k.asama === 'YANIT_BEKLIYOR') return `Tespiti inceleyip aşağıdaki formdan yanıtınızı gönderin.${k.islemler.sureUzat ? ' Termine yetişemeyecekseniz önce süre uzatma isteyin.' : ''}`;
    if (k.asama === 'INCELEMEDE' && k.kaynak === 'KONTROL' && !k.yanit) return 'Süresi içinde yanıt vermediğiniz için kayıt üst yönetime sunuldu. Karar size bildirilecek.';
    if (k.asama === 'INCELEMEDE') return 'Gönderdikleriniz inceleniyor. Sonucu bildirim olarak alacaksınız.';
    if (k.asama === 'KAPANDI') return 'Bu kayıt kapatıldı. Yapmanız gereken bir işlem yok.';
    if (k.islemler.tamamla) return 'Her aksiyonu tamamladığınızda belgesini ekleyin. Belgeler tamamlanınca bulguyu doğrulamaya gönderin.';
    if (k.aksiyonlar.length === 0) return 'Yapacağınız işi ve termin tarihini aksiyon olarak ekleyin.';
    return 'Aksiyonu tamamladığınızda belgesini ekleyin. Kayıt inceleme sonrası kapatılır.';
}

/** Birime iletilen kaydın sayfası: tespit, birimin yanıtı, aksiyonlar ve belgeler */
export default function KayitSayfasi({ kaynak, id }: { kaynak: Kaynak; id: string }) {
    const { kok } = useBirimEkrani();
    const router = useRouter();
    const { showToast } = useToast();
    const { user } = useAuth();
    const [kayit, setKayit] = useState<PortalDetayi | null>(null);
    const [hata, setHata] = useState<string | null>(null);
    const [pencere, setPencere] = useState<AcikPencere>(null);

    const yukle = useCallback(async () => {
        try {
            setKayit(await portalApi.detail(kaynak, id));
            setHata(null);
        } catch (e) {
            setHata(getUserErrorMessage(e, 'Kayıt yüklenemedi.'));
        }
    }, [kaynak, id]);
    useEffect(() => { yukle(); }, [yukle]);

    const guncelle = (yeni: PortalDetayi, mesaj: string) => {
        setKayit(yeni);
        setPencere(null);
        showToast(mesaj, 'success');
    };
    const talebiGeriCek = async (talepId: string) => {
        try {
            guncelle(await portalApi.withdrawExtension(id, talepId), 'Süre uzatma talebi geri çekildi.');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Talep geri çekilemedi.'), 'error');
        }
    };
    const indir = async (kanitId: string, ad: string) => {
        try {
            await portalApi.downloadEvidence(kaynak, id, kanitId, ad);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Belge indirilemedi.'), 'error');
        }
    };

    useKayitBasligi(KAYNAK_ADI[kaynak], kayit?.kod, kayit?.baslik);

    if (hata) return <ErrorState message={hata} onRetry={yukle} />;
    if (!kayit) return <LoadingState message="Kayıt yükleniyor..." />;

    const { islemler } = kayit, talep = kayit.riskKabulu ?? kayit.kabulSonucu;
    const pencereOzellikleri = { kayit, onClose: () => setPencere(null), onSaved: guncelle };

    return (
        <div className="space-y-5 pb-16">
            {(islemler.sureUzat || islemler.tamamla || islemler.riskKabulu || talep) && (
                <div className="flex flex-wrap items-center justify-end gap-2">
                    {islemler.sureUzat && <Button variant="secondary" leftIcon={<CalendarClock size={16} />} onClick={() => setPencere('sure')}>Süre Uzatma İste</Button>}
                    {islemler.riskKabulu && <Button variant="secondary" leftIcon={<ShieldCheck size={16} />} onClick={() => setPencere('risk')}>Risk Kabulü İste</Button>}
                    {talep && <Button variant={talep.durum === 'IADEDE' ? 'primary' : 'secondary'} leftIcon={<ShieldCheck size={16} />} onClick={() => router.push(`${kok}/risk-kabulleri/${talep.id}`)}>Risk Kabulü Talebini Aç</Button>}
                    {islemler.tamamla && <Button leftIcon={<CheckCheck size={16} />} onClick={() => setPencere('tamamla')}>Doğrulamaya Gönder</Button>}
                </div>
            )}

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    {kayit.kod && <CodeBadge code={kayit.kod} kopyala="Kayıt No" />}
                    <StatusBadge type="risk" value={kayit.seviye} />
                    <Badge variant={ASAMA[kayit.asama].renk}>{ASAMA[kayit.asama].ad}</Badge>
                </div>
                <h2 className="text-lg font-bold text-slate-900">{kayit.baslik}</h2>
                <p className="text-sm text-slate-600">{siradakiAdim(kayit)}</p>
                {kayit.kabulSonucu?.yeni && kayit.kabulSonucu.durum !== 'KABUL' && (
                    <Alert variant="warning" title={kayit.kabulSonucu.durum === 'DURDURULDU' ? 'Risk kabulü talebiniz durduruldu' : 'Risk kabulü talebiniz reddedildi'} description={`${kayit.kabulSonucu.sonucNotu ?? ''} Riski gidermek için aksiyon alın.`} />
                )}
                <DetailMetaGrid
                    columns={3}
                    items={[
                        { label: 'Tebliğ Tarihi', value: kayit.tebligTarihi && formatDateTime(kayit.tebligTarihi) },
                        {
                            label: kayit.asama === 'YANIT_BEKLIYOR' ? 'Yanıt Son Tarihi' : 'Termin Tarihi',
                            value: kayit.sonTarih && <span className={kayit.gecikti ? 'text-red-700 font-bold' : ''}>{formatDate(kayit.sonTarih)}{kayit.gecikti && ' (gecikti)'}</span>,
                        },
                        ...(kayit.asama === 'YANIT_BEKLIYOR' && kayit.enGecTermin ? [{ label: 'Bulgunun Termini', value: formatDate(kayit.enGecTermin) }] : []),
                        ...((user?.birimler.length ?? 0) > 1 ? [{ label: 'Birim', value: kayit.birim }] : []),
                        ...(kayit.denetim ? [{ label: 'Denetim', value: kayit.denetim }] : []),
                    ]}
                />
            </div>

            <SectionCard title="Tespit Ayrıntıları" icon={<FileText />} bodyClassName="space-y-4">
                {kayit.bolumler.map(b => (
                    <div key={b.baslik}>
                        <h4 className="text-xs font-bold text-slate-500 mb-1">{b.baslik}</h4>
                        <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">{b.metin}</p>
                    </div>
                ))}
            </SectionCard>

            {islemler.yanitla && <PortalResponseForm kayit={kayit} onSaved={guncelle} />}

            {/* Yanıt verilirken önceki yanıt ve plan formun içindedir. */}
            {kayit.yanit && !islemler.yanitla && (
                <SectionCard title="Yanıtınız" subtitle={kayit.yanit.tarih ? formatDateTime(kayit.yanit.tarih) : undefined} icon={<MessageSquare />}>
                    <p className="text-sm font-bold text-slate-900 mb-1">{kayit.yanit.gorus}</p>
                    {kayit.yanit.aciklama && <p className="text-sm text-slate-800 whitespace-pre-line">{kayit.yanit.aciklama}</p>}
                    {kayit.yanit.degerlendirme && (
                        <div className="mt-4 border-t border-slate-100 pt-3">
                            <p className="text-xs font-bold text-slate-500 mb-1">{kaynak === 'TEFTIS' ? 'Teftiş Kurulunun Görüşü' : 'İç Kontrolün Görüşü'}</p>
                            <p className="text-sm text-slate-800 whitespace-pre-line">{kayit.yanit.degerlendirme}</p>
                        </div>
                    )}
                </SectionCard>
            )}

            {!islemler.yanitla && (kayit.aksiyonlar.length > 0 || islemler.aksiyonEkle) && (
                <SectionCard
                    title="Aksiyonlar"
                    icon={<ListChecks />}
                    actions={islemler.aksiyonEkle && (
                        <Button size="sm" variant="secondary" leftIcon={<Plus size={14} />} onClick={() => setPencere('aksiyon')}>
                            Aksiyon Ekle
                        </Button>
                    )}
                >
                    {kayit.aksiyonlar.length === 0 && <p className="text-sm text-slate-500">Henüz aksiyon eklenmedi.</p>}
                    <ul className="divide-y divide-slate-100">
                        {kayit.aksiyonlar.map((a, i) => (
                            <li key={a.id ?? i} className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-sm text-slate-800 whitespace-pre-line">{a.tanim}</p>
                                    <p className="text-xs text-slate-500 mt-1">{[a.termin && `Termin: ${formatDate(a.termin)}`, a.sorumlu && `Sorumlu: ${a.sorumlu}`].filter(Boolean).join(' · ')}</p>
                                </div>
                                {a.durum && <StatusBadge value={AKSIYON_DURUMU[a.durum] ?? a.durum} />}
                            </li>
                        ))}
                    </ul>
                </SectionCard>
            )}

            {(kayit.kanitlar.length > 0 || islemler.kanitYukle) && (
                <SectionCard
                    title="Belgeler"
                    icon={<Upload />}
                    actions={islemler.kanitYukle && <Button size="sm" variant="secondary" leftIcon={<Plus size={14} />} onClick={() => setPencere('belge')}>Kanıt Ekle</Button>}
                >
                    {kayit.kanitlar.length === 0 && <p className="text-sm text-slate-500">Henüz belge eklenmedi.</p>}
                    <ul className="divide-y divide-slate-100">
                        {kayit.kanitlar.map(k => (
                            <li key={k.id} className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-slate-800 break-all">{k.ad}</p>
                                    <p className="text-xs text-slate-500 mt-0.5">{formatDateTime(k.tarih)}{k.aciklama && k.aciklama !== k.ad && ` · ${k.aciklama}`}</p>
                                    {k.aksiyon && <p className="text-xs text-slate-600 mt-0.5">Aksiyon: {k.aksiyon}</p>}
                                    {k.durum === 'RED' && k.redGerekcesi && <p className="text-xs text-red-700 mt-1">Ret gerekçesi: {k.redGerekcesi}</p>}
                                </div>
                                <div className="flex items-center gap-2">
                                    <Badge variant={BELGE_DURUMU[k.durum].renk}>{BELGE_DURUMU[k.durum].ad}</Badge>
                                    {k.indirilebilir && <Button size="sm" variant="secondary" leftIcon={<Download size={14} />} onClick={() => indir(k.id, k.ad)}>İndir</Button>}
                                </div>
                            </li>
                        ))}
                    </ul>
                </SectionCard>
            )}

            {kayit.sureUzatmalar.length > 0 && (
                <SectionCard title="Süre Uzatma Talepleri" icon={<CalendarClock />}>
                    <ul className="divide-y divide-slate-100">
                        {kayit.sureUzatmalar.map(s => (
                            <li key={s.id} className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <p className="text-sm font-semibold text-slate-800">İstenen tarih: {formatDate(s.yeniTarih)}</p>
                                    <p className="text-sm text-slate-600 whitespace-pre-line">{s.gerekce}</p>
                                    {s.ustOnaylayan && <p className="text-xs text-slate-500 mt-1">Onaylayan üst yönetici: {s.ustOnaylayan}</p>}
                                    {s.not && <p className="text-xs text-slate-500 mt-1">Karar notu: {s.not}</p>}
                                </div>
                                <div className="flex items-center gap-2">
                                    <StatusBadge value={s.durum} />
                                    {s.durum === 'Beklemede' && s.isteyenId === user?.id && <Button size="sm" variant="secondary" onClick={() => talebiGeriCek(s.id)}>Geri Çek</Button>}
                                </div>
                            </li>
                        ))}
                    </ul>
                </SectionCard>
            )}

            {kayit.yazismalar.length > 0 && (
                <SectionCard title="Yazışmalar" icon={<MessageSquare />}>
                    <ul className="divide-y divide-slate-100">
                        {kayit.yazismalar.map(m => (
                            <li key={m.id} className="py-3 first:pt-0 last:pb-0">
                                <p className="text-xs text-slate-500">{m.gonderen} · {formatDateTime(m.tarih)}</p>
                                <p className="text-sm text-slate-800 whitespace-pre-line mt-0.5">{m.mesaj}</p>
                            </li>
                        ))}
                    </ul>
                </SectionCard>
            )}

            {pencere === 'aksiyon' && <PortalActionModal {...pencereOzellikleri} />}
            {pencere === 'belge' && <PortalEvidenceModal {...pencereOzellikleri} />}
            {pencere === 'tamamla' && <PortalCompleteModal {...pencereOzellikleri} />}
            {pencere === 'risk' && <PortalRiskKabuluModal kayit={kayit} onClose={() => setPencere(null)} />}
            {pencere === 'sure' && <PortalExtensionModal {...pencereOzellikleri} />}
        </div>
    );
}

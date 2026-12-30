'use client';

import { useState } from 'react';
import { MessageSquare, Plus, Trash2 } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Checkbox from '@/components/ui/Checkbox';
import DatePicker from '@/components/ui/DatePicker';
import FieldLabel from '@/components/ui/FieldLabel';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import RadioGroup from '@/components/ui/RadioGroup';
import SectionCard from '@/components/ui/SectionCard';
import { formatDate, formatDateTime } from '@/lib/format-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { AksiyonGirdisi } from '@/lib/aksiyon';
import { Gorus, KatilmamaNoktasi, portalApi, PortalDetayi } from '@/lib/portal-api';
import { eksikler } from '@/lib/kapali';

interface Props {
    kayit: PortalDetayi;
    onSaved: (kayit: PortalDetayi, mesaj: string) => void;
}

const BOS_AKSIYON: AksiyonGirdisi = { tanim: '', termin: '', sorumlu: '' };

/** İade edilen yanıtta birim, önceki aksiyon planını düzelterek gönderir; tarihi geçmiş termin yeniden seçilir. */
const oncekiPlan = (kayit: PortalDetayi): AksiyonGirdisi[] => {
    const plan = kayit.aksiyonlar.filter(a => a.durum === 'ACIK')
        .map(a => ({ tanim: a.tanim, termin: a.termin && new Date(a.termin) > new Date() ? a.termin.slice(0, 10) : '', sorumlu: a.sorumlu ?? '' }));
    return plan.length ? plan : [BOS_AKSIYON];
};

const EN_AZ = 20;

export default function PortalResponseForm({ kayit, onSaved }: Props) {
    const { showToast } = useToast();
    const olcum = kayit.kaynak === 'RISK';
    const [gorus, setGorus] = useState<Gorus | ''>(kayit.itirazEngeli && kayit.yanit?.gorusKodu === 'KATILMIYOR' ? '' : kayit.yanit?.gorusKodu ?? '');
    const [aciklama, setAciklama] = useState(kayit.yanit?.gorusKodu === 'KISMEN_KATILIYOR' ? '' : kayit.yanit?.aciklama ?? '');
    const [noktalar, setNoktalar] = useState<KatilmamaNoktasi[]>(kayit.yanit?.noktalar ?? []);
    const [aksiyonlar, setAksiyonlar] = useState<AksiyonGirdisi[]>(() => oncekiPlan(kayit));
    const [gonderiliyor, setGonderiliyor] = useState(false);

    const kismen = gorus === 'KISMEN_KATILIYOR';
    // Risk uyarısında aksiyon, yanıttan sonra ayrıca eklenir.
    const aksiyonIster = !olcum && gorus !== '' && gorus !== 'KATILMIYOR';
    const aciklamaEnAz = gorus === 'KATILMIYOR' ? EN_AZ : olcum ? 1 : 0;
    // Termini müfettiş verdiyse aksiyonlar o tarihe kadar bitmelidir.
    const enGec = kayit.enGecTermin?.slice(0, 10) ?? '', asanVar = aksiyonIster && enGec !== '' && aksiyonlar.some(a => a.termin > enGec);
    const eksik = gorus === '' ? (olcum ? 'Ölçülen değerin doğru olup olmadığını seçin.' : 'Tespite katılıp katılmadığınızı seçin.') : eksikler(
        kismen && !noktalar.length && 'Katılmadığınız noktaları seçin.',
        kismen && noktalar.some(n => n.gerekce.trim().length < EN_AZ) && `Seçtiğiniz her noktanın gerekçesini yazın (en az ${EN_AZ} karakter).`,
        !kismen && aciklama.trim().length < aciklamaEnAz && (gorus === 'KATILMIYOR' ? `Gerekçenizi yazın (en az ${EN_AZ} karakter).` : 'Limitin aşılma nedenini yazın.'),
        aksiyonIster && aksiyonlar.some(a => !a.tanim.trim() || !a.termin || !a.sorumlu?.trim()) && 'Her aksiyonun yapılacak işini, terminini ve sorumlusunu yazın.',
        asanVar && `Aksiyonların termini en geç ${formatDate(enGec)} olabilir.`,
    );
    const degistir = (i: number, alan: Partial<AksiyonGirdisi>) => setAksiyonlar(aksiyonlar.map((a, j) => (j === i ? { ...a, ...alan } : a)));

    const gonder = async () => {
        if (gorus === '') return;
        setGonderiliyor(true);
        try {
            onSaved(await portalApi.respond(kayit.kaynak, kayit.id, { gorus, ...(kismen ? { noktalar } : { aciklama }), ...(aksiyonIster && { aksiyonlar }) }), 'Yanıtınız gönderildi.');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Yanıt gönderilemedi.'), 'error');
            setGonderiliyor(false);
        }
    };

    return (
        <SectionCard title={kayit.yanit ? 'Yanıtınızı Düzeltin' : 'Yanıt Ver'} subtitle={kayit.yanit?.tarih ? `Önceki yanıt: ${formatDateTime(kayit.yanit.tarih)}` : undefined} icon={<MessageSquare />} bodyClassName="space-y-5">
            {kayit.iadeGerekcesi && <Alert variant="warning" title={kayit.kabulSonaErdi ? 'Risk kabulü sona erdi' : kayit.itirazEngeli && kayit.yanit?.gorusKodu === 'KATILMIYOR' ? 'İtirazınız reddedildi' : 'Yanıtınız iade edildi'} description={kayit.iadeGerekcesi} />}
            <RadioGroup
                name="gorus"
                label={olcum ? 'Ölçülen değer doğru mu?' : 'Tespite katılıyor musunuz?'}
                value={gorus}
                onChange={v => setGorus(v as Gorus)}
                kart={olcum ? true : 3}
                options={olcum ? [
                    { value: 'KATILIYOR', label: 'Doğru', description: 'Limitin neden aşıldığını yazın. Aksiyonları yanıttan sonra ekleyin.' },
                    { value: 'KATILMIYOR', label: 'Hatalı', description: 'Hesaplamada ya da veride neyin yanlış olduğunu yazın.' },
                ] : [
                    { value: 'KATILIYOR', label: 'Katılıyoruz', description: 'Yapacağınız işi, tarihini ve sorumlusunu yazın.' },
                    { value: 'KATILMIYOR', label: 'Katılmıyoruz', disabled: kayit.itirazEngeli,
                        description: `Nedenini yazın. ${kayit.kaynak === 'TEFTIS' ? 'Teftiş Kurulu' : 'İç Kontrol'} inceleyip sonucu size bildirir.` },
                    { value: 'KISMEN_KATILIYOR', label: 'Kısmen katılıyoruz', description: 'Katılmadığınız noktaları seçip nedenini yazın. Aksiyon planı yine gerekir.' },
                ]}
            />
            {kismen && (
                <div className="space-y-3">
                    <FieldLabel label="Hangi noktalara katılmıyorsunuz?" required />
                    {kayit.katilmamaNoktalari.map(({ kod, ad }) => {
                        const secili = noktalar.find(n => n.nokta === kod);
                        return (
                            <div key={kod} className="space-y-2">
                                <Checkbox checked={!!secili} label={ad} onChange={v => setNoktalar(v ? [...noktalar, { nokta: kod, gerekce: '' }] : noktalar.filter(n => n.nokta !== kod))} />
                                {secili && (
                                    <FormTextarea
                                        label={`${ad} için gerekçeniz`} helperText={`En az ${EN_AZ} karakter`} required rows={3} maxLength={2000}
                                        value={secili.gerekce} onChange={e => setNoktalar(noktalar.map(n => (n.nokta === kod ? { ...n, gerekce: e.target.value } : n)))}
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
            {gorus !== '' && !kismen && (
                <FormTextarea
                    label={gorus === 'KATILMIYOR' ? 'Gerekçeniz' : olcum ? 'Limitin aşılma nedeni' : 'Açıklama'}
                    helperText={gorus === 'KATILMIYOR' ? `En az ${EN_AZ} karakter` : undefined}
                    rows={4}
                    maxLength={4000}
                    required={aciklamaEnAz > 0}
                    value={aciklama}
                    onChange={e => setAciklama(e.target.value)}
                />
            )}
            {aksiyonIster && (
                <div className="space-y-3">
                    <div>
                        <h4 className="text-sm font-bold text-slate-800">Aksiyon Planı</h4>
                        {enGec && <p className={`text-xs ${asanVar ? 'font-semibold text-red-700' : 'text-slate-600'}`}>Aksiyonların termini en geç {formatDate(enGec)} olabilir.{asanVar && ' Daha geç bir tarih gerekiyorsa önce süre uzatma isteyin.'}</p>}
                    </div>
                    {aksiyonlar.map((a, i) => (
                        <div key={i} className={`grid gap-3 items-end p-3 rounded-lg border border-slate-200 ${aksiyonlar.length > 1 ? 'md:grid-cols-[1fr_190px_190px_auto]' : 'md:grid-cols-[1fr_190px_190px]'}`}>
                            <FormInput label="Yapılacak iş" required maxLength={2000} value={a.tanim} onChange={e => degistir(i, { tanim: e.target.value })} />
                            <DatePicker label="Termin" required error={!!enGec && a.termin > enGec} value={a.termin} onChange={termin => degistir(i, { termin })} />
                            <FormInput label="Sorumlu" required placeholder="Ad soyad ya da görev" maxLength={200} value={a.sorumlu} onChange={e => degistir(i, { sorumlu: e.target.value })} />
                            {aksiyonlar.length > 1 && (
                                <Button variant="secondary" leftIcon={<Trash2 size={16} />} onClick={() => setAksiyonlar(aksiyonlar.filter((_, j) => j !== i))}>Çıkar</Button>
                            )}
                        </div>
                    ))}
                    <Button size="sm" variant="secondary" leftIcon={<Plus size={14} />} onClick={() => setAksiyonlar([...aksiyonlar, BOS_AKSIYON])}>Aksiyon Ekle</Button>
                </div>
            )}
            <div className="flex justify-end">
                <Button onClick={gonder} isLoading={gonderiliyor} bekle={gonderiliyor} disabled={eksik}>Yanıtı Gönder</Button>
            </div>
        </SectionCard>
    );
}

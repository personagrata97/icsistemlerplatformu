'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/Toast';
import AkisIslemleri, { type AkisPenceresi } from '@/components/ui/AkisIslemleri';
import Alert from '@/components/ui/Alert';
import CustomSelect from '@/components/ui/CustomSelect';
import FormTextarea from '@/components/ui/FormTextarea';
import MetinBolumu from '@/components/ui/MetinBolumu';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RadioGroup from '@/components/ui/RadioGroup';
import { RISK_DUZEYLERI, secenekler } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import { ETIK_DURUMU, etikApi, type EtikAdayi, type EtikDetayi, type EtikIslemi, type EtikKisisi } from '@/lib/etik-api';
import { kimNeZaman } from '@/lib/format-utils';
import { secimler, useSecenekler } from '@/lib/listeler-api';
import { DEGISIKLIK_YOK, eksikler, yazin } from '@/lib/kapali';

const BASARILI: Record<EtikIslemi, string> = {
    ATA: 'Bildirim incelemeye verildi.', ATAMAYI_DEGISTIR: 'İnceleyen kişi değiştirildi.', BEYAN_VER: 'Beyanınız kaydedildi.', SONUC_SUN: 'Sonuç onaya sunuldu.', SONUCU_GERI_CEK: 'Sonuç geri çekildi.', INCELEMEDEN_KAPAT: 'Kapatma onaya sunuldu.',
    IADE_ET: 'Bildirim incelemeye iade edildi.', KAPAT: 'Bildirim kapatıldı.', YENIDEN_AC: 'Bildirim yeniden açıldı.', BILGI_DUZENLE: 'Bilgiler güncellendi.', GIZLE: 'Göremeyecek kişiler güncellendi.',
};
const ACIKLAMA: Partial<Record<EtikIslemi, string>> = {
    IADE_ET: 'Bildirim inceleyene döner. Gerekçenizi inceleme notlarında okur.',
    YENIDEN_AC: 'Bildirim yeniden incelenir ve inceleme süresi bugünden başlar. Önceki sonuç inceleme notlarında kalır.',
};
type Pencere = { v: EtikDetayi } & Pick<AkisPenceresi<EtikIslemi, EtikDetayi>, 'bekliyor' | 'kapat' | 'calistir'>;
export const etikAdi = (v: { recordNo: string | null; type: string }) => [v.recordNo, v.type].filter(Boolean).join(' ');

/** Etik bildirimde yapılabilecek işlemler ve pencereleri */
export default function EtikIslemleri({ kayit: v, onDegisti }: { kayit: EtikDetayi; onDegisti: () => void }) {
    const router = useRouter();
    const goremez = useRef(false);
    return (
        <AkisIslemleri<EtikIslemi, EtikDetayi>
            kayit={etikAdi(v)} surum={JSON.stringify([v.id, v.updated_at, v.islemler])} oku={async () => v} basarili={BASARILI} silmeAciklamasi="" uygula={(islem, not) => etikApi.islem(v.id, islem, not)}
            onDegisti={() => (goremez.current ? router.push('/audit/ethics') : onDegisti())} aciklama={islem => ACIKLAMA[islem]}
            pencere={({ secilen, ...p }) => {
                switch (secilen.pencere) {
                    case 'ATAMA': return <AtamaPenceresi v={v} {...p} />;
                    case 'BEYAN': return <BeyanPenceresi v={v} {...p} onCatisma={() => { goremez.current = true; }} />;
                    case 'SONUC': return <SonucPenceresi v={v} {...p} />;
                    case 'INCELENMEME': return <IncelenmemePenceresi v={v} {...p} />;
                    case 'KAPATMA': return <KapatmaPenceresi v={v} {...p} />;
                    case 'GIZLEME': return <GizlemePenceresi v={v} {...p} />;
                    default: return <BilgiPenceresi v={v} {...p} />;
                }
            }}
        />
    );
}

/** Pencere açılınca sunucudan okunan seçenekler */
function useOkunan<T>(oku: () => Promise<T>, hata: string): T | null {
    const { showToast } = useToast();
    const [veri, setVeri] = useState<T | null>(null);
    const ilk = useRef(oku);
    useEffect(() => { ilk.current().then(setVeri).catch(e => showToast(getUserErrorMessage(e, hata), 'error')); }, [hata, showToast]);
    return veri;
}

function AtamaPenceresi({ v, bekliyor, kapat, calistir }: Pencere) {
    const degisim = v.status !== ETIK_DURUMU.YENI;
    const adaylar = useOkunan<EtikAdayi[]>(() => etikApi.adaylar(v.id), 'İnceleyebilecek kişiler okunamadı.')?.filter(k => k.id !== v.assignee?.id);
    const [a, setA] = useState({ kisiId: '', oncelik: '', gerekce: '', adiGecenler: v.adiGecenler ?? '' });
    const adlar = a.adiGecenler.trim(), adlarAcik = v.islemler.some(i => i.islem === 'BILGI_DUZENLE');
    const eksik = eksikler(!a.kisiId && 'İnceleyecek kişiyi seçin.', degisim ? yazin(a.gerekce, 'Gerekçeyi', 10) : !a.oncelik && 'Öncelik seçin.');
    return (
        <Modal
            isOpen onClose={kapat} title={degisim ? 'İnceleyeni Değiştir' : 'İnceleyecek Kişiyi Seç'} altBaslik={etikAdi(v)} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} loading={bekliyor} disabled={eksik} onSubmit={() => calistir(degisim ? 'ATAMAYI_DEGISTIR' : 'ATA', async () => {
                // Adı geçenler önce yazılır, seçilen kişi onlardan biriyse atama kabul edilmez.
                if (adlarAcik && adlar !== (v.adiGecenler ?? '')) await etikApi.bilgi(v.id, { konu: v.type, oncelik: v.priority, adiGecenler: adlar || undefined });
                await etikApi.ata(v.id, degisim ? { kisiId: a.kisiId, gerekce: a.gerekce.trim() } : { kisiId: a.kisiId, oncelik: a.oncelik });
            })} />}
        >
            <div className="space-y-4">
                {adaylar?.every(k => k.engel) && <Alert variant="warning" title="Bildirimi inceleyebilecek başka kimse yok." description="Etik bildirim inceleme yetkisi, Ayarlar bölümündeki Roller ekranından verilir." />}
                <CustomSelect
                    label="İnceleyecek Kişi" required showSearch placeholder="Kişi seçin" value={a.kisiId} onChange={x => setA({ ...a, kisiId: x as string })}
                    options={(adaylar ?? []).map(k => ({ value: k.id, label: k.displayName, disabled: k.engel, subtitle: [k.title, k.acikIs ? `İncelediği ${k.acikIs} bildirim var` : 'İncelediği bildirim yok'].filter(Boolean).join(' · ') }))}
                />
                {degisim
                    ? <FormTextarea label="Gerekçe" required rows={3} maxLength={4000} helperText="En az 10 karakter" value={a.gerekce} onChange={e => setA({ ...a, gerekce: e.target.value })} />
                    : <CustomSelect label="Öncelik" required placeholder="Öncelik seçin" value={a.oncelik} onChange={x => setA({ ...a, oncelik: x as string })} options={secenekler(RISK_DUZEYLERI)} />}
                {adlarAcik && <FormTextarea label="Bildirimde Adı Geçenler" rows={2} maxLength={1000} helperText="İnceleyecek kişi çıkar çatışması beyanını bu adlara bakarak verir" value={a.adiGecenler} onChange={e => setA({ ...a, adiGecenler: e.target.value })} />}
                <p className="text-sm text-slate-600">{degisim ? 'Yeni inceleyen de çıkar çatışması beyanı verir. İnceleme süresi değişmez.' : 'İnceleme süresini öncelik belirler. Seçtiğiniz kişi bildirimin içeriğini, çıkar çatışması olmadığını beyan ettikten sonra görür.'}</p>
            </div>
        </Modal>
    );
}

function BeyanPenceresi({ v, bekliyor, kapat, calistir, onCatisma }: Pencere & { onCatisma: () => void }) {
    const [b, setB] = useState({ secim: '', aciklama: '' });
    const catisma = b.secim === 'VAR';
    return (
        <Modal
            isOpen onClose={kapat} title="Çıkar Çatışması Beyanı" altBaslik={etikAdi(v)} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} submitText="Beyan Ver" loading={bekliyor} disabled={eksikler(!b.secim && 'Çıkar çatışmanız olup olmadığını seçin.', catisma && yazin(b.aciklama, 'Açıklamayı', 10))} onSubmit={() => calistir('BEYAN_VER', async () => {
                await etikApi.beyan(v.id, { catisma, ...(catisma && { aciklama: b.aciklama.trim() }) });
                if (catisma) onCatisma();
            })} />}
        >
            <div className="space-y-4">
                <MetinBolumu baslik="Bildirimde Adı Geçenler">{v.adiGecenler || 'Yazılmamış. İçeriği okuyunca tanıdığınız biri çıkarsa bildirimi size veren yetkiliye haber verin.'}</MetinBolumu>
                <RadioGroup
                    name="beyan" label="Beyanınız" value={b.secim} onChange={secim => setB({ ...b, secim })}
                    options={[
                        { value: 'YOK', label: 'Çıkar çatışmam yok', description: 'Bildirimde adı geçenlerle akrabalığım, yakın arkadaşlığım, ortaklığım ya da aramızda bir anlaşmazlık yok.' },
                        { value: 'VAR', label: 'Çıkar çatışmam var', description: 'Bildirim başka birine verilir. Siz bu bildirimi bir daha göremezsiniz.' },
                    ]}
                />
                {catisma && <FormTextarea label="Açıklama" required rows={3} maxLength={4000} helperText="En az 10 karakter" value={b.aciklama} onChange={e => setB({ ...b, aciklama: e.target.value })} />}
                {v.adiGecenler && <p className="text-sm text-slate-600">İnceleme sırasında bir çıkar çatışması fark ederseniz bildirimi size veren yetkiliye haber verin.</p>}
            </div>
        </Modal>
    );
}

function SonucPenceresi({ v, bekliyor, kapat, calistir }: Pencere) {
    const disiplinler = useSecenekler('DISIPLIN_ONERISI');
    const bag = useOkunan(() => etikApi.baglanabilir(v.id), 'Denetim ve bulgu listesi okunamadı.');
    const onceki = v.sonuc && v.sonuclar.includes(v.sonuc.ad) ? v.sonuc : null;
    const [s, setS] = useState({ sonuc: onceki?.ad ?? '', ozet: onceki?.ozet ?? '', disiplin: onceki ? onceki.disiplin.oneri ?? 'YOK' : '', aciklama: onceki?.disiplin.aciklama ?? '', denetimler: v.denetimler.map(d => d.id), bulguId: v.bulgu?.id ?? '' });
    const dogru = s.sonuc.includes('Doğrulandı'), onerisiz = s.disiplin === 'YOK';
    const eksik = eksikler(!s.sonuc && 'İnceleme sonucunu seçin.', yazin(s.ozet, 'İnceleme özetini', 50), dogru && !s.disiplin && 'Disiplin önerisini seçin.', dogru && onerisiz && yazin(s.aciklama, 'Öneri yapmama nedenini', 20));
    return (
        <Modal
            isOpen onClose={kapat} title="Sonucu Onaya Sun" altBaslik={etikAdi(v)} size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} submitText="Onaya Sun" loading={bekliyor} disabled={eksik} onSubmit={() => calistir('SONUC_SUN', () => etikApi.sonuc(v.id, {
                sonuc: s.sonuc, ozet: s.ozet.trim(), disiplin: dogru && !onerisiz ? s.disiplin : null, disiplinAciklamasi: (dogru && s.aciklama.trim()) || undefined, denetimler: s.denetimler, bulguId: s.bulguId || null,
            }))} />}
        >
            <div className="space-y-4">
                <CustomSelect label="İnceleme Sonucu" required placeholder="Sonuç seçin" value={s.sonuc} onChange={x => setS({ ...s, sonuc: x as string })} options={secenekler(v.sonuclar)} />
                <FormTextarea label="İnceleme Özeti" required rows={7} maxLength={10000} helperText="Neyi incelediniz, kimlerle görüştünüz, hangi kanıtla bu sonuca vardınız? En az 50 karakter" value={s.ozet} onChange={e => setS({ ...s, ozet: e.target.value })} />
                {dogru && (
                    <>
                        <CustomSelect label="Disiplin Önerisi" required placeholder="Öneri seçin" value={s.disiplin} onChange={x => setS({ ...s, disiplin: x as string })} options={[{ value: 'YOK', label: 'Disiplin önerisi yok' }, ...secimler(disiplinler, s.disiplin === 'YOK' ? null : s.disiplin)]} />
                        <FormTextarea label={onerisiz ? 'Öneri Yapmama Nedeni' : 'Önerinin Açıklaması'} required={onerisiz} rows={3} maxLength={4000} helperText={onerisiz ? 'En az 20 karakter' : 'Kimin için, neden?'} value={s.aciklama} onChange={e => setS({ ...s, aciklama: e.target.value })} />
                    </>
                )}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <CustomSelect label="Bağlı Denetimler" isMulti showSearch placeholder="Varsa seçin" value={s.denetimler} onChange={x => setS({ ...s, denetimler: x as string[] })} options={(bag?.denetimler ?? v.denetimler.map(d => ({ id: d.id, ad: [d.auditCode, d.title].filter(Boolean).join(' ') }))).map(d => ({ value: d.id, label: d.ad }))} />
                    <CustomSelect label="Bağlı Bulgu" showSearch placeholder="Varsa seçin" value={s.bulguId} onChange={x => setS({ ...s, bulguId: x as string })} options={[{ value: '', label: 'Bulgu yok' }, ...(bag?.bulgular ?? []).map(b => ({ value: b.id, label: b.ad }))]} />
                </div>
                <p className="text-sm text-slate-600">Sonucu sizden başka bir yetkili okuyup bildirimi kapatır. Denetim ve bulgu ekranlarında bu bildirimle bağlantı görünmez.</p>
            </div>
        </Modal>
    );
}

function IncelenmemePenceresi({ v, bekliyor, kapat, calistir }: Pencere) {
    const [k, setK] = useState({ neden: '', aciklama: '' });
    return (
        <Modal
            isOpen onClose={kapat} title="İncelemeden Kapat" altBaslik={etikAdi(v)} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} submitText="Onaya Sun" loading={bekliyor} disabled={eksikler(!k.neden && 'Neden seçin.', yazin(k.aciklama, 'Açıklamayı', 20))} onSubmit={() => calistir('INCELEMEDEN_KAPAT', () => etikApi.incelemedenKapat(v.id, { neden: k.neden, aciklama: k.aciklama.trim() }))} />}
        >
            <div className="space-y-4">
                <CustomSelect label="Neden" required placeholder="Neden seçin" value={k.neden} onChange={x => setK({ ...k, neden: x as string })} options={secenekler(v.nedenler)} />
                <FormTextarea label="Açıklama" required rows={4} maxLength={4000} helperText="En az 20 karakter" value={k.aciklama} onChange={e => setK({ ...k, aciklama: e.target.value })} />
                <p className="text-sm text-slate-600">Bildirim, başka bir yetkili onaylayınca kapanır.</p>
            </div>
        </Modal>
    );
}

const INCELENDI = 'Bildiriminizi inceledik ve incelemeyi tamamladık. Gizlilik nedeniyle ayrıntı paylaşamıyoruz. Bildiriminiz için teşekkür ederiz.';
/** İncelenmeden kapanan bildirimin yanıtı. İstenmeyen e-postaya yanıt yazılmaz. */
const YANITLAR: Record<string, string> = {
    'Etik Hattın Konusu Değil': 'Bildiriminizi okuduk. Anlattığınız konu Etik Hat kapsamına girmediği için inceleme başlatmadık. Bildiriminiz için teşekkür ederiz.',
    'Daha Önce Bildirilmiş': 'Bildiriminizi okuduk. Aynı konu daha önce ele alındığı için ayrı bir inceleme başlatmadık. Bildiriminiz için teşekkür ederiz.',
    'İstenmeyen E-posta': '',
};

function KapatmaPenceresi({ v, bekliyor, kapat, calistir }: Pencere) {
    const s = v.sonuc;
    const [yanit, setYanit] = useState(YANITLAR[s?.ad ?? ''] ?? INCELENDI);
    const zorunlu = s?.ad !== 'İstenmeyen E-posta';
    return (
        <Modal
            isOpen onClose={kapat} title="Bildirimi Kapat" altBaslik={etikAdi(v)} size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} submitText="Bildirimi Kapat" loading={bekliyor} disabled={zorunlu && yazin(yanit, 'Bildirim sahibine yanıtı', 20)} onSubmit={() => calistir('KAPAT', () => etikApi.kapat(v.id, yanit.trim() || undefined))} />}
        >
            <div className="space-y-4">
                {s && (
                    <div className="max-h-72 space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <MetinBolumu baslik={s.ad} alt={`${kimNeZaman(s.sunan?.displayName, s.sunulma)} onaya sundu`}>{s.ozet}</MetinBolumu>
                        {(s.disiplin.oneri || s.disiplin.aciklama) && <MetinBolumu baslik={`Disiplin Önerisi: ${s.disiplin.oneri ?? 'Yok'}`}>{s.disiplin.aciklama || 'Açıklama yazılmadı.'}</MetinBolumu>}
                    </div>
                )}
                <FormTextarea
                    label="Bildirim Sahibine Yanıt" required={zorunlu} rows={5} maxLength={2000} value={yanit} onChange={e => setYanit(e.target.value)}
                    helperText={`Yanıtı takip koduyla görür${v.epostasiVar ? ', e-posta adresine de gider' : ''}. Kişi adı ve disiplin bilgisi yazmayın.`}
                />
            </div>
        </Modal>
    );
}

function BilgiPenceresi({ v, bekliyor, kapat, calistir }: Pencere) {
    const konular = useSecenekler('ETIK_KONU');
    const [b, setB] = useState({ konu: v.type, oncelik: v.priority, adiGecenler: v.adiGecenler ?? '', gerekce: '' });
    const degisti = b.oncelik !== v.priority;
    return (
        <Modal
            isOpen onClose={kapat} title="Konu ve Önceliği Düzenle" altBaslik={etikAdi(v)} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} loading={bekliyor} disabled={eksikler(!b.konu && 'Konu seçin.', degisti && yazin(b.gerekce, 'Öncelik değişikliğinin gerekçesini', 10))} onSubmit={() => calistir('BILGI_DUZENLE', () => etikApi.bilgi(v.id, { konu: b.konu, oncelik: b.oncelik, adiGecenler: b.adiGecenler.trim() || undefined, gerekce: b.gerekce.trim() || undefined }))} />}
        >
            <div className="space-y-4">
                <CustomSelect label="Konu" required value={b.konu} onChange={x => setB({ ...b, konu: x as string })} options={secimler(konular, v.type)} />
                <CustomSelect label="Öncelik" required value={b.oncelik} onChange={x => setB({ ...b, oncelik: x as string })} options={secenekler(RISK_DUZEYLERI)} />
                {degisti && <FormTextarea label="Öncelik Değişikliğinin Gerekçesi" required rows={3} maxLength={4000} helperText="İnceleme süresi yeni önceliğe göre değişir. En az 10 karakter" value={b.gerekce} onChange={e => setB({ ...b, gerekce: e.target.value })} />}
                <FormTextarea label="Bildirimde Adı Geçenler" rows={2} maxLength={1000} helperText="Adı geçen kişi etik yetkilisiyse bildirimi göremez" value={b.adiGecenler} onChange={e => setB({ ...b, adiGecenler: e.target.value })} />
            </div>
        </Modal>
    );
}

function GizlemePenceresi({ v, bekliyor, kapat, calistir }: Pencere) {
    const yetkililer = useOkunan<(EtikKisisi & { gizli: boolean })[]>(() => etikApi.yetkililer(v.id), 'Etik yetkilileri okunamadı.');
    const [secilen, setSecilen] = useState<string[] | null>(null);
    const [gerekce, setGerekce] = useState('');
    const gizli = (yetkililer ?? []).filter(k => k.gizli).map(k => k.id), kisiler = secilen ?? gizli;
    const ayni = gizli.length === kisiler.length && gizli.every(k => kisiler.includes(k));
    return (
        <Modal
            isOpen onClose={kapat} title="Göremeyecek Kişileri Seç" altBaslik={etikAdi(v)} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} loading={bekliyor} disabled={eksikler(ayni && DEGISIKLIK_YOK, yazin(gerekce, 'Gerekçeyi', 10))} onSubmit={() => calistir('GIZLE', () => etikApi.gizle(v.id, { kisiler, gerekce: gerekce.trim() }))} />}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">Bildirimde adı geçen etik yetkilileri kendiliğinden seçilir. Tarif edilen ya da çıkar çatışması olan kişileri siz ekleyin. Aynı adı taşıyan başka biri seçilmişse listeden çıkarın.</p>
                <CustomSelect label="Göremeyecek Kişiler" isMulti showSearch placeholder="Kişi seçin" value={kisiler} onChange={x => setSecilen(x as string[])} options={(yetkililer ?? []).map(k => ({ value: k.id, label: k.displayName, subtitle: k.title ?? undefined }))} />
                <FormTextarea label="Gerekçe" required rows={3} maxLength={4000} helperText="En az 10 karakter" value={gerekce} onChange={e => setGerekce(e.target.value)} />
            </div>
        </Modal>
    );
}

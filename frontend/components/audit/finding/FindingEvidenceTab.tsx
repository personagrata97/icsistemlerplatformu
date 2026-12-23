'use client';

import React, { useState, useEffect } from 'react';
import { FileCheck, Link, ListChecks, Plus, ShieldCheck } from 'lucide-react';
import KanitListesi from '@/components/audit/finding/KanitListesi';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import { FileUpload } from '@/components/ui/FileUpload';
import FormTextarea from '@/components/ui/FormTextarea';
import CustomSelect from '@/components/ui/CustomSelect';
import Modal from '@/components/ui/Modal';
import SectionCard from '@/components/ui/SectionCard';
import SectionHeader from '@/components/ui/SectionHeader';
import LoadingState from '@/components/ui/LoadingState';
import { auditApi } from '@/lib/audit-api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';

interface FindingEvidenceTabProps {
    findingId: string;
}

export default function FindingEvidenceTab({ findingId }: FindingEvidenceTabProps) {
    const { yetkili } = useAuth();
    const { showToast } = useToast();
    const ekleyebilir = yetkili('AUDIT:EDIT');

    const [loading, setLoading] = useState(true);
    const [chainData, setChainData] = useState<any | null>(null);
    const [docReferences, setDocReferences] = useState<any[]>([]);
    const [companyDocs, setCompanyDocs] = useState<any[]>([]);

    // Modals
    const [showAddModal, setShowAddModal] = useState(false);
    const [showLinkDocModal, setShowLinkDocModal] = useState(false);

    // Form States
    const [dosya, setDosya] = useState<File | null>(null);
    const [ad, setAd] = useState('');
    const [aciklama, setAciklama] = useState('');
    const [kanitTuru, setKanitTuru] = useState('Belge');
    const [eldeEdilmeYontemi, setEldeEdilmeYontemi] = useState('');
    const [kaynagi, setKaynagi] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Link Doc Form
    const [selectedDocId, setSelectedDocId] = useState('');
    const [docAtifAciklama, setDocAtifAciklama] = useState('');

    useEffect(() => {
        if (findingId) {
            loadEvidences();
        }
    }, [findingId]);

    const loadEvidences = async () => {
        setLoading(true);
        try {
            const [chain, refs, docs] = await Promise.all([
                auditApi.getEvidenceChain(findingId),
                auditApi.getDocumentReferences('BULGU', findingId),
                auditApi.getCompanyDocuments()
            ]);
            setChainData(chain);
            setDocReferences(Array.isArray(refs) ? refs : []);
            setCompanyDocs(Array.isArray(docs) ? docs : []);
        } catch (error) {
            console.error('Failed to load evidence data:', error);
            showToast(getUserErrorMessage(error, 'Kanıt verileri yüklenirken hata oluştu.'), 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleAttachEvidence = async () => {
        if (!dosya) return;

        setIsSubmitting(true);
        try {
            await auditApi.uploadFindingEvidence(findingId, dosya, {
                ad: ad.trim() || dosya.name,
                aciklama: aciklama.trim(),
                kanitTuru,
                eldeEdilmeYontemi: eldeEdilmeYontemi.trim(),
                kaynagi: kaynagi.trim()
            });

            showToast('Kanıt eklendi.', 'success');
            setShowAddModal(false);
            resetAddForm();
            loadEvidences();
        } catch (error: any) {
            showToast(getUserErrorMessage(error, 'Kanıt eklenemedi.'), 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleLinkDoc = async () => {
        if (!selectedDocId) {
            showToast('Lütfen bir şirket dokümanı seçiniz.', 'warning');
            return;
        }

        setIsSubmitting(true);
        try {
            await auditApi.linkDocumentToEntity({
                dokumanId: selectedDocId,
                kaynakTuru: 'BULGU',
                kaynakId: findingId,
                aciklama: docAtifAciklama.trim()
            });
            showToast('Şirket dokümanı atıf kaydı eklendi.', 'success');
            setShowLinkDocModal(false);
            setSelectedDocId('');
            setDocAtifAciklama('');
            loadEvidences();
        } catch (error: any) {
            showToast(getUserErrorMessage(error, 'Atıf eklenemedi.'), 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const resetAddForm = () => {
        setDosya(null);
        setAd('');
        setAciklama('');
        setKanitTuru('Belge');
        setEldeEdilmeYontemi('');
        setKaynagi('');
    };

    if (loading) {
        return (
            <LoadingState message="Kanıtlar yükleniyor..." />
        );
    }

    const directEvidences = chainData?.directEvidences || [];
    const actionEvidences = chainData?.actionEvidences || [];
    const programStepEvidences = chainData?.programStepEvidences || [];

    return (
        <div className="space-y-6">
            {/* Header & Actions */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                <SectionHeader
                    title="Kanıtlar ve Mevzuat"
                    subtitle="Bulguyu destekleyen kanıtlar ve ilgili şirket içi dokümanlar"
                    icon={FileCheck}
                    rightContent={
                        <div className="flex items-center gap-2">
                            {ekleyebilir && (
                                <Button variant="secondary" size="sm" onClick={() => setShowLinkDocModal(true)} leftIcon={<Link size={14} />}>
                                    Doküman Atfı Ekle
                                </Button>
                            )}
                            {ekleyebilir && (
                                <Button variant="primary" size="sm" onClick={() => setShowAddModal(true)} leftIcon={<Plus size={14} />}>
                                    Kanıt Ekle
                                </Button>
                            )}
                        </div>
                    }
                />
            </div>

            {/* Linked Company Documents */}
            {docReferences.length > 0 && (
                <div className="bg-gradient-to-r from-slate-50 to-blue-50/30 rounded-xl border border-slate-200 p-4 space-y-3">
                    <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Link size={14} className="text-blue-600" />
                        İlgili Şirket İçi Dokümanlar ({docReferences.length})
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {docReferences.map(ref => (
                            <div key={ref.id} className="p-3 bg-white rounded-lg border border-slate-200 flex items-start justify-between shadow-xs">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                                            {ref.dokuman?.kod || '-'}
                                        </span>
                                        <span className="font-semibold text-xs text-slate-800">
                                            {ref.dokuman?.ad} (v{ref.dokuman?.versiyon})
                                        </span>
                                    </div>
                                    {ref.aciklama && (
                                        <p className="text-xs text-slate-600 italic">Madde/İhlal: {ref.aciklama}</p>
                                    )}
                                </div>
                                <span className="text-[10px] font-medium text-slate-400">
                                    {ref.dokuman?.tur}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <SectionCard title={`Bulgu Kanıtları (${directEvidences.length})`} icon={<ShieldCheck />}>
                <KanitListesi kanitlar={directEvidences} bosMetin="Bu bulguya henüz kanıt eklenmedi." onDegisti={loadEvidences} />
            </SectionCard>
            {actionEvidences.length > 0 && (
                <SectionCard title={`Aksiyon Belgeleri (${actionEvidences.length})`} subtitle="Birimin aksiyonları için eklediği belgeler" icon={<ListChecks />}>
                    <KanitListesi kanitlar={actionEvidences} bosMetin="" onDegisti={loadEvidences} />
                </SectionCard>
            )}
            {programStepEvidences.length > 0 && (
                <SectionCard title={`Denetim Programı Kanıtları (${programStepEvidences.length})`} subtitle="Aynı denetimin program adımlarına eklenen kanıtlar" icon={<FileCheck />}>
                    <KanitListesi kanitlar={programStepEvidences} bosMetin="" onDegisti={loadEvidences} />
                </SectionCard>
            )}

            {/* Add Evidence Modal */}
            <Modal
                isOpen={showAddModal}
                onClose={() => setShowAddModal(false)}
                title="Yeni Kanıt"
                size="md"
                footer={
                    <div className="flex justify-end gap-3 w-full">
                        <Button variant="secondary" onClick={() => setShowAddModal(false)}>
                            İptal
                        </Button>
                        <Button variant="primary" onClick={handleAttachEvidence} disabled={isSubmitting || !dosya}>
                            {isSubmitting ? 'Kaydediliyor...' : 'Kanıtı Kaydet'}
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <FileUpload
                        label="Dosya *"
                        description="PDF, Word, Excel, görsel, metin ya da ZIP; en fazla 10 MB"
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.zip"
                        multiple={false}
                        onFileSelect={(files) => setDosya(files?.[0] || null)}
                    />
                    <div>
                        <FormInput label="Kanıt Adı" helperText="Boş bırakılırsa dosya adı kullanılır"
                            type="text"
                            value={ad}
                            onChange={e => setAd(e.target.value)}
                            placeholder="Örn: 2026 2. Çeyrek Tahsisat ve Teslimat Komitesi Karar Tutanağı"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <CustomSelect label="Kanıt Türü"
                                value={kanitTuru}
                                onChange={val => setKanitTuru(val as string)}
                                options={[
                                    { value: 'Belge', label: 'Belge / Doküman' },
                                    { value: 'Ekran Görüntüsü', label: 'Ekran Görüntüsü' },
                                    { value: 'Sistem Çıktısı', label: 'Sistem Çıktısı / Log' },
                                    { value: 'Mülakat Notu', label: 'Mülakat / İfade Notu' },
                                    { value: 'Fotoğraf', label: 'Fotoğraf' },
                                    { value: 'Video', label: 'Video Kaydı' }
                                ]}
                            />
                        </div>
                        <div>
                            <FormInput label="Kanıtın Kaynağı (Birim/Kişi)"
                                type="text"
                                value={kaynagi}
                                onChange={e => setKaynagi(e.target.value)}
                                placeholder="Örn: Tahsisat ve Teslimat Operasyon Müdürlüğü"
                            />
                        </div>
                    </div>

                    <div>
                        <FormInput label="Elde Edilme Yöntemi"
                            type="text"
                            value={eldeEdilmeYontemi}
                            onChange={e => setEldeEdilmeYontemi(e.target.value)}
                            placeholder="Örn: Yerinde İnceleme / Sistem Sorgusu"
                        />
                    </div>

                    <div>
                        <FormTextarea label="Açıklama / Detay"
                            rows={3}
                            value={aciklama}
                            onChange={e => setAciklama(e.target.value)}
                            placeholder="Kanıtın bulguyu nasıl desteklediğine dair notlar..."
                        />
                    </div>
                </div>
            </Modal>

            {/* Link Company Document Modal */}
            <Modal
                isOpen={showLinkDocModal}
                onClose={() => setShowLinkDocModal(false)}
                title="Şirket Dokümanı ve Mevzuat Atfı Ekle"
                size="md"
                footer={
                    <div className="flex justify-end gap-3 w-full">
                        <Button variant="secondary" onClick={() => setShowLinkDocModal(false)}>
                            İptal
                        </Button>
                        <Button variant="primary" onClick={handleLinkDoc} disabled={isSubmitting}>
                            {isSubmitting ? 'Ekleniyor...' : 'Atıf Ekle'}
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <div>
                        <CustomSelect label="İlgili Şirket Dokümanı"
                            value={selectedDocId}
                            onChange={val => setSelectedDocId(val as string)}
                            options={companyDocs.map(d => ({
                                value: d.id,
                                label: `${d.kod} - ${d.ad} (v${d.versiyon})`
                            }))}
                            placeholder="Şirket içi mevzuat veya doküman seçiniz..."
                        />
                    </div>

                    <div>
                        <FormInput label="Atıf Yapılan Madde / İhlal Notu"
                            type="text"
                            value={docAtifAciklama}
                            onChange={e => setDocAtifAciklama(e.target.value)}
                            placeholder="Örn: Madde 14/B - Tahsisat Komitesi Onay Limiti İhlali"
                        />
                    </div>
                </div>
            </Modal>
        </div>
    );
}

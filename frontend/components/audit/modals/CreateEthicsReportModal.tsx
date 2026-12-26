import React, { useState } from 'react';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import KopyalaDugmesi from '@/components/ui/KopyalaDugmesi';
import CustomSelect from '@/components/ui/CustomSelect';
import { secimler, useSecenekler } from '@/lib/listeler-api';
import { Check, AlertCircle } from 'lucide-react';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';

interface CreateEthicsReportModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (data: any, files: File[]) => Promise<{ trackingCode?: string }>;
}

export default function CreateEthicsReportModal({
    isOpen,
    onClose,
    onSave
}: CreateEthicsReportModalProps) {
    const konular = useSecenekler('ETIK_KONU');
    const [loading, setLoading] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [successData, setSuccessData] = useState<{ trackingCode?: string } | null>(null);
    const [formData, setFormData] = useState({
        type: '',
        source: '',
        priority: 'Orta' as const,
        description: '',
        name: '',
        email: '',
        phone: '',
    });

    const handleClose = () => {
        setFormData({
            type: '',
            source: '',
            priority: 'Orta' as const,
            description: '',
            name: '',
            email: '',
            phone: '',
        });
        setSelectedFiles([]);
        setSuccessData(null);
        onClose();
    };

    const handleSave = async () => {
        if (!formData.description) return;
        try {
            setLoading(true);
            const result = await onSave(formData, selectedFiles);
            if (result && result.trackingCode) {
                setSuccessData(result);
            } else {
                handleClose();
            }
        } catch (error) {
            console.error('Save error', error);
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <Modal
            isOpen={isOpen}
            onClose={handleClose}
            title={successData ? 'Bildirim Kaydedildi' : 'Yeni Bildirim'}
            size="lg"
            footer={successData
                ? <ModalFooter onCancel={handleClose} />
                : <ModalFooter onCancel={handleClose} submitText="Kaydet" onSubmit={handleSave} loading={loading} disabled={!formData.type || !formData.description.trim() || !formData.source} />
            }
        >
            {successData ? (
                <div className="py-8 flex flex-col items-center text-center space-y-6">
                    <div className="w-20 h-20 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center">
                        <Check size={40} />
                    </div>
                    <div className="space-y-2">
                        <h3 className="text-xl font-bold text-slate-900">Bildirim Sisteme Kaydedildi</h3>
                        <p className="text-slate-500 max-w-sm">
                            Bildirim sahibi sürecini aşağıdaki takip koduyla izleyebilir.
                        </p>
                    </div>
                    <div className="p-4 bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl w-full max-w-xs transition-all hover:border-primary/30">
                        <span className="text-xs text-slate-400 font-bold uppercase tracking-widest block mb-1">Takip Kodu</span>
                        <span className="text-2xl tabular-nums font-black text-primary tracking-wider">{successData.trackingCode}</span>
                        <div className="mt-2">{successData.trackingCode && <KopyalaDugmesi yazili deger={successData.trackingCode} ad="Takip kodu" />}</div>
                    </div>
                    <p className="text-xs text-amber-600 font-medium bg-amber-50 p-3 rounded-xl border border-amber-100 flex gap-2 items-center">
                        <AlertCircle size={14} />
                        Kodu şimdi bildirim sahibine iletin. Bu pencere kapanınca bir daha gösterilmez.
                    </p>
                </div>
            ) : (
                <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <CustomSelect
                            label="Konu" required placeholder="Konu seçin"
                            value={formData.type}
                            onChange={(v) => setFormData({ ...formData, type: v as string })}
                            options={secimler(konular)}
                        />
                        <div className="grid grid-cols-2 gap-3">
                            <CustomSelect
                                label="Geliş Yolu" required placeholder="Seçin"
                                value={formData.source}
                                onChange={(val) => setFormData({ ...formData, source: val as string })}
                                options={[
                                    { value: 'E-posta', label: 'E-posta' },
                                    { value: 'Telefon', label: 'Telefon' },
                                    { value: 'Yüz Yüze', label: 'Yüz Yüze' },
                                    { value: 'Dilekçe', label: 'Dilekçe' }
                                ]}
                            />
                            <CustomSelect
                                label="Öncelik"
                                value={formData.priority}
                                onChange={(v) => setFormData({ ...formData, priority: v as any })}
                                options={[
                                    { value: 'Düşük', label: 'Düşük' },
                                    { value: 'Orta', label: 'Orta' },
                                    { value: 'Yüksek', label: 'Yüksek' },
                                    { value: 'Kritik', label: 'Kritik' }
                                ]}
                            />
                        </div>
                    </div>

                    <FormInput label="Bildiren Kişi" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Boş bırakılırsa isimsiz kaydedilir" />
                    {formData.name.trim() && (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <FormInput label="E-posta" type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
                            <FormInput label="Telefon" type="tel" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
                        </div>
                    )}

                    <FormTextarea
                        label="Bildirimin İçeriği"
                        required
                        rows={4}
                        value={formData.description}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    />

                    <FileUpload label="Ekler"
                            onFileSelect={(files) => setSelectedFiles(Array.from(files || []))}
                            maxSizeMB={5}
                            accept=".pdf,.doc,.docx,.jpg,.png,.jpeg,.xlsx"
                        />
                </div>
            )}
        </Modal>
    );
}

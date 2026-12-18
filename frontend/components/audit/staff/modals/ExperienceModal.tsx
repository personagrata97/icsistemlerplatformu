import React from 'react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import Checkbox from '@/components/ui/Checkbox';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Tooltip from '@/components/ui/Tooltip';
import { AlertCircle } from 'lucide-react';
import FormField from '@/components/ui/FormField';
import { organizationApi } from '@/lib/organization-api';

interface ExperienceForm {
    companyName: string;
    department: string;
    position: string;
    startDate: string;
    endDate: string;
    isCurrent: boolean;
    description: string;
    careerPaths: string;
}

interface ExperienceModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (e: React.FormEvent) => void;
    experienceForm: ExperienceForm;
    setExperienceForm: (form: ExperienceForm) => void;
    isEditing: boolean;
    loading: boolean;
    selectedParentExp: string;
    setSelectedParentExp: (val: string) => void;
}

export default function ExperienceModal({
    isOpen,
    onClose,
    onSave,
    experienceForm,
    setExperienceForm,
    isEditing,
    loading,
    selectedParentExp,
    setSelectedParentExp
}: ExperienceModalProps) {
    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isEditing ? "Deneyim Düzenle" : "Deneyim Ekle"}
            size="md"
            footer={(
                <div className="flex justify-end gap-3 w-full">
                    <Button variant="secondary" onClick={onClose} disabled={loading}>İptal</Button>
                    <Button type="submit" form="experience-form" disabled={loading} isLoading={loading}>Kaydet</Button>
                </div>
            )}
        >
            <form id="experience-form" onSubmit={onSave} className="space-y-4">
                <FormInput
                    label="Şirket/Kurum"
                    type="text"
                    value={experienceForm.companyName}
                    onChange={e => setExperienceForm({ ...experienceForm, companyName: e.target.value })}
                    required={true}
                    placeholder="Örn: X Bankası AŞ, Y Bağımsız Denetim"
                />
                <FormField label="Departman / Birim">
                    <div className="space-y-3">
                        <CustomSelect
                            value={experienceForm.department}
                            onChange={val => setExperienceForm({ ...experienceForm, department: val as string })}
                            options={[{ value: 'Teftiş Kurulu Müdürlüğü', label: 'Teftiş Kurulu Müdürlüğü' }, { value: 'İç Kontrol ve Uyum Müdürlüğü', label: 'İç Kontrol ve Uyum Müdürlüğü' }, { value: 'Risk Yönetimi Müdürlüğü', label: 'Risk Yönetimi Müdürlüğü' }, { value: 'Mali İşler Direktörlüğü', label: 'Mali İşler Direktörlüğü' }, { value: 'Operasyon Direktörlüğü', label: 'Operasyon Direktörlüğü' }, { value: 'Bilgi Teknolojileri Müdürlüğü', label: 'Bilgi Teknolojileri Müdürlüğü' }]}
                            placeholder="Birim seçiniz..."
                        />
                        <FormInput
                            type="text"
                            value={experienceForm.department}
                            onChange={e => setExperienceForm({ ...experienceForm, department: e.target.value })}
                            placeholder="Veya elle giriniz..."
                        />
                    </div>
                </FormField>
                <FormInput
                    label="Pozisyon"
                    type="text"
                    value={experienceForm.position}
                    onChange={e => setExperienceForm({ ...experienceForm, position: e.target.value })}
                    required={true}
                    placeholder="Örn: Kıdemli Müfettiş, Müfettiş Yardımcısı"
                />
                <div className="grid grid-cols-2 gap-4">
                    <FormField label="Başlangıç">
                        <DatePicker 
                            value={experienceForm.startDate} 
                            onChange={(val) => setExperienceForm({ ...experienceForm, startDate: val })} 
                            required={true} 
                        />
                    </FormField>
                    <FormField label="Bitiş">
                        <DatePicker 
                            value={experienceForm.endDate} 
                            onChange={(val) => setExperienceForm({ ...experienceForm, endDate: val })} 
                            disabled={experienceForm.isCurrent} 
                        />
                        <div className="mt-1">
                            <Checkbox
                                id="isCurrentExp"
                                checked={experienceForm.isCurrent}
                                onChange={checked => setExperienceForm({ ...experienceForm, isCurrent: checked })}
                                label="Devam Ediyor"
                            />
                        </div>
                    </FormField>
                </div>
                <FormField label="Kariyer Detayları (Ünvan & Yıllar)">
                    <div className="flex items-center gap-1.5 mb-1.5 text-xs text-slate-500 font-medium bg-slate-50 p-2 rounded border border-slate-100">
                        <AlertCircle size={14} className="text-indigo-500 shrink-0" />
                        Şirket içi ünvan değişikliklerini ve tarihlerini buraya yazabilirsiniz.
                    </div>
                    <FormTextarea 
                        className="min-h-[60px]" 
                        value={experienceForm.careerPaths} 
                        onChange={e => setExperienceForm({ ...experienceForm, careerPaths: e.target.value })} 
                        placeholder="Örn: 2020-2022: Uzman Yardımcısı, 2022-2024: Uzman (Her satıra bir ünvan)" 
                    />
                </FormField>

                <FormTextarea
                    label="Açıklama / Başarılar"
                    className="min-h-[100px]" 
                    value={experienceForm.description} 
                    onChange={e => setExperienceForm({ ...experienceForm, description: e.target.value })} 
                />
            </form>
        </Modal>
    );
}

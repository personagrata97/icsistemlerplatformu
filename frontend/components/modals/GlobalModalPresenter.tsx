'use client';

import React from 'react';
import { useModal } from '../../context/ModalContext';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';

export const GlobalModalPresenter = () => {
  const { modalState, hideModal } = useModal();
  const [isConfirming, setIsConfirming] = React.useState(false);

  if (!modalState.isOpen) return null;

  const handleConfirm = async () => {
    if (isConfirming) return;
    setIsConfirming(true);
    try {
      if (modalState.onConfirm) {
        await modalState.onConfirm();
      }
      hideModal();
    } catch (err) {
      console.error('Global modal confirm error:', err);
    } finally {
      setIsConfirming(false);
    }
  };

  const handleCancel = () => {
    if (isConfirming) return;
    if (modalState.onCancel) {
      modalState.onCancel();
    }
    hideModal();
  };

  if (modalState.type === 'CUSTOM') {
    return (
      <Modal
        isOpen={modalState.isOpen}
        onClose={handleCancel}
        title={modalState.title || ''}
        hideCloseButton={!modalState.title}
        size="lg"
      >
        {modalState.content}
      </Modal>
    );
  }

  return (
    <Modal
      isOpen={modalState.isOpen}
      onClose={handleCancel}
      title={modalState.title || 'Bilgilendirme'}
      size="sm"
      footer={
        <ModalFooter
          onCancel={handleCancel}
          cancelText={modalState.cancelText || 'İptal'}
          hideCancel={modalState.type === 'INFO'}
          onSubmit={handleConfirm}
          submitText={modalState.confirmText || 'Onayla'}
          submitVariant={modalState.type === 'INFO' ? 'primary' : 'danger'}
          loading={isConfirming}
        />
      }
    >
      <div className="text-slate-600 text-sm leading-relaxed">
        {modalState.content}
      </div>
    </Modal>
  );
};

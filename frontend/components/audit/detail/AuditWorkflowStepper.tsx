'use client';

import React from 'react';
import WorkflowStepper from '@/components/ui/WorkflowStepper';

interface AuditWorkflowStepperProps {
    workflowSteps: string[];
    currentStatus: string;
}

const AuditWorkflowStepper: React.FC<AuditWorkflowStepperProps> = ({
    workflowSteps,
    currentStatus
}) => {
    const currentStepIndex = workflowSteps.indexOf(currentStatus || 'Taslak');
    const mappedSteps = workflowSteps.map((step) =>
        step === 'CAE Onayı Bekliyor' ? 'Müdür Onayı Bekliyor' : step
    );

    return (
        <WorkflowStepper
            variant="line"
            steps={mappedSteps}
            currentIndex={currentStepIndex}
            className="mb-8 px-3"
        />
    );
};

export default AuditWorkflowStepper;

# Uç ve yetki listesi

Bu liste koddan üretilir, elle düzenlenmez. Yetkilerin adları ve hazır roller `backend/src/auth/permission-catalog.ts` dosyasındadır.

| Uç | Gereken yetki | Birim kullanıcısına açık |
|---|---|---|
| DELETE /admin/roles/:id | ADMIN:ROLE_MANAGE |  |
| DELETE /audit/:auditId/communications/:id | AUDIT:EDIT |  |
| DELETE /audit/:auditId/meetings/:id | AUDIT:EDIT |  |
| DELETE /audit/audits/:auditId/team/:memberId | AUDIT:EDIT |  |
| DELETE /audit/audits/:id | AUDIT:DELETE |  |
| DELETE /audit/conciliations/:id | AUDIT:EDIT |  |
| DELETE /audit/controls/:id | AUDIT:UNIVERSE_MANAGE |  |
| DELETE /audit/educations/:id | AUDIT:STAFF_MANAGE |  |
| DELETE /audit/findings/:id | AUDIT:DELETE |  |
| DELETE /audit/independence/:id | AUDIT:EDIT |  |
| DELETE /audit/meetings/:meetingId | AUDIT:EDIT |  |
| DELETE /audit/multi-year-plans/:id | AUDIT:PLAN_MANAGE |  |
| DELETE /audit/multi-year-plans/items/:itemId | AUDIT:PLAN_MANAGE |  |
| DELETE /audit/plans/:id | AUDIT:PLAN_MANAGE |  |
| DELETE /audit/processes/:id | AUDIT:UNIVERSE_MANAGE |  |
| DELETE /audit/quality/actions/:id | AUDIT:QUALITY_MANAGE |  |
| DELETE /audit/quality/assessments/:id | AUDIT:QUALITY_MANAGE |  |
| DELETE /audit/quality/metrics/:id | AUDIT:QUALITY_MANAGE |  |
| DELETE /audit/reports/:id | AUDIT:DELETE_APPROVE |  |
| DELETE /audit/risks/:id | AUDIT:UNIVERSE_MANAGE |  |
| DELETE /audit/sampling/:id | AUDIT:EDIT |  |
| DELETE /audit/staff/:id | AUDIT:STAFF_MANAGE |  |
| DELETE /audit/staff/education/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| DELETE /audit/staff/experience/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| DELETE /audit/staff/leave/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| DELETE /audit/staff/promotion/:id | AUDIT:STAFF_MANAGE |  |
| DELETE /audit/staff/training/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| DELETE /audit/tests/:id | AUDIT:EDIT |  |
| DELETE /audit/timesheets/:id | AUDIT:EDIT |  |
| DELETE /audit/trash/audits/:id/permanent | AUDIT:DELETE_APPROVE |  |
| DELETE /audit/trash/empty | AUDIT:DELETE_APPROVE |  |
| DELETE /audit/trash/findings/:id/permanent | AUDIT:DELETE_APPROVE |  |
| DELETE /audit/units/:id | AUDIT:UNIVERSE_MANAGE |  |
| DELETE /audit/workpaper-templates/:id | AUDIT:QUALITY_MANAGE |  |
| DELETE /audit/workpapers/:id | AUDIT:EDIT |  |
| DELETE /control/trash/:entityType/:id/permanent | CONTROL:DELETE |  |
| DELETE /control/trash/empty | CONTROL:DELETE |  |
| DELETE /documents/:id | DOCUMENT:DELETE |  |
| DELETE /organization/:id | ADMIN:ORG_MANAGE |  |
| DELETE /organization/titles/:id | ADMIN:ORG_MANAGE |  |
| DELETE /profile/me/certificates/:id | Oturum yeterli | Evet |
| DELETE /profile/me/education/:id | Oturum yeterli | Evet |
| DELETE /profile/me/experiences/:id | Oturum yeterli | Evet |
| DELETE /profile/me/leaves/:id | Oturum yeterli | Evet |
| DELETE /profile/me/timesheets/:id | Oturum yeterli | Evet |
| DELETE /profile/me/trainings/:id | Oturum yeterli | Evet |
| DELETE /risk/liquidity-positions/:id | RISK:DATA_UPLOAD |  |
| DELETE /risk/trash/:entityType/:id/permanent | RISK:DELETE |  |
| DELETE /risk/trash/empty | RISK:DELETE |  |
| GET /admin/permissions | ADMIN:ROLE_MANAGE |  |
| GET /admin/roles | ADMIN:ROLE_MANAGE veya ADMIN:USER_MANAGE |  |
| GET /admin/roles/deleted | ADMIN:ROLE_MANAGE |  |
| GET /admin/users | ADMIN:USER_MANAGE |  |
| GET /alerts | RISK:VIEW |  |
| GET /alerts/actions | RISK:VIEW |  |
| GET /alerts/open | RISK:VIEW |  |
| GET /audit/:auditId/communications | AUDIT:VIEW |  |
| GET /audit/:auditId/communications/:id | AUDIT:VIEW |  |
| GET /audit/:auditId/meetings | AUDIT:VIEW |  |
| GET /audit/:id/meetings | AUDIT:VIEW |  |
| GET /audit/audit-extensions | AUDIT:VIEW |  |
| GET /audit/audits | AUDIT:VIEW veya AUDIT:UNIT_RESPOND | Evet |
| GET /audit/audits/:auditId/program | AUDIT:VIEW |  |
| GET /audit/audits/:auditId/team | AUDIT:VIEW |  |
| GET /audit/audits/:auditId/tests | AUDIT:VIEW |  |
| GET /audit/audits/:id | AUDIT:VIEW |  |
| GET /audit/audits/:id/history | AUDIT:VIEW |  |
| GET /audit/audits/:id/workpapers/:filename | AUDIT:VIEW |  |
| GET /audit/combined-assurance/signals | AUDIT:VIEW |  |
| GET /audit/company-documents | DOCUMENT:VIEW |  |
| GET /audit/company-documents/:id | DOCUMENT:VIEW |  |
| GET /audit/company-documents/:id/download | DOCUMENT:VIEW |  |
| GET /audit/company-documents/by-unit | DOCUMENT:VIEW |  |
| GET /audit/company-documents/expiring | DOCUMENT:VIEW |  |
| GET /audit/company-documents/references | DOCUMENT:VIEW |  |
| GET /audit/conciliation | AUDIT:VIEW |  |
| GET /audit/conciliation/finding/:findingId | AUDIT:VIEW |  |
| GET /audit/conciliations | AUDIT:VIEW |  |
| GET /audit/controls | AUDIT:VIEW |  |
| GET /audit/educations | AUDIT:VIEW |  |
| GET /audit/ethics | ETHICS:VIEW_ALL veya ETHICS:VIEW_ASSIGNED |  |
| GET /audit/ethics/:id/history | ETHICS:VIEW_ALL veya ETHICS:VIEW_ASSIGNED |  |
| GET /audit/ethics/query/:code | Herkese açık |  |
| GET /audit/ethics/stats | ETHICS:VIEW_ALL |  |
| GET /audit/evidence/chain/:bulguId | AUDIT:VIEW |  |
| GET /audit/evidence/entity | AUDIT:VIEW |  |
| GET /audit/executive/stats | AUDIT:VIEW |  |
| GET /audit/extension-requests | AUDIT:VIEW |  |
| GET /audit/findings | AUDIT:VIEW |  |
| GET /audit/findings/:findingId/conciliation-messages | AUDIT:VIEW |  |
| GET /audit/findings/:id | AUDIT:VIEW |  |
| GET /audit/findings/:id/evidence/:filename | AUDIT:VIEW |  |
| GET /audit/findings/:id/fast-track-details | Herkese açık |  |
| GET /audit/findings/:id/fast-track-download/:filename | Herkese açık |  |
| GET /audit/findings/check-repeat | AUDIT:VIEW |  |
| GET /audit/follow-up | AUDIT:VIEW |  |
| GET /audit/follow-up/finding/:findingId | AUDIT:VIEW |  |
| GET /audit/follow-ups | AUDIT:VIEW |  |
| GET /audit/independence | AUDIT:INDEPENDENCE_REVIEW |  |
| GET /audit/independence/:id | AUDIT:VIEW |  |
| GET /audit/independence/my | AUDIT:VIEW |  |
| GET /audit/independence/my/status | AUDIT:VIEW |  |
| GET /audit/independence/pending | AUDIT:INDEPENDENCE_REVIEW |  |
| GET /audit/independence/stats | AUDIT:INDEPENDENCE_REVIEW |  |
| GET /audit/kvkk/data-subject-requests | ADMIN:PARAM_EDIT |  |
| GET /audit/kvkk/data-subject-requests/stats | ADMIN:PARAM_EDIT |  |
| GET /audit/kvkk/retention-policies | ADMIN:PARAM_EDIT |  |
| GET /audit/logs | AUDIT:LOG_VIEW |  |
| GET /audit/logs/verify-integrity | AUDIT:LOG_VIEW veya CONTROL:LOG_VIEW veya RISK:LOG_VIEW veya SANCTION:LOG_VIEW veya ADMIN:LOG_VIEW |  |
| GET /audit/multi-year-plans | AUDIT:VIEW |  |
| GET /audit/multi-year-plans/:id | AUDIT:VIEW |  |
| GET /audit/multi-year-plans/download/:filename | AUDIT:EXPORT |  |
| GET /audit/notes/:type/:targetId | AUDIT:VIEW |  |
| GET /audit/plans | AUDIT:VIEW |  |
| GET /audit/plans/:id | AUDIT:VIEW |  |
| GET /audit/plans/:id/document/:filename | AUDIT:VIEW |  |
| GET /audit/processes/:processId/risks | AUDIT:VIEW |  |
| GET /audit/quality/actions | AUDIT:VIEW |  |
| GET /audit/quality/actions/:id | AUDIT:VIEW |  |
| GET /audit/quality/annual-assurance | AUDIT:VIEW |  |
| GET /audit/quality/assessments | AUDIT:VIEW |  |
| GET /audit/quality/assessments/:id | AUDIT:VIEW |  |
| GET /audit/quality/auto-metrics | AUDIT:QUALITY_MANAGE |  |
| GET /audit/quality/checklist-templates | AUDIT:VIEW |  |
| GET /audit/quality/metrics | AUDIT:VIEW |  |
| GET /audit/quality/metrics/:id | AUDIT:VIEW |  |
| GET /audit/quality/reviews | AUDIT:VIEW |  |
| GET /audit/quality/stats | AUDIT:VIEW |  |
| GET /audit/reports/download/:id | AUDIT:EXPORT |  |
| GET /audit/reports/history | AUDIT:VIEW |  |
| GET /audit/risks/:riskId/controls | AUDIT:VIEW |  |
| GET /audit/risky-units | AUDIT:VIEW |  |
| GET /audit/sampling | AUDIT:VIEW |  |
| GET /audit/sampling/:id | AUDIT:VIEW |  |
| GET /audit/sampling/rules | AUDIT:VIEW |  |
| GET /audit/sampling/stats/summary | AUDIT:VIEW |  |
| GET /audit/staff | AUDIT:VIEW veya ETHICS:ASSIGN |  |
| GET /audit/staff/:id/profile | Oturum yeterli | Evet |
| GET /audit/staff/cpe-stats | AUDIT:VIEW |  |
| GET /audit/timesheets | AUDIT:VIEW |  |
| GET /audit/timesheets/audit/:auditId | AUDIT:VIEW |  |
| GET /audit/timesheets/audit/:auditId/summary | AUDIT:VIEW |  |
| GET /audit/timesheets/pending-approvals | AUDIT:STAFF_MANAGE |  |
| GET /audit/timesheets/staff-summary | AUDIT:STAFF_MANAGE |  |
| GET /audit/timesheets/stats | AUDIT:VIEW |  |
| GET /audit/trash/audits | AUDIT:DELETE_APPROVE |  |
| GET /audit/trash/findings | AUDIT:DELETE_APPROVE |  |
| GET /audit/units | AUDIT:VIEW |  |
| GET /audit/units/:unitId/processes | AUDIT:VIEW |  |
| GET /audit/workpaper-templates | AUDIT:VIEW |  |
| GET /audit/workpaper-templates/:id | AUDIT:VIEW |  |
| GET /audit/workpapers/:auditId | AUDIT:VIEW |  |
| GET /audit/workpapers/:id/download | AUDIT:VIEW |  |
| GET /audit/workpapers/:id/history | AUDIT:VIEW |  |
| GET /auth/me | Oturum yeterli | Evet |
| GET /contracts | RISK:VIEW veya AUDIT:VIEW veya SANCTION:VIEW |  |
| GET /contracts/npl | RISK:VIEW veya AUDIT:VIEW |  |
| GET /control/coso-rcsa | CONTROL:VIEW |  |
| GET /control/deficiencies | CONTROL:VIEW |  |
| GET /control/inventory | CONTROL:VIEW |  |
| GET /control/self-assessment | CONTROL:VIEW |  |
| GET /control/staff | CONTROL:VIEW |  |
| GET /control/stats | CONTROL:VIEW |  |
| GET /control/tests | CONTROL:VIEW |  |
| GET /control/timesheets | CONTROL:VIEW |  |
| GET /control/trash | CONTROL:DELETE |  |
| GET /documents | DOCUMENT:VIEW |  |
| GET /documents/:id | DOCUMENT:VIEW |  |
| GET /documents/:id/history | DOCUMENT:VIEW |  |
| GET /documents/ai-search | DOCUMENT:VIEW |  |
| GET /documents/categories | DOCUMENT:VIEW |  |
| GET /documents/download/:id | DOCUMENT:VIEW |  |
| GET /documents/preview/:id | DOCUMENT:VIEW |  |
| GET /documents/search | DOCUMENT:VIEW |  |
| GET /documents/stats | DOCUMENT:VIEW |  |
| GET /documents/view/:id | DOCUMENT:VIEW |  |
| GET /governance/config | Oturum yeterli |  |
| GET /governance/diagnostics | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH |  |
| GET /governance/export | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya ADMIN:PARAM_EDIT |  |
| GET /governance/versions | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya ADMIN:PARAM_EDIT |  |
| GET /governance/versions/:id | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya ADMIN:PARAM_EDIT |  |
| GET /health | Herkese açık |  |
| GET /health/ready | Herkese açık |  |
| GET /jobs/:jobId | Oturum yeterli |  |
| GET /notifications | Oturum yeterli | Evet |
| GET /notifications/unread-count | Oturum yeterli | Evet |
| GET /organization/titles | Oturum yeterli |  |
| GET /organization/tree | Oturum yeterli |  |
| GET /organization/units | Oturum yeterli |  |
| GET /pharos/knowledge-base/stats | DOCUMENT:VIEW |  |
| GET /pharos/status | Oturum yeterli |  |
| GET /portal/items | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| GET /portal/items/:kaynak/:id | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| GET /portal/items/:kaynak/:id/evidence/:kanitId | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| GET /profile/me/workspace | Oturum yeterli | Evet |
| GET /projections/kpi | RISK:VIEW |  |
| GET /risk/balance-sheet | RISK:VIEW |  |
| GET /risk/bddk-export/lyo | RISK:EXPORT |  |
| GET /risk/bddk-export/npl | RISK:EXPORT |  |
| GET /risk/limits | RISK:VIEW |  |
| GET /risk/liquidity-positions | RISK:VIEW |  |
| GET /risk/liquidity-stress | RISK:VIEW |  |
| GET /risk/logs | RISK:LOG_VIEW |  |
| GET /risk/run | RISK:CALCULATE |  |
| GET /risk/scenarios/compare | RISK:VIEW |  |
| GET /risk/staff | RISK:VIEW |  |
| GET /risk/summary | RISK:VIEW |  |
| GET /risk/trash | RISK:DELETE |  |
| GET /sanction/dashboard | SANCTION:VIEW |  |
| GET /sanction/edd | SANCTION:VIEW |  |
| GET /sanction/history | SANCTION:VIEW |  |
| GET /sanction/kyc/risk-scores | SANCTION:VIEW |  |
| GET /sanction/lists | SANCTION:VIEW |  |
| GET /sanction/lists/:kod/entities | SANCTION:VIEW |  |
| GET /sanction/logs | SANCTION:LOG_VIEW |  |
| GET /sanction/masak/cases | SANCTION:VIEW |  |
| GET /sanction/masak/scan | SANCTION:VIEW |  |
| GET /sanction/matches | SANCTION:VIEW |  |
| GET /sanction/parameters | SANCTION:VIEW |  |
| GET /sanction/reports | SANCTION:VIEW |  |
| GET /sanction/reputation/signals | SANCTION:VIEW |  |
| GET /sanction/whitelist | SANCTION:VIEW |  |
| GET /scenario-engine/parameters/:code | RISK:VIEW |  |
| GET /scenario-engine/summary/:code | RISK:VIEW |  |
| GET /secure-files/assets/:filename | Oturum yeterli |  |
| GET /secure-files/audits/:auditId/:filename | AUDIT:VIEW |  |
| GET /secure-files/control-evidence/:filename | CONTROL:VIEW |  |
| GET /secure-files/ethics/:filename | Herkese açık |  |
| GET /secure-files/ethics/staff/:filename | ETHICS:VIEW_ALL veya ETHICS:VIEW_ASSIGNED |  |
| GET /secure-files/evidence/:filename | AUDIT:VIEW |  |
| GET /secure-files/independence/:filename | AUDIT:VIEW |  |
| GET /secure-files/photos/:filename | Oturum yeterli |  |
| GET /secure-files/reports/:filename | AUDIT:VIEW |  |
| GET /secure-files/risk-evidence/:filename | RISK:VIEW |  |
| GET /secure-files/workpapers/:auditId/:filename | AUDIT:VIEW |  |
| PATCH /admin/roles/:id/permissions | ADMIN:ROLE_MANAGE |  |
| PATCH /admin/users/:id/roles | ADMIN:USER_MANAGE |  |
| PATCH /audit/kvkk/data-subject-requests/:id | ADMIN:PARAM_EDIT |  |
| PATCH /audit/kvkk/retention-policies/:id | ADMIN:PARAM_EDIT |  |
| PATCH /notifications/:id/read | Oturum yeterli | Evet |
| PATCH /notifications/read-all | Oturum yeterli | Evet |
| PATCH /profile/me | Oturum yeterli | Evet |
| POST /admin/roles | ADMIN:ROLE_MANAGE |  |
| POST /admin/roles/:id/restore | ADMIN:ROLE_MANAGE |  |
| POST /alerts/:id/actions | RISK:EDIT |  |
| POST /alerts/:id/assign | RISK:EDIT |  |
| POST /alerts/:id/close | RISK:ALERT_CLOSE |  |
| POST /alerts/:id/close-with-evidence | RISK:ALERT_CLOSE |  |
| POST /alerts/:id/unit-response | RISK:EDIT |  |
| POST /alerts/actions/:id/evidence | RISK:EDIT |  |
| POST /api/audit/bilgi-notu/generate | AUDIT:EXPORT |  |
| POST /audit/:auditId/communications | AUDIT:EDIT |  |
| POST /audit/:auditId/meetings | AUDIT:EDIT |  |
| POST /audit/:id/meetings | AUDIT:EDIT |  |
| POST /audit/audit-extensions | AUDIT:EDIT |  |
| POST /audit/audits | AUDIT:CREATE |  |
| POST /audit/audits/:auditId/program | AUDIT:EDIT |  |
| POST /audit/audits/:auditId/team | AUDIT:EDIT |  |
| POST /audit/audits/:id/approve-delete | AUDIT:DELETE_APPROVE |  |
| POST /audit/audits/:id/reject-delete | AUDIT:DELETE_APPROVE |  |
| POST /audit/audits/:id/workpapers | AUDIT:EDIT |  |
| POST /audit/combined-assurance/import-to-audit | AUDIT:CREATE |  |
| POST /audit/company-documents | DOCUMENT:MANAGE |  |
| POST /audit/company-documents/:id/upload-version | DOCUMENT:MANAGE |  |
| POST /audit/company-documents/:id/version | DOCUMENT:MANAGE |  |
| POST /audit/company-documents/link | AUDIT:EDIT |  |
| POST /audit/company-documents/upload | DOCUMENT:MANAGE |  |
| POST /audit/conciliation | AUDIT:EDIT |  |
| POST /audit/conciliations | AUDIT:EDIT |  |
| POST /audit/controls | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/educations | AUDIT:STAFF_MANAGE |  |
| POST /audit/ethics | Herkese açık |  |
| POST /audit/ethics/:id/assign | ETHICS:ASSIGN |  |
| POST /audit/ethics/:id/close | ETHICS:CLOSE |  |
| POST /audit/ethics/:id/declare-conflict | ETHICS:INVESTIGATE |  |
| POST /audit/ethics/:id/message | ETHICS:INVESTIGATE |  |
| POST /audit/ethics/:id/notes | ETHICS:INVESTIGATE |  |
| POST /audit/ethics/:id/status | ETHICS:INVESTIGATE |  |
| POST /audit/ethics/query/:code/evidence | Herkese açık |  |
| POST /audit/ethics/query/:code/message | Herkese açık |  |
| POST /audit/evidence | AUDIT:EDIT |  |
| POST /audit/evidence/:id/invalidate | AUDIT:FINDING_SUPERVISE |  |
| POST /audit/evidence/:id/verify | AUDIT:FINDING_SUPERVISE |  |
| POST /audit/extension-requests | AUDIT:EDIT |  |
| POST /audit/findings | AUDIT:CREATE |  |
| POST /audit/findings/:findingId/conciliation-messages | AUDIT:EDIT |  |
| POST /audit/findings/:id/accept-risk | AUDIT:FINDING_APPROVE |  |
| POST /audit/findings/:id/approve-delete | AUDIT:DELETE_APPROVE |  |
| POST /audit/findings/:id/conciliation-evidence | AUDIT:EDIT |  |
| POST /audit/findings/:id/evidence | AUDIT:EDIT |  |
| POST /audit/findings/:id/fast-track-approve | Herkese açık |  |
| POST /audit/findings/:id/fast-track-authenticate | Herkese açık |  |
| POST /audit/findings/:id/manager-approve | AUDIT:FINDING_APPROVE |  |
| POST /audit/findings/:id/manager-return | AUDIT:FINDING_APPROVE |  |
| POST /audit/findings/:id/notify | AUDIT:EDIT |  |
| POST /audit/findings/:id/reject-delete | AUDIT:DELETE_APPROVE |  |
| POST /audit/findings/:id/submit-to-manager | AUDIT:EDIT |  |
| POST /audit/findings/:id/submit-to-supervisor | AUDIT:EDIT |  |
| POST /audit/findings/:id/supervisor-approve | AUDIT:FINDING_SUPERVISE veya AUDIT:EDIT |  |
| POST /audit/findings/:id/supervisor-return | AUDIT:FINDING_SUPERVISE veya AUDIT:EDIT |  |
| POST /audit/findings/check-recurring | AUDIT:VIEW |  |
| POST /audit/follow-up | AUDIT:EDIT |  |
| POST /audit/follow-up/:actionId/evidence | AUDIT:EDIT |  |
| POST /audit/follow-ups | AUDIT:EDIT |  |
| POST /audit/independence | AUDIT:EDIT |  |
| POST /audit/independence/:id/upload-signed | AUDIT:EDIT |  |
| POST /audit/kvkk/data-subject-requests | ADMIN:PARAM_EDIT |  |
| POST /audit/kvkk/retention-policies | ADMIN:PARAM_EDIT |  |
| POST /audit/logs | AUDIT:EDIT |  |
| POST /audit/logs/repair-chain | ADMIN:LOG_VIEW |  |
| POST /audit/multi-year-plans | AUDIT:PLAN_MANAGE |  |
| POST /audit/multi-year-plans/:id/approve | AUDIT:PLAN_APPROVE |  |
| POST /audit/multi-year-plans/:id/export | AUDIT:EXPORT |  |
| POST /audit/multi-year-plans/:id/items | AUDIT:PLAN_MANAGE |  |
| POST /audit/notes | AUDIT:EDIT |  |
| POST /audit/plans | AUDIT:PLAN_MANAGE |  |
| POST /audit/plans/:id/document | AUDIT:PLAN_MANAGE |  |
| POST /audit/processes | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/program/:programId/manager-approve | AUDIT:PROGRAM_APPROVE |  |
| POST /audit/program/:programId/return-revision | AUDIT:PROGRAM_SUPERVISE veya AUDIT:PROGRAM_APPROVE veya AUDIT:EDIT |  |
| POST /audit/program/:programId/step | AUDIT:EDIT |  |
| POST /audit/program/:programId/submit-control | AUDIT:EDIT |  |
| POST /audit/program/:programId/supervisor-approve | AUDIT:PROGRAM_SUPERVISE veya AUDIT:EDIT |  |
| POST /audit/quality/actions | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/assessments | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/metrics | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/reviews | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/reviews/:reviewId/complete | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/reviews/:reviewId/items | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/reviews/create-from-checklist | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/seed-gias-2024 | AUDIT:QUALITY_MANAGE |  |
| POST /audit/reports/:id/restore | AUDIT:DELETE_APPROVE |  |
| POST /audit/reports/generate | AUDIT:EXPORT |  |
| POST /audit/reports/generate-word | AUDIT:EXPORT |  |
| POST /audit/reports/partial-copy | AUDIT:EXPORT |  |
| POST /audit/risks | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/sampling/:id/convert-to-finding | AUDIT:EDIT |  |
| POST /audit/sampling/:id/verify | AUDIT:VIEW |  |
| POST /audit/sampling/calculate | AUDIT:VIEW |  |
| POST /audit/sampling/from-database | AUDIT:CREATE |  |
| POST /audit/sampling/from-file | AUDIT:CREATE |  |
| POST /audit/staff | AUDIT:STAFF_MANAGE |  |
| POST /audit/staff/:id/promotion | AUDIT:STAFF_MANAGE |  |
| POST /audit/staff/:userId/education | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| POST /audit/staff/:userId/experience | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| POST /audit/staff/:userId/leave | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| POST /audit/staff/:userId/training | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| POST /audit/staff/trainings/batch/:batchId/cancel | AUDIT:STAFF_MANAGE |  |
| POST /audit/staff/trainings/bulk | AUDIT:STAFF_MANAGE |  |
| POST /audit/staff/upload-photo | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| POST /audit/tests | AUDIT:EDIT |  |
| POST /audit/timesheets | AUDIT:EDIT |  |
| POST /audit/timesheets/approve | AUDIT:STAFF_MANAGE |  |
| POST /audit/timesheets/reject/:id | AUDIT:STAFF_MANAGE |  |
| POST /audit/timesheets/submit-for-approval | AUDIT:EDIT |  |
| POST /audit/trash/audits/:id/restore | AUDIT:DELETE_APPROVE |  |
| POST /audit/trash/findings/:id/restore | AUDIT:DELETE_APPROVE |  |
| POST /audit/units | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/workpaper-templates | AUDIT:QUALITY_MANAGE |  |
| POST /audit/workpaper-templates/seed | AUDIT:QUALITY_MANAGE |  |
| POST /audit/workpapers/:auditId | AUDIT:CREATE |  |
| POST /audit/workpapers/:auditId/from-template/:templateId | AUDIT:CREATE |  |
| POST /auth/login | Herkese açık | Evet |
| POST /auth/logout | Oturum yeterli | Evet |
| POST /auth/refresh | Herkese açık | Evet |
| POST /control/deficiencies/:id/action-plan | CONTROL:EDIT |  |
| POST /control/deficiencies/:id/decide-conciliation | CONTROL:DEFICIENCY_DECIDE |  |
| POST /control/deficiencies/:id/evidences | CONTROL:EDIT |  |
| POST /control/deficiencies/:id/notify | CONTROL:DEFICIENCY_DECIDE |  |
| POST /control/deficiencies/:id/send-to-conciliation | CONTROL:EDIT |  |
| POST /control/deficiencies/:id/unit-response | CONTROL:EDIT |  |
| POST /control/inventory | CONTROL:CREATE |  |
| POST /control/seed-tfs-library | CONTROL:CREATE |  |
| POST /control/self-assessment | CONTROL:CREATE |  |
| POST /control/staff | CONTROL:STAFF_MANAGE |  |
| POST /control/staff/:id/trainings | CONTROL:STAFF_MANAGE |  |
| POST /control/tests | CONTROL:TEST_EXECUTE |  |
| POST /control/trash/:entityType/:id/restore | CONTROL:DELETE |  |
| POST /documents | DOCUMENT:MANAGE |  |
| POST /documents/:id/restore/:versionId | DOCUMENT:MANAGE |  |
| POST /documents/:id/update | DOCUMENT:MANAGE |  |
| POST /documents/upload | DOCUMENT:MANAGE |  |
| POST /governance/config | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya ADMIN:PARAM_EDIT |  |
| POST /governance/import | AUDIT:GOVERNANCE_PUBLISH |  |
| POST /governance/self-heal | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH |  |
| POST /governance/upload-logo | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH |  |
| POST /governance/versions/:id/publish | AUDIT:GOVERNANCE_PUBLISH |  |
| POST /governance/versions/:id/rollback | AUDIT:GOVERNANCE_PUBLISH |  |
| POST /organization | ADMIN:ORG_MANAGE |  |
| POST /organization/titles | ADMIN:ORG_MANAGE |  |
| POST /pharos/analyze-finding | AUDIT:VIEW veya CONTROL:VIEW |  |
| POST /pharos/chat | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /pharos/enhance | AUDIT:VIEW veya CONTROL:VIEW |  |
| POST /pharos/knowledge-base/delete | DOCUMENT:DELETE |  |
| POST /pharos/knowledge-base/refresh | DOCUMENT:MANAGE |  |
| POST /pharos/rag-context | AUDIT:VIEW veya CONTROL:VIEW |  |
| POST /pharos/upload-document | DOCUMENT:MANAGE |  |
| POST /portal/findings/:id/complete | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| POST /portal/findings/:id/extension | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| POST /portal/items/:kaynak/:id/actions | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| POST /portal/items/:kaynak/:id/evidence | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| POST /portal/items/:kaynak/:id/response | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| POST /profile/me/certificates | Oturum yeterli | Evet |
| POST /profile/me/education | Oturum yeterli | Evet |
| POST /profile/me/experiences | Oturum yeterli | Evet |
| POST /profile/me/independence | Oturum yeterli | Evet |
| POST /profile/me/leaves | Oturum yeterli | Evet |
| POST /profile/me/timesheets | Oturum yeterli | Evet |
| POST /profile/me/timesheets/:id/submit | Oturum yeterli | Evet |
| POST /profile/me/trainings | Oturum yeterli | Evet |
| POST /risk/balance-sheet | RISK:DATA_UPLOAD |  |
| POST /risk/limits | RISK:LIMIT_EDIT |  |
| POST /risk/liquidity-positions | RISK:DATA_UPLOAD |  |
| POST /risk/logs | RISK:VIEW |  |
| POST /risk/staff | RISK:STAFF_MANAGE |  |
| POST /risk/trash/:entityType/:id/restore | RISK:DELETE |  |
| POST /risk/upload-excel | RISK:DATA_UPLOAD |  |
| POST /sanction/cron/run | SANCTION:LIST_UPDATE |  |
| POST /sanction/edd | SANCTION:MATCH_DECIDE |  |
| POST /sanction/edd/:id/approve | SANCTION:MATCH_APPROVE |  |
| POST /sanction/kyc/evaluate-all | SANCTION:SCREEN |  |
| POST /sanction/lists/custom/entities | SANCTION:LIST_UPDATE |  |
| POST /sanction/logs | SANCTION:VIEW |  |
| POST /sanction/masak/cases/:id/status | SANCTION:MATCH_DECIDE |  |
| POST /sanction/masak/scan | SANCTION:SCREEN |  |
| POST /sanction/matches/:id/decide | SANCTION:MATCH_DECIDE |  |
| POST /sanction/matches/:id/finding | SANCTION:MATCH_DECIDE |  |
| POST /sanction/parameters/:id | SANCTION:PARAM_EDIT |  |
| POST /sanction/reputation/evaluate/:id | SANCTION:SCREEN |  |
| POST /sanction/scan | SANCTION:SCREEN |  |
| POST /sanction/screening/customer/:id | SANCTION:SCREEN |  |
| POST /sanction/screening/portfolio | SANCTION:SCREEN |  |
| POST /sanction/sync/:kod | SANCTION:LIST_UPDATE |  |
| POST /sanction/whitelist/:id/reopen | SANCTION:MATCH_APPROVE |  |
| POST /scenario-engine/run | RISK:CALCULATE |  |
| PUT /alerts/actions/:id/status | RISK:EDIT |  |
| PUT /alerts/evidences/:id/approval | RISK:ALERT_CLOSE |  |
| PUT /audit/:auditId/communications/:id | AUDIT:EDIT |  |
| PUT /audit/:auditId/meetings/:id | AUDIT:EDIT |  |
| PUT /audit/audit-extensions/:id | AUDIT:PLAN_APPROVE |  |
| PUT /audit/audits/:auditId/team/:memberId | AUDIT:EDIT |  |
| PUT /audit/audits/:id | AUDIT:EDIT |  |
| PUT /audit/conciliation/:objectionId/decide | AUDIT:FINDING_APPROVE |  |
| PUT /audit/conciliation/:objectionId/opinion | AUDIT:EDIT |  |
| PUT /audit/conciliations/:id | AUDIT:EDIT |  |
| PUT /audit/controls/:id | AUDIT:UNIVERSE_MANAGE |  |
| PUT /audit/educations/:id | AUDIT:STAFF_MANAGE |  |
| PUT /audit/extension-requests/:id/status | AUDIT:FINDING_APPROVE |  |
| PUT /audit/findings/:id | AUDIT:EDIT |  |
| PUT /audit/follow-up/:actionId/status | AUDIT:EDIT |  |
| PUT /audit/follow-up/evidence/:evidenceId/approve | AUDIT:FINDING_SUPERVISE |  |
| PUT /audit/follow-ups/:id | AUDIT:EDIT |  |
| PUT /audit/independence/:id | AUDIT:EDIT |  |
| PUT /audit/independence/:id/review | AUDIT:INDEPENDENCE_REVIEW |  |
| PUT /audit/meetings/:meetingId | AUDIT:EDIT |  |
| PUT /audit/multi-year-plans/:id | AUDIT:PLAN_MANAGE |  |
| PUT /audit/multi-year-plans/items/:itemId | AUDIT:PLAN_MANAGE |  |
| PUT /audit/plans/:id | AUDIT:PLAN_MANAGE |  |
| PUT /audit/processes/:id | AUDIT:UNIVERSE_MANAGE |  |
| PUT /audit/program-step/:stepId | AUDIT:EDIT |  |
| PUT /audit/quality/actions/:id | AUDIT:QUALITY_MANAGE |  |
| PUT /audit/quality/assessments/:id | AUDIT:QUALITY_MANAGE |  |
| PUT /audit/quality/metrics/:id | AUDIT:QUALITY_MANAGE |  |
| PUT /audit/quality/review-items/:itemId | AUDIT:QUALITY_MANAGE |  |
| PUT /audit/risks/:id | AUDIT:UNIVERSE_MANAGE |  |
| PUT /audit/sampling/:id/results | AUDIT:EDIT |  |
| PUT /audit/staff/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| PUT /audit/staff/education/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| PUT /audit/staff/experience/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| PUT /audit/staff/leave/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| PUT /audit/staff/promotion/:id | AUDIT:STAFF_MANAGE |  |
| PUT /audit/staff/training/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| PUT /audit/tests/:id | AUDIT:EDIT |  |
| PUT /audit/timesheets/:id | AUDIT:EDIT |  |
| PUT /audit/units/:id | AUDIT:UNIVERSE_MANAGE |  |
| PUT /audit/workpaper-templates/:id | AUDIT:QUALITY_MANAGE |  |
| PUT /audit/workpapers/:id/file | AUDIT:EDIT |  |
| PUT /audit/workpapers/:id/lock | AUDIT:EDIT |  |
| PUT /audit/workpapers/:id/revision | AUDIT:FINDING_SUPERVISE veya AUDIT:EDIT |  |
| PUT /audit/workpapers/:id/sign-off | AUDIT:EDIT |  |
| PUT /audit/workpapers/:id/supervisor-approve | AUDIT:FINDING_SUPERVISE veya AUDIT:EDIT |  |
| PUT /audit/workpapers/:id/unlock | AUDIT:EDIT |  |
| PUT /control/deficiencies/:id/status | CONTROL:EDIT |  |
| PUT /control/evidences/:id/approval | CONTROL:DEFICIENCY_DECIDE |  |
| PUT /control/inventory/:id/coso-kci | CONTROL:EDIT |  |
| PUT /control/self-assessment/:id/verify | CONTROL:ASSESSMENT_REVIEW |  |
| PUT /control/staff/:id | CONTROL:STAFF_MANAGE |  |
| PUT /documents/:id | DOCUMENT:MANAGE |  |
| PUT /organization/:id | ADMIN:ORG_MANAGE |  |
| PUT /organization/titles/:id | ADMIN:ORG_MANAGE |  |
| PUT /risk/staff/:id | RISK:STAFF_MANAGE |  |

# Uç ve yetki listesi

Bu liste koddan üretilir, elle düzenlenmez. Yetkilerin adları ve hazır roller `backend/src/auth/permission-catalog.ts` dosyasındadır.

| Uç | Gereken yetki | Birim kullanıcısına açık |
|---|---|---|
| DELETE /admin/roles/:id | ADMIN:ROLE_MANAGE |  |
| DELETE /audit/:auditId/communications/:id | AUDIT:EDIT |  |
| DELETE /audit/:auditId/meetings/:id | AUDIT:EDIT |  |
| DELETE /audit/audits/:auditId/team/:memberId | AUDIT:EDIT |  |
| DELETE /audit/controls/:id | AUDIT:UNIVERSE_MANAGE |  |
| DELETE /audit/educations/:id | AUDIT:STAFF_MANAGE |  |
| DELETE /audit/independence/:id | AUDIT:EDIT |  |
| DELETE /audit/plans/:id/items/:itemId | AUDIT:PLAN_MANAGE |  |
| DELETE /audit/processes/:id | AUDIT:UNIVERSE_MANAGE |  |
| DELETE /audit/program-steps/:stepId | AUDIT:EDIT |  |
| DELETE /audit/quality/actions/:id | AUDIT:QUALITY_MANAGE |  |
| DELETE /audit/quality/assessments/:id | AUDIT:QUALITY_MANAGE |  |
| DELETE /audit/quality/metrics/:id | AUDIT:QUALITY_MANAGE |  |
| DELETE /audit/raporlar/:id | AUDIT:EXPORT |  |
| DELETE /audit/risks/:id | AUDIT:UNIVERSE_MANAGE |  |
| DELETE /audit/sampling/:id | AUDIT:EDIT |  |
| DELETE /audit/staff/:id | AUDIT:STAFF_MANAGE |  |
| DELETE /audit/staff/education/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| DELETE /audit/staff/experience/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| DELETE /audit/staff/promotion/:id | AUDIT:STAFF_MANAGE |  |
| DELETE /audit/staff/training/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| DELETE /audit/trash/audits/:id/permanent | AUDIT:DELETE_APPROVE |  |
| DELETE /audit/trash/empty | AUDIT:DELETE_APPROVE |  |
| DELETE /audit/trash/findings/:id/permanent | AUDIT:DELETE_APPROVE |  |
| DELETE /audit/units/:id | AUDIT:UNIVERSE_MANAGE |  |
| DELETE /audit/workpaper-templates/:id | AUDIT:QUALITY_MANAGE |  |
| DELETE /audit/workpapers/:id | AUDIT:EDIT |  |
| DELETE /control/trash/:entityType/:id/permanent | CONTROL:DELETE |  |
| DELETE /control/trash/empty | CONTROL:DELETE |  |
| DELETE /documents/:id | DOCUMENT:DELETE |  |
| DELETE /kanit/:id | AUDIT:EDIT veya CONTROL:EDIT veya RISK:EDIT |  |
| DELETE /leaves/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| DELETE /organization/:id | ADMIN:ORG_MANAGE |  |
| DELETE /organization/titles/:id | ADMIN:ORG_MANAGE |  |
| DELETE /ozluk/:kisi/:tur/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| DELETE /risk/balance-sheets/:id | RISK:DELETE |  |
| DELETE /risk/liquidity/:id | RISK:DELETE |  |
| DELETE /risk/scenarios/:kod | RISK:LIMIT_EDIT |  |
| DELETE /takvim/tatiller/:id | ADMIN:PARAM_EDIT |  |
| DELETE /timesheets/:id | AUDIT:VIEW veya CONTROL:VIEW |  |
| GET /admin/permissions | ADMIN:ROLE_MANAGE |  |
| GET /admin/roles | ADMIN:ROLE_MANAGE veya ADMIN:USER_MANAGE |  |
| GET /admin/roles/deleted | ADMIN:ROLE_MANAGE |  |
| GET /admin/users | ADMIN:USER_MANAGE |  |
| GET /alerts | RISK:VIEW |  |
| GET /alerts/:id | RISK:VIEW |  |
| GET /alerts/actions | RISK:VIEW |  |
| GET /alerts/units | RISK:EDIT |  |
| GET /audit/:auditId/communications | AUDIT:VIEW |  |
| GET /audit/:auditId/meetings | AUDIT:VIEW |  |
| GET /audit/audits | AUDIT:VIEW veya AUDIT:UNIT_RESPOND | Evet |
| GET /audit/audits/:auditId/program | AUDIT:VIEW |  |
| GET /audit/audits/:auditId/team | AUDIT:VIEW |  |
| GET /audit/audits/:id | AUDIT:VIEW |  |
| GET /audit/audits/:id/history | AUDIT:VIEW |  |
| GET /audit/audits/:id/workflow | AUDIT:VIEW |  |
| GET /audit/audits/:id/workpapers/:filename | AUDIT:VIEW |  |
| GET /audit/belgeler/bulgu/:id/mutabakat | AUDIT:VIEW veya AUDIT:UNIT_RESPOND | Evet |
| GET /audit/belgeler/denetim/:id | AUDIT:EXPORT |  |
| GET /audit/belgeler/denetim/:id/birimler | AUDIT:EXPORT |  |
| GET /audit/belgeler/denetim/:id/imza | AUDIT:VIEW |  |
| GET /audit/belgeler/denetim/:id/ozet | AUDIT:VIEW veya AUDIT:UNIT_RESPOND | Evet |
| GET /audit/belgeler/denetim/:id/sorusturma | AUDIT:EXPORT |  |
| GET /audit/belgeler/orneklem | AUDIT:EXPORT |  |
| GET /audit/belgeler/plan/:id | AUDIT:VIEW |  |
| GET /audit/company-documents | DOCUMENT:VIEW |  |
| GET /audit/company-documents/:id | DOCUMENT:VIEW |  |
| GET /audit/company-documents/:id/download | DOCUMENT:VIEW |  |
| GET /audit/company-documents/by-unit | DOCUMENT:VIEW |  |
| GET /audit/company-documents/expiring | DOCUMENT:VIEW |  |
| GET /audit/company-documents/references | DOCUMENT:VIEW |  |
| GET /audit/conciliation | AUDIT:VIEW |  |
| GET /audit/conciliation/finding/:findingId | AUDIT:VIEW |  |
| GET /audit/controls | AUDIT:VIEW |  |
| GET /audit/educations | AUDIT:VIEW |  |
| GET /audit/ethics | ETHICS:VIEW_ALL veya ETHICS:VIEW_ASSIGNED |  |
| GET /audit/ethics/:id/history | ETHICS:VIEW_ALL veya ETHICS:VIEW_ASSIGNED |  |
| GET /audit/ethics/query | Herkese açık |  |
| GET /audit/ethics/stats | ETHICS:VIEW_ALL |  |
| GET /audit/evidence/chain/:bulguId | AUDIT:VIEW |  |
| GET /audit/extension-requests | AUDIT:VIEW |  |
| GET /audit/finding-candidates | AUDIT:CREATE |  |
| GET /audit/findings | AUDIT:VIEW |  |
| GET /audit/findings/:findingId/conciliation-messages | AUDIT:VIEW |  |
| GET /audit/findings/:id | AUDIT:VIEW |  |
| GET /audit/findings/:id/fast-track-details | Herkese açık |  |
| GET /audit/findings/:id/fast-track-download/:filename | Herkese açık |  |
| GET /audit/findings/:id/workflow | AUDIT:VIEW |  |
| GET /audit/findings/check-repeat | AUDIT:VIEW |  |
| GET /audit/follow-up | AUDIT:VIEW |  |
| GET /audit/independence | AUDIT:INDEPENDENCE_REVIEW |  |
| GET /audit/independence/:id | AUDIT:VIEW |  |
| GET /audit/independence/my | AUDIT:VIEW |  |
| GET /audit/independence/my/status | AUDIT:VIEW |  |
| GET /audit/independence/pending | AUDIT:INDEPENDENCE_REVIEW |  |
| GET /audit/independence/stats | AUDIT:INDEPENDENCE_REVIEW |  |
| GET /audit/kvkk/data-subject-requests | ADMIN:PARAM_EDIT |  |
| GET /audit/kvkk/data-subject-requests/stats | ADMIN:PARAM_EDIT |  |
| GET /audit/kvkk/retention-policies | ADMIN:PARAM_EDIT |  |
| GET /audit/panel | AUDIT:VIEW |  |
| GET /audit/panel/yonetici | AUDIT:EXECUTIVE_VIEW |  |
| GET /audit/plans | AUDIT:VIEW |  |
| GET /audit/plans/:id | AUDIT:VIEW |  |
| GET /audit/plans/:id/comparison | AUDIT:VIEW |  |
| GET /audit/plans/:id/document | AUDIT:VIEW |  |
| GET /audit/plans/:id/suggestions | AUDIT:PLAN_MANAGE |  |
| GET /audit/processes/:processId/risks | AUDIT:VIEW |  |
| GET /audit/program-steps/:stepId/evidence | AUDIT:VIEW |  |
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
| GET /audit/raporlar | AUDIT:EXPORT |  |
| GET /audit/raporlar/:id/dosya | AUDIT:EXPORT |  |
| GET /audit/raporlar/secenekler | AUDIT:PERIOD_REPORT |  |
| GET /audit/risks/:riskId/controls | AUDIT:VIEW |  |
| GET /audit/sampling | AUDIT:VIEW |  |
| GET /audit/sampling/:id | AUDIT:VIEW |  |
| GET /audit/sampling/rules | AUDIT:VIEW |  |
| GET /audit/sampling/stats/summary | AUDIT:VIEW |  |
| GET /audit/staff | AUDIT:VIEW veya ETHICS:ASSIGN |  |
| GET /audit/staff/:id/profile | Oturum yeterli | Evet |
| GET /audit/staff/cpe-stats | AUDIT:VIEW |  |
| GET /audit/team/:id/skills | AUDIT:VIEW |  |
| GET /audit/team/calendar | AUDIT:VIEW |  |
| GET /audit/team/skills | AUDIT:VIEW |  |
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
| GET /contracts | RISK:VIEW |  |
| GET /contracts/:no | RISK:VIEW |  |
| GET /control/coso-rcsa | CONTROL:VIEW |  |
| GET /control/deficiencies | CONTROL:VIEW |  |
| GET /control/inventory | CONTROL:VIEW |  |
| GET /control/self-assessment | CONTROL:VIEW |  |
| GET /control/staff | CONTROL:VIEW |  |
| GET /control/stats | CONTROL:VIEW |  |
| GET /control/team | CONTROL:VIEW |  |
| GET /control/team/:id/skills | CONTROL:VIEW |  |
| GET /control/team/calendar | CONTROL:VIEW |  |
| GET /control/team/skills | CONTROL:VIEW |  |
| GET /control/tests | CONTROL:VIEW |  |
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
| GET /kanit/:id/file | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW |  |
| GET /leaves/team | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| GET /logs | AUDIT:LOG_VIEW veya CONTROL:LOG_VIEW veya RISK:LOG_VIEW veya SANCTION:LOG_VIEW veya ADMIN:LOG_VIEW |  |
| GET /logs/verify | AUDIT:LOG_VIEW veya CONTROL:LOG_VIEW veya RISK:LOG_VIEW veya SANCTION:LOG_VIEW veya ADMIN:LOG_VIEW |  |
| GET /notifications | Oturum yeterli | Evet |
| GET /notifications/unread-count | Oturum yeterli | Evet |
| GET /organization/titles | Oturum yeterli |  |
| GET /organization/tree | Oturum yeterli |  |
| GET /organization/units | Oturum yeterli |  |
| GET /ozluk/:kisi | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| GET /pharos/knowledge-base/stats | DOCUMENT:VIEW |  |
| GET /pharos/status | Oturum yeterli |  |
| GET /portal/items | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| GET /portal/items/:kaynak/:id | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| GET /portal/items/:kaynak/:id/evidence/:kanitId | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| GET /profile/me | Oturum yeterli | Evet |
| GET /profile/me/workspace/:modul | Oturum yeterli | Evet |
| GET /risk/balance-sheets | RISK:VIEW |  |
| GET /risk/data-status | RISK:VIEW |  |
| GET /risk/import | RISK:DATA_UPLOAD |  |
| GET /risk/import/template/:tur | RISK:DATA_UPLOAD |  |
| GET /risk/indicators | RISK:VIEW |  |
| GET /risk/indicators/:kod | RISK:VIEW |  |
| GET /risk/liquidity | RISK:VIEW |  |
| GET /risk/reports/lyo | RISK:EXPORT |  |
| GET /risk/reports/npl | RISK:EXPORT |  |
| GET /risk/scenarios | RISK:VIEW |  |
| GET /risk/team | RISK:VIEW |  |
| GET /sanction/dashboard | SANCTION:VIEW |  |
| GET /sanction/edd | SANCTION:VIEW |  |
| GET /sanction/history | SANCTION:VIEW |  |
| GET /sanction/kyc/risk-scores | SANCTION:VIEW |  |
| GET /sanction/lists | SANCTION:VIEW |  |
| GET /sanction/lists/:kod/entities | SANCTION:VIEW |  |
| GET /sanction/lists/:kod/updates | SANCTION:VIEW |  |
| GET /sanction/masak/cases | SANCTION:VIEW |  |
| GET /sanction/masak/scan | SANCTION:VIEW |  |
| GET /sanction/matches | SANCTION:VIEW |  |
| GET /sanction/parameters | SANCTION:VIEW |  |
| GET /sanction/reputation/signals | SANCTION:VIEW |  |
| GET /secure-files/assets/:filename | Oturum yeterli |  |
| GET /secure-files/audits/:auditId/:filename | AUDIT:VIEW |  |
| GET /secure-files/control-evidence/:filename | CONTROL:VIEW |  |
| GET /secure-files/ethics/:filename | Herkese açık |  |
| GET /secure-files/ethics/staff/:filename | ETHICS:VIEW_ALL veya ETHICS:VIEW_ASSIGNED |  |
| GET /secure-files/independence/:filename | AUDIT:VIEW |  |
| GET /secure-files/photos/:filename | Oturum yeterli |  |
| GET /secure-files/reports/:filename | AUDIT:VIEW |  |
| GET /secure-files/risk-evidence/:filename | RISK:VIEW |  |
| GET /secure-files/workpapers/:auditId/:filename | AUDIT:VIEW |  |
| GET /takvim/is-gunu | Oturum yeterli |  |
| GET /takvim/tatiller | ADMIN:PARAM_EDIT |  |
| GET /timesheets | AUDIT:VIEW veya CONTROL:VIEW |  |
| GET /timesheets/audit/:auditId | AUDIT:VIEW |  |
| GET /timesheets/team | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE |  |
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
| POST /alerts/:id/workflow | RISK:EDIT veya RISK:ALERT_CLOSE |  |
| POST /alerts/actions/:id/evidence | RISK:EDIT |  |
| POST /audit/:auditId/communications | AUDIT:EDIT |  |
| POST /audit/:auditId/meetings | AUDIT:EDIT |  |
| POST /audit/audits | AUDIT:CREATE |  |
| POST /audit/audits/:auditId/program | AUDIT:EDIT |  |
| POST /audit/audits/:auditId/team | AUDIT:EDIT |  |
| POST /audit/audits/:id/extension | AUDIT:EDIT |  |
| POST /audit/audits/:id/workflow | AUDIT:VIEW |  |
| POST /audit/audits/:id/workpapers | AUDIT:EDIT |  |
| POST /audit/belgeler/denetim/:id/imza | AUDIT:AUDIT_APPROVE |  |
| POST /audit/belgeler/denetim/:id/yazi | AUDIT:EDIT |  |
| POST /audit/belgeler/orneklem/:id | AUDIT:EXPORT |  |
| POST /audit/company-documents | DOCUMENT:MANAGE |  |
| POST /audit/company-documents/:id/upload-version | DOCUMENT:MANAGE |  |
| POST /audit/company-documents/:id/version | DOCUMENT:MANAGE |  |
| POST /audit/company-documents/link | AUDIT:EDIT |  |
| POST /audit/company-documents/upload | DOCUMENT:MANAGE |  |
| POST /audit/controls | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/educations | AUDIT:STAFF_MANAGE |  |
| POST /audit/ethics | Herkese açık |  |
| POST /audit/ethics/:id/assign | ETHICS:ASSIGN |  |
| POST /audit/ethics/:id/close | ETHICS:CLOSE |  |
| POST /audit/ethics/:id/declare-conflict | ETHICS:INVESTIGATE |  |
| POST /audit/ethics/:id/message | ETHICS:INVESTIGATE |  |
| POST /audit/ethics/:id/notes | ETHICS:INVESTIGATE |  |
| POST /audit/ethics/:id/status | ETHICS:INVESTIGATE |  |
| POST /audit/ethics/manual | ETHICS:VIEW_ALL veya ETHICS:INVESTIGATE |  |
| POST /audit/ethics/query/evidence | Herkese açık |  |
| POST /audit/ethics/query/message | Herkese açık |  |
| POST /audit/extension-requests | AUDIT:EDIT |  |
| POST /audit/finding-candidates/dismiss | AUDIT:CREATE |  |
| POST /audit/finding-candidates/finding | AUDIT:CREATE |  |
| POST /audit/findings | AUDIT:CREATE |  |
| POST /audit/findings/:findingId/conciliation-messages | AUDIT:EDIT |  |
| POST /audit/findings/:id/accept-risk | AUDIT:FINDING_APPROVE |  |
| POST /audit/findings/:id/evidence | AUDIT:EDIT |  |
| POST /audit/findings/:id/fast-track-approve | Herkese açık |  |
| POST /audit/findings/:id/fast-track-authenticate | Herkese açık |  |
| POST /audit/findings/:id/notify | AUDIT:EDIT |  |
| POST /audit/findings/:id/workflow | AUDIT:VIEW |  |
| POST /audit/findings/check-recurring | AUDIT:VIEW |  |
| POST /audit/independence | AUDIT:EDIT |  |
| POST /audit/independence/:id/upload-signed | AUDIT:EDIT |  |
| POST /audit/kvkk/data-subject-requests | ADMIN:PARAM_EDIT |  |
| POST /audit/kvkk/retention-policies | ADMIN:PARAM_EDIT |  |
| POST /audit/plans | AUDIT:PLAN_MANAGE |  |
| POST /audit/plans/:id/document | AUDIT:PLAN_MANAGE veya AUDIT:PLAN_APPROVE |  |
| POST /audit/plans/:id/items | AUDIT:PLAN_MANAGE |  |
| POST /audit/plans/:id/workflow | AUDIT:PLAN_MANAGE veya AUDIT:PLAN_APPROVE |  |
| POST /audit/processes | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/program-steps/:stepId/evidence | AUDIT:EDIT |  |
| POST /audit/program-steps/:stepId/workflow | AUDIT:VIEW |  |
| POST /audit/programs/:programId/steps | AUDIT:EDIT |  |
| POST /audit/programs/:programId/workflow | AUDIT:VIEW |  |
| POST /audit/quality/actions | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/assessments | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/metrics | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/reviews | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/reviews/:reviewId/complete | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/reviews/:reviewId/items | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/reviews/create-from-checklist | AUDIT:QUALITY_MANAGE |  |
| POST /audit/quality/seed-gias-2024 | AUDIT:QUALITY_MANAGE |  |
| POST /audit/raporlar | AUDIT:PERIOD_REPORT |  |
| POST /audit/raporlar/:id/geri-yukle | AUDIT:DELETE_APPROVE |  |
| POST /audit/raporlar/bilgi-notu | AUDIT:EXPORT |  |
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
| POST /audit/staff/:userId/training | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| POST /audit/staff/trainings/batch/:batchId/cancel | AUDIT:STAFF_MANAGE |  |
| POST /audit/staff/trainings/bulk | AUDIT:STAFF_MANAGE |  |
| POST /audit/staff/upload-photo | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| POST /audit/trash/audits/:id/restore | AUDIT:DELETE_APPROVE |  |
| POST /audit/trash/findings/:id/restore | AUDIT:DELETE_APPROVE |  |
| POST /audit/units | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/workpaper-templates | AUDIT:QUALITY_MANAGE |  |
| POST /audit/workpaper-templates/seed | AUDIT:QUALITY_MANAGE |  |
| POST /audit/workpapers/:auditId | AUDIT:CREATE |  |
| POST /audit/workpapers/:auditId/from-template/:templateId | AUDIT:CREATE |  |
| POST /auth/login | Herkese açık | Evet |
| POST /auth/logout | Oturum yeterli | Evet |
| POST /control/deficiencies/:id/action-plan | CONTROL:EDIT |  |
| POST /control/deficiencies/:id/decide-conciliation | CONTROL:DEFICIENCY_DECIDE |  |
| POST /control/deficiencies/:id/evidences | CONTROL:EDIT |  |
| POST /control/deficiencies/:id/notify | CONTROL:DEFICIENCY_DECIDE |  |
| POST /control/deficiencies/:id/send-to-conciliation | CONTROL:EDIT |  |
| POST /control/deficiencies/:id/unit-response | CONTROL:EDIT |  |
| POST /control/inventory | CONTROL:CREATE |  |
| POST /control/seed-tfs-library | CONTROL:CREATE |  |
| POST /control/self-assessment | CONTROL:CREATE |  |
| POST /control/staff/:id/trainings | CONTROL:STAFF_MANAGE |  |
| POST /control/team | CONTROL:STAFF_MANAGE |  |
| POST /control/tests | CONTROL:TEST_EXECUTE |  |
| POST /control/trash/:entityType/:id/restore | CONTROL:DELETE |  |
| POST /documents | DOCUMENT:MANAGE |  |
| POST /documents/:id/restore/:versionId | DOCUMENT:MANAGE |  |
| POST /documents/:id/update | DOCUMENT:MANAGE |  |
| POST /documents/upload | DOCUMENT:MANAGE |  |
| POST /governance/config | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya ADMIN:PARAM_EDIT |  |
| POST /governance/import | AUDIT:GOVERNANCE_PUBLISH |  |
| POST /governance/ornek-belge | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya ADMIN:PARAM_EDIT |  |
| POST /governance/self-heal | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH |  |
| POST /governance/upload-logo | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH |  |
| POST /governance/versions/:id/publish | AUDIT:GOVERNANCE_PUBLISH |  |
| POST /governance/versions/:id/rollback | AUDIT:GOVERNANCE_PUBLISH |  |
| POST /imza/:id | AUDIT:VIEW veya CONTROL:VIEW |  |
| POST /imza/:id/imzacilar/:imzaId/cikar | AUDIT:AUDIT_APPROVE veya CONTROL:STAFF_MANAGE |  |
| POST /kanit/:id/invalidate | AUDIT:FINDING_SUPERVISE veya CONTROL:DEFICIENCY_DECIDE veya RISK:ALERT_CLOSE |  |
| POST /kanit/:id/verify | AUDIT:FINDING_SUPERVISE veya CONTROL:DEFICIENCY_DECIDE veya RISK:ALERT_CLOSE |  |
| POST /leaves | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /leaves/team/:userId | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| POST /organization | ADMIN:ORG_MANAGE |  |
| POST /organization/titles | ADMIN:ORG_MANAGE |  |
| POST /ozluk/:kisi/deneyimler | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /ozluk/:kisi/egitimler | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /ozluk/:kisi/ogrenimler | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /ozluk/:kisi/sertifikalar | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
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
| POST /profile/me/independence | Oturum yeterli | Evet |
| POST /risk/balance-sheets | RISK:DATA_UPLOAD |  |
| POST /risk/import | RISK:DATA_UPLOAD |  |
| POST /risk/import/check | RISK:DATA_UPLOAD |  |
| POST /risk/indicators/calculate | RISK:CALCULATE |  |
| POST /risk/liquidity | RISK:DATA_UPLOAD |  |
| POST /risk/scenarios | RISK:LIMIT_EDIT |  |
| POST /risk/team | RISK:STAFF_MANAGE |  |
| POST /sanction/edd | SANCTION:MATCH_DECIDE |  |
| POST /sanction/edd/:id/approve | SANCTION:MATCH_APPROVE |  |
| POST /sanction/kyc/evaluate-all | SANCTION:SCREEN |  |
| POST /sanction/lists/check | SANCTION:LIST_UPDATE |  |
| POST /sanction/lists/custom/entities | SANCTION:LIST_UPDATE |  |
| POST /sanction/lists/custom/entities/:id/remove | SANCTION:LIST_UPDATE |  |
| POST /sanction/lists/import | SANCTION:LIST_UPDATE |  |
| POST /sanction/masak/cases/:id/status | SANCTION:MATCH_DECIDE |  |
| POST /sanction/masak/scan | SANCTION:SCREEN |  |
| POST /sanction/matches/:id/decide | SANCTION:MATCH_DECIDE |  |
| POST /sanction/matches/:id/finding | SANCTION:MATCH_DECIDE |  |
| POST /sanction/matches/:id/reopen | SANCTION:MATCH_APPROVE |  |
| POST /sanction/parameters/:id | SANCTION:PARAM_EDIT |  |
| POST /sanction/query | SANCTION:SCREEN |  |
| POST /sanction/reputation/evaluate/:id | SANCTION:SCREEN |  |
| POST /sanction/screening/customer/:id | SANCTION:SCREEN |  |
| POST /sanction/screening/portfolio | SANCTION:SCREEN |  |
| POST /takvim/tatiller | ADMIN:PARAM_EDIT |  |
| POST /takvim/tatiller/onay/:yil | ADMIN:PARAM_EDIT |  |
| POST /timesheets | AUDIT:VIEW veya CONTROL:VIEW |  |
| POST /timesheets/submit | AUDIT:VIEW veya CONTROL:VIEW |  |
| PUT /alerts/actions/:id/status | RISK:ALERT_CLOSE |  |
| PUT /audit/:auditId/communications/:id | AUDIT:EDIT |  |
| PUT /audit/:auditId/meetings/:id | AUDIT:EDIT |  |
| PUT /audit/audits/:auditId/team/:memberId | AUDIT:EDIT |  |
| PUT /audit/audits/:id | AUDIT:EDIT |  |
| PUT /audit/conciliation/:objectionId/decide | AUDIT:FINDING_APPROVE |  |
| PUT /audit/conciliation/:objectionId/opinion | AUDIT:EDIT |  |
| PUT /audit/controls/:id | AUDIT:UNIVERSE_MANAGE |  |
| PUT /audit/educations/:id | AUDIT:STAFF_MANAGE |  |
| PUT /audit/extension-requests/:id/status | AUDIT:FINDING_APPROVE |  |
| PUT /audit/findings/:id | AUDIT:EDIT |  |
| PUT /audit/follow-up/:id/status | AUDIT:FINDING_SUPERVISE |  |
| PUT /audit/independence/:id | AUDIT:EDIT |  |
| PUT /audit/independence/:id/review | AUDIT:INDEPENDENCE_REVIEW |  |
| PUT /audit/plans/:id | AUDIT:PLAN_MANAGE |  |
| PUT /audit/plans/:id/items/:itemId | AUDIT:PLAN_MANAGE |  |
| PUT /audit/processes/:id | AUDIT:UNIVERSE_MANAGE |  |
| PUT /audit/program-steps/:stepId | AUDIT:EDIT |  |
| PUT /audit/program-steps/:stepId/result | AUDIT:EDIT |  |
| PUT /audit/programs/:programId | AUDIT:EDIT |  |
| PUT /audit/quality/actions/:id | AUDIT:QUALITY_MANAGE |  |
| PUT /audit/quality/assessments/:id | AUDIT:QUALITY_MANAGE |  |
| PUT /audit/quality/metrics/:id | AUDIT:QUALITY_MANAGE |  |
| PUT /audit/quality/review-items/:itemId | AUDIT:QUALITY_MANAGE |  |
| PUT /audit/risks/:id | AUDIT:UNIVERSE_MANAGE |  |
| PUT /audit/sampling/:id/results | AUDIT:EDIT |  |
| PUT /audit/staff/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| PUT /audit/staff/education/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| PUT /audit/staff/experience/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| PUT /audit/staff/promotion/:id | AUDIT:STAFF_MANAGE |  |
| PUT /audit/staff/training/:id | AUDIT:STAFF_MANAGE veya AUDIT:EDIT |  |
| PUT /audit/team/:id/skills | AUDIT:STAFF_MANAGE |  |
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
| PUT /control/team/:id | CONTROL:STAFF_MANAGE |  |
| PUT /control/team/:id/skills | CONTROL:STAFF_MANAGE |  |
| PUT /control/team/:id/status | CONTROL:STAFF_MANAGE |  |
| PUT /documents/:id | DOCUMENT:MANAGE |  |
| PUT /leaves/team/:id | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| PUT /leaves/team/:id/decision | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| PUT /organization/:id | ADMIN:ORG_MANAGE |  |
| PUT /organization/titles/:id | ADMIN:ORG_MANAGE |  |
| PUT /ozluk/:kisi/deneyimler/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| PUT /ozluk/:kisi/egitimler/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| PUT /ozluk/:kisi/ogrenimler/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| PUT /ozluk/:kisi/sertifikalar/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| PUT /risk/indicators/:kod/limits | RISK:LIMIT_EDIT |  |
| PUT /risk/scenarios/:kod | RISK:LIMIT_EDIT |  |
| PUT /risk/team/:id | RISK:STAFF_MANAGE |  |
| PUT /risk/team/:id/status | RISK:STAFF_MANAGE |  |
| PUT /takvim/tatiller/:id | ADMIN:PARAM_EDIT |  |
| PUT /timesheets/:id | AUDIT:VIEW veya CONTROL:VIEW |  |
| PUT /timesheets/team/decision | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE |  |

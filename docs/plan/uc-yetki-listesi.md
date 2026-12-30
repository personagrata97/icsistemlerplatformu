# Uç ve yetki listesi

Bu liste koddan üretilir, elle düzenlenmez. Yetkilerin adları ve hazır roller `backend/src/auth/permission-catalog.ts` dosyasındadır.

| Uç | Gereken yetki | Birim kullanıcısına açık |
|---|---|---|
| DELETE /admin/roles/:id | ADMIN:ROLE_MANAGE |  |
| DELETE /admin/users/:id | ADMIN:USER_MANAGE |  |
| DELETE /audit/:auditId/communications/:id | AUDIT:EDIT |  |
| DELETE /audit/:auditId/epostalar/:id | AUDIT:EDIT |  |
| DELETE /audit/:auditId/klasorler/:id | AUDIT:EDIT |  |
| DELETE /audit/:auditId/meetings/:id | AUDIT:EDIT |  |
| DELETE /audit/audits/:auditId/team/:memberId | AUDIT:EDIT |  |
| DELETE /audit/evren/oge/:tur/:id | AUDIT:UNIVERSE_MANAGE |  |
| DELETE /audit/kagit-sablonlari/:id | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH |  |
| DELETE /audit/plans/:id/items/:itemId | AUDIT:PLAN_MANAGE |  |
| DELETE /audit/program-steps/:stepId | AUDIT:EDIT |  |
| DELETE /audit/quality/actions/:id | AUDIT:QUALITY_MANAGE |  |
| DELETE /audit/quality/assessments/:id | AUDIT:QUALITY_MANAGE |  |
| DELETE /audit/quality/metrics/:id | AUDIT:QUALITY_MANAGE |  |
| DELETE /audit/raporlar/:id | AUDIT:EXPORT |  |
| DELETE /audit/trash/audits/:id/permanent | AUDIT:DELETE_APPROVE |  |
| DELETE /audit/trash/empty | AUDIT:DELETE_APPROVE |  |
| DELETE /audit/trash/findings/:id/permanent | AUDIT:DELETE_APPROVE |  |
| DELETE /documents/:id | DOCUMENT:DELETE |  |
| DELETE /ekip/:modul/egitimler/:id | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| DELETE /kanit/:id | AUDIT:EDIT veya CONTROL:EDIT veya RISK:EDIT veya SANCTION:CASE_WORK |  |
| DELETE /leaves/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| DELETE /listeler/secenek/:id | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN |  |
| DELETE /organization/:id | ADMIN:ORG_MANAGE |  |
| DELETE /organization/titles/:id | ADMIN:ORG_MANAGE |  |
| DELETE /ozluk/:kisi/:tur/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| DELETE /ozluk/:kisi/fotograf | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| DELETE /risk/balance-sheets/:id | RISK:DELETE |  |
| DELETE /risk/liquidity/:id | RISK:DELETE |  |
| DELETE /risk/scenarios/:kod | RISK:LIMIT_EDIT |  |
| DELETE /takvim/tatiller/:id | ADMIN:PARAM_EDIT |  |
| DELETE /timesheets/:id | AUDIT:VIEW veya CONTROL:VIEW |  |
| GET /admin/roles | ADMIN:ROLE_MANAGE |  |
| GET /admin/roles/:id | ADMIN:ROLE_MANAGE |  |
| GET /admin/users | ADMIN:USER_MANAGE |  |
| GET /admin/users/:id | ADMIN:USER_MANAGE |  |
| GET /admin/users/secenekler | ADMIN:USER_MANAGE |  |
| GET /admin/yetki-talepleri | ADMIN:USER_MANAGE veya ADMIN:ROLE_MANAGE veya ADMIN:ROLE_APPROVE veya AUDIT:ROLE_APPROVE veya CONTROL:ROLE_APPROVE veya RISK:ROLE_APPROVE veya SANCTION:ROLE_APPROVE veya ETHICS:ROLE_APPROVE |  |
| GET /admin/yetki-talepleri/:id | ADMIN:USER_MANAGE veya ADMIN:ROLE_MANAGE veya ADMIN:ROLE_APPROVE veya AUDIT:ROLE_APPROVE veya CONTROL:ROLE_APPROVE veya RISK:ROLE_APPROVE veya SANCTION:ROLE_APPROVE veya ETHICS:ROLE_APPROVE |  |
| GET /alerts | RISK:VIEW |  |
| GET /alerts/:id | RISK:VIEW |  |
| GET /alerts/actions | RISK:VIEW |  |
| GET /alerts/units | RISK:EDIT |  |
| GET /audit/:auditId/belge-talepleri | AUDIT:VIEW |  |
| GET /audit/:auditId/belge-talepleri/secenekler | AUDIT:EDIT |  |
| GET /audit/:auditId/communications | AUDIT:VIEW |  |
| GET /audit/:auditId/epostalar | AUDIT:VIEW |  |
| GET /audit/:auditId/epostalar/:id | AUDIT:VIEW |  |
| GET /audit/:auditId/epostalar/:id/dosya | AUDIT:VIEW |  |
| GET /audit/:auditId/epostalar/:id/ekler/:sira | AUDIT:VIEW |  |
| GET /audit/:auditId/klasorler | AUDIT:VIEW |  |
| GET /audit/:auditId/meetings | AUDIT:VIEW |  |
| GET /audit/:auditId/yazi-taslagi | AUDIT:EDIT |  |
| GET /audit/audits | AUDIT:VIEW veya AUDIT:UNIT_RESPOND | Evet |
| GET /audit/audits/:auditId/program | AUDIT:VIEW |  |
| GET /audit/audits/:auditId/team | AUDIT:VIEW |  |
| GET /audit/audits/:id | AUDIT:VIEW |  |
| GET /audit/audits/:id/history | AUDIT:VIEW |  |
| GET /audit/audits/:id/workflow | AUDIT:VIEW |  |
| GET /audit/belgeler/bulgu/:id/mutabakat | AUDIT:VIEW veya AUDIT:UNIT_RESPOND | Evet |
| GET /audit/belgeler/calisma-kagidi/:id/onay-sayfasi | AUDIT:EXPORT |  |
| GET /audit/belgeler/denetim/:id | AUDIT:EXPORT |  |
| GET /audit/belgeler/denetim/:id/birimler | AUDIT:EXPORT |  |
| GET /audit/belgeler/denetim/:id/calisma-kagitlari | AUDIT:EXPORT |  |
| GET /audit/belgeler/denetim/:id/imza | AUDIT:VIEW |  |
| GET /audit/belgeler/denetim/:id/ozet | AUDIT:VIEW veya AUDIT:UNIT_RESPOND | Evet |
| GET /audit/belgeler/denetim/:id/sorusturma | AUDIT:EXPORT |  |
| GET /audit/belgeler/orneklem | AUDIT:EXPORT |  |
| GET /audit/belgeler/plan/:id | AUDIT:VIEW |  |
| GET /audit/belgeler/test-adimi/:id | AUDIT:EXPORT |  |
| GET /audit/company-documents | DOCUMENT:VIEW |  |
| GET /audit/company-documents/:id | DOCUMENT:VIEW |  |
| GET /audit/company-documents/:id/download | DOCUMENT:VIEW |  |
| GET /audit/company-documents/by-unit | DOCUMENT:VIEW |  |
| GET /audit/company-documents/expiring | DOCUMENT:VIEW |  |
| GET /audit/company-documents/references | DOCUMENT:VIEW |  |
| GET /audit/conciliation | AUDIT:VIEW |  |
| GET /audit/ekip-uygunlugu | AUDIT:CREATE veya AUDIT:EDIT |  |
| GET /audit/ethics | ETHICS:VIEW_ALL veya ETHICS:VIEW_ASSIGNED |  |
| GET /audit/ethics/:id | ETHICS:VIEW_ALL veya ETHICS:VIEW_ASSIGNED |  |
| GET /audit/ethics/:id/adaylar | ETHICS:ASSIGN |  |
| GET /audit/ethics/:id/baglanabilir | ETHICS:INVESTIGATE |  |
| GET /audit/ethics/:id/yetkililer | ETHICS:ASSIGN |  |
| GET /audit/ethics/konular | Herkese açık |  |
| GET /audit/ethics/query | Herkese açık |  |
| GET /audit/evidence/chain/:bulguId | AUDIT:VIEW |  |
| GET /audit/evren | AUDIT:VIEW |  |
| GET /audit/evren/:id | AUDIT:VIEW |  |
| GET /audit/evren/:id/alinabilir | AUDIT:UNIVERSE_MANAGE |  |
| GET /audit/evren/:id/surecler | AUDIT:VIEW |  |
| GET /audit/evren/eklenebilir | AUDIT:UNIVERSE_MANAGE |  |
| GET /audit/evren/kontroller | AUDIT:VIEW |  |
| GET /audit/evren/secim | AUDIT:VIEW |  |
| GET /audit/extension-requests | AUDIT:VIEW |  |
| GET /audit/finding-candidates | AUDIT:CREATE |  |
| GET /audit/findings | AUDIT:VIEW |  |
| GET /audit/findings/:findingId/conciliation-messages | AUDIT:VIEW |  |
| GET /audit/findings/:id | AUDIT:VIEW |  |
| GET /audit/findings/:id/teblig-alicilari | AUDIT:EDIT |  |
| GET /audit/findings/:id/workflow | AUDIT:VIEW |  |
| GET /audit/findings/check-repeat | AUDIT:VIEW |  |
| GET /audit/follow-up | AUDIT:VIEW |  |
| GET /audit/independence | AUDIT:INDEPENDENCE_REVIEW |  |
| GET /audit/independence/:id | AUDIT:VIEW |  |
| GET /audit/independence/:id/belge | AUDIT:VIEW |  |
| GET /audit/independence/my | AUDIT:VIEW |  |
| GET /audit/independence/my/status | AUDIT:VIEW |  |
| GET /audit/kagit-sablonlari | AUDIT:VIEW |  |
| GET /audit/kagit-sablonlari/:id/dosya | AUDIT:VIEW |  |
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
| GET /audit/sampling | AUDIT:VIEW |  |
| GET /audit/sampling/:id | AUDIT:VIEW |  |
| GET /audit/sampling/hazirlik | AUDIT:EDIT |  |
| GET /audit/sampling/kurallar | AUDIT:VIEW |  |
| GET /audit/trash/audits | AUDIT:DELETE_APPROVE |  |
| GET /audit/trash/findings | AUDIT:DELETE_APPROVE |  |
| GET /audit/workpapers/:auditId | AUDIT:VIEW |  |
| GET /audit/workpapers/:id/dosya | AUDIT:VIEW |  |
| GET /auth/me | Oturum yeterli | Evet |
| GET /contracts | RISK:VIEW |  |
| GET /contracts/:no | RISK:VIEW |  |
| GET /control/actions | CONTROL:VIEW |  |
| GET /control/assessments | CONTROL:VIEW |  |
| GET /control/assessments/:id | CONTROL:VIEW |  |
| GET /control/assessments/units | CONTROL:ASSESSMENT_REVIEW |  |
| GET /control/deficiencies | CONTROL:VIEW |  |
| GET /control/deficiencies/:id | CONTROL:VIEW |  |
| GET /control/inventory | CONTROL:VIEW |  |
| GET /control/inventory/:id | CONTROL:VIEW |  |
| GET /control/inventory/components | CONTROL:VIEW |  |
| GET /control/inventory/form | CONTROL:CREATE veya CONTROL:EDIT |  |
| GET /control/inventory/library | CONTROL:CREATE |  |
| GET /control/inventory/risk-map | CONTROL:VIEW |  |
| GET /control/tests | CONTROL:VIEW |  |
| GET /control/tests/:id | CONTROL:VIEW |  |
| GET /control/units | CONTROL:DEFICIENCY_DECIDE |  |
| GET /devir/:modul/:kisiId | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| GET /documents | DOCUMENT:VIEW |  |
| GET /documents/:id/dosya | DOCUMENT:VIEW |  |
| GET /documents/:id/surumler | DOCUMENT:VIEW |  |
| GET /ekip/:modul | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| GET /ekip/:modul/:id/yetkinlikler | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| GET /ekip/:modul/egitimler | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| GET /ekip/:modul/kisiler | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW veya ETHICS:ASSIGN |  |
| GET /ekip/:modul/roller | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| GET /ekip/:modul/takvim | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| GET /ekip/:modul/yetkinlikler | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| GET /eposta/baglanti | ADMIN:PARAM_EDIT |  |
| GET /eposta/giden | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN veya RISK:STAFF_MANAGE |  |
| GET /eposta/metinler | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN veya RISK:STAFF_MANAGE |  |
| GET /eposta/metinler/:kod | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN veya RISK:STAFF_MANAGE |  |
| GET /governance/config | Oturum yeterli | Evet |
| GET /governance/versions | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya ADMIN:PARAM_EDIT |  |
| GET /governance/versions/:id | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya ADMIN:PARAM_EDIT |  |
| GET /health | Herkese açık |  |
| GET /health/ready | Herkese açık |  |
| GET /is-akislari | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:PARAM_EDIT |  |
| GET /is-akislari/:kod | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:PARAM_EDIT |  |
| GET /jobs/:jobId | Oturum yeterli |  |
| GET /kanit/:id/file | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:CASE_WORK veya SANCTION:CASE_DECIDE |  |
| GET /kurum/kimlik | Herkese açık |  |
| GET /kurum/logo | Herkese açık |  |
| GET /kurum/simge | Herkese açık |  |
| GET /kurum/tema.css | Herkese açık |  |
| GET /leaves/preview | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| GET /leaves/team | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| GET /leaves/team/:id/impact | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| GET /leaves/team/:userId | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| GET /listeler | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN |  |
| GET /listeler/:kod | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN |  |
| GET /listeler/secenekler | Oturum yeterli |  |
| GET /logs | AUDIT:LOG_VIEW veya CONTROL:LOG_VIEW veya RISK:LOG_VIEW veya SANCTION:LOG_VIEW veya ADMIN:LOG_VIEW |  |
| GET /logs/verify | AUDIT:LOG_VIEW veya CONTROL:LOG_VIEW veya RISK:LOG_VIEW veya SANCTION:LOG_VIEW veya ADMIN:LOG_VIEW |  |
| GET /notifications | Oturum yeterli | Evet |
| GET /notifications/unread-count | Oturum yeterli | Evet |
| GET /numaralar | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN |  |
| GET /organization/kisiler | ADMIN:ORG_MANAGE |  |
| GET /organization/titles | Oturum yeterli |  |
| GET /organization/titles/yonetim | ADMIN:ORG_MANAGE |  |
| GET /organization/units | Oturum yeterli |  |
| GET /organization/yonetim | ADMIN:ORG_MANAGE |  |
| GET /ozluk/:kisi | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| GET /ozluk/:kisi/belgeler/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| GET /ozluk/:kisi/egitimler/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| GET /portal/assessments | CONTROL:UNIT_RESPOND | Evet |
| GET /portal/assessments/:id | CONTROL:UNIT_RESPOND | Evet |
| GET /portal/belge-talepleri | AUDIT:UNIT_RESPOND | Evet |
| GET /portal/belge-talepleri/:id/dosyalar/:dosyaId | AUDIT:UNIT_RESPOND | Evet |
| GET /portal/items | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| GET /portal/items/:kaynak/:id | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| GET /portal/items/:kaynak/:id/evidence/:kanitId | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| GET /portal/items/:kaynak/:id/risk-acceptance | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND | Evet |
| GET /portal/risk-acceptances | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND | Evet |
| GET /portal/risk-acceptances/:id | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND | Evet |
| GET /portal/risk-acceptances/:id/form | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND | Evet |
| GET /profile/me | Oturum yeterli | Evet |
| GET /profile/me/kutlamalar | Oturum yeterli | Evet |
| GET /profile/me/workspace/:modul | Oturum yeterli | Evet |
| GET /risk-acceptances | RISK:VIEW |  |
| GET /risk-acceptances/:id | RISK:VIEW |  |
| GET /risk-acceptances/:id/form | RISK:VIEW veya AUDIT:VIEW veya CONTROL:VIEW |  |
| GET /risk-acceptances/record/:kaynak/:kayitId | AUDIT:VIEW veya CONTROL:VIEW |  |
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
| GET /sanction/cases | SANCTION:CASE_WORK veya SANCTION:CASE_DECIDE |  |
| GET /sanction/cases/:id | SANCTION:CASE_WORK veya SANCTION:CASE_DECIDE |  |
| GET /sanction/cases/:id/pdf | SANCTION:CASE_WORK veya SANCTION:CASE_DECIDE |  |
| GET /sanction/cases/:id/receipt | SANCTION:CASE_WORK veya SANCTION:CASE_DECIDE |  |
| GET /sanction/cases/form | SANCTION:CASE_WORK veya SANCTION:CASE_DECIDE |  |
| GET /sanction/cases/scenarios | SANCTION:CASE_WORK veya SANCTION:CASE_DECIDE |  |
| GET /sanction/customer-risks | SANCTION:VIEW |  |
| GET /sanction/dashboard | SANCTION:VIEW |  |
| GET /sanction/history | SANCTION:VIEW |  |
| GET /sanction/lists | SANCTION:VIEW |  |
| GET /sanction/lists/:kod/entities | SANCTION:VIEW |  |
| GET /sanction/lists/:kod/updates | SANCTION:VIEW |  |
| GET /sanction/matches | SANCTION:VIEW |  |
| GET /sanction/matches/:id | SANCTION:VIEW |  |
| GET /sanction/parameters | SANCTION:PARAM_EDIT |  |
| GET /sanction/reviews | SANCTION:VIEW |  |
| GET /sanction/reviews/:id | SANCTION:VIEW |  |
| GET /secure-files/ethics/:filename | Herkese açık |  |
| GET /secure-files/ethics/staff/:filename | ETHICS:VIEW_ALL veya ETHICS:VIEW_ASSIGNED |  |
| GET /secure-files/photos/:filename | Oturum yeterli |  |
| GET /takvim/is-gunu | Oturum yeterli |  |
| GET /takvim/tatiller | ADMIN:PARAM_EDIT |  |
| GET /timesheets | AUDIT:VIEW veya CONTROL:VIEW |  |
| GET /timesheets/audit/:auditId | AUDIT:VIEW |  |
| GET /timesheets/team | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE |  |
| PATCH /admin/roles/:id/yetkiler | ADMIN:ROLE_MANAGE |  |
| PATCH /admin/users/:id/kullanici-adi | ADMIN:USER_MANAGE |  |
| PATCH /admin/users/:id/roller | ADMIN:USER_MANAGE |  |
| PATCH /audit/kvkk/data-subject-requests/:id | ADMIN:PARAM_EDIT |  |
| PATCH /audit/kvkk/retention-policies/:id | ADMIN:PARAM_EDIT |  |
| PATCH /documents/:id | DOCUMENT:MANAGE |  |
| PATCH /notifications/:id/read | Oturum yeterli | Evet |
| PATCH /notifications/read-all | Oturum yeterli | Evet |
| PATCH /profile/me | Oturum yeterli | Evet |
| POST /admin/roles | ADMIN:ROLE_MANAGE |  |
| POST /admin/roles/:id/etkin | ADMIN:ROLE_MANAGE |  |
| POST /admin/roles/:id/onizle | ADMIN:ROLE_MANAGE |  |
| POST /admin/roles/:id/pasif | ADMIN:ROLE_MANAGE |  |
| POST /admin/users | ADMIN:USER_MANAGE |  |
| POST /admin/users/:id/etkin | ADMIN:USER_MANAGE |  |
| POST /admin/users/:id/kilit-ac | ADMIN:USER_MANAGE |  |
| POST /admin/users/:id/onizle | ADMIN:USER_MANAGE |  |
| POST /admin/users/:id/oturum-kapat | ADMIN:USER_MANAGE |  |
| POST /admin/users/:id/pasif | ADMIN:USER_MANAGE |  |
| POST /admin/users/:id/sifre | ADMIN:USER_MANAGE |  |
| POST /admin/users/:id/sirket-hesabi | ADMIN:USER_MANAGE |  |
| POST /admin/users/:id/yanit-yetkisi | ADMIN:USER_MANAGE |  |
| POST /admin/yetki-talepleri/:id | ADMIN:USER_MANAGE veya ADMIN:ROLE_MANAGE veya ADMIN:ROLE_APPROVE veya AUDIT:ROLE_APPROVE veya CONTROL:ROLE_APPROVE veya RISK:ROLE_APPROVE veya SANCTION:ROLE_APPROVE veya ETHICS:ROLE_APPROVE |  |
| POST /alerts/:id/actions | RISK:EDIT |  |
| POST /alerts/:id/assign | RISK:EDIT |  |
| POST /alerts/:id/workflow | RISK:VIEW |  |
| POST /alerts/actions/:id/evidence | RISK:EDIT |  |
| POST /audit/:auditId/belge-talepleri | AUDIT:EDIT |  |
| POST /audit/:auditId/belge-talepleri/:id/geri-cek | AUDIT:EDIT |  |
| POST /audit/:auditId/belge-talepleri/:id/iade | AUDIT:EDIT |  |
| POST /audit/:auditId/belge-talepleri/:id/kabul | AUDIT:EDIT |  |
| POST /audit/:auditId/belge-talepleri/:id/kanit | AUDIT:EDIT |  |
| POST /audit/:auditId/communications | AUDIT:EDIT |  |
| POST /audit/:auditId/communications/:id/geri-cek | AUDIT:EDIT |  |
| POST /audit/:auditId/epostalar | AUDIT:EDIT |  |
| POST /audit/:auditId/epostalar/:id/kanit | AUDIT:EDIT |  |
| POST /audit/:auditId/klasorler | AUDIT:EDIT |  |
| POST /audit/:auditId/meetings | AUDIT:EDIT |  |
| POST /audit/audits | AUDIT:CREATE |  |
| POST /audit/audits/:auditId/program | AUDIT:EDIT |  |
| POST /audit/audits/:auditId/team | AUDIT:EDIT |  |
| POST /audit/audits/:id/extension | AUDIT:EDIT |  |
| POST /audit/audits/:id/workflow | AUDIT:VIEW |  |
| POST /audit/belgeler/denetim/:id/imza | AUDIT:AUDIT_APPROVE |  |
| POST /audit/belgeler/denetim/:id/yazi | AUDIT:EDIT |  |
| POST /audit/belgeler/orneklem/:id | AUDIT:EXPORT |  |
| POST /audit/company-documents | DOCUMENT:MANAGE |  |
| POST /audit/company-documents/:id/upload-version | DOCUMENT:MANAGE |  |
| POST /audit/company-documents/:id/version | DOCUMENT:MANAGE |  |
| POST /audit/company-documents/link | AUDIT:EDIT |  |
| POST /audit/company-documents/upload | DOCUMENT:MANAGE |  |
| POST /audit/ethics | Herkese açık |  |
| POST /audit/ethics/:id/ata | ETHICS:ASSIGN |  |
| POST /audit/ethics/:id/belge | ETHICS:INVESTIGATE veya ETHICS:ASSIGN |  |
| POST /audit/ethics/:id/beyan | ETHICS:INVESTIGATE |  |
| POST /audit/ethics/:id/incelemeden-kapat | ETHICS:ASSIGN |  |
| POST /audit/ethics/:id/islem | ETHICS:VIEW_ALL veya ETHICS:VIEW_ASSIGNED |  |
| POST /audit/ethics/:id/kapat | ETHICS:CLOSE |  |
| POST /audit/ethics/:id/mesaj | ETHICS:INVESTIGATE veya ETHICS:ASSIGN |  |
| POST /audit/ethics/:id/not | ETHICS:INVESTIGATE veya ETHICS:ASSIGN |  |
| POST /audit/ethics/:id/sonuc | ETHICS:INVESTIGATE |  |
| POST /audit/ethics/manual | ETHICS:VIEW_ALL veya ETHICS:INVESTIGATE |  |
| POST /audit/ethics/manual/eposta | ETHICS:VIEW_ALL veya ETHICS:INVESTIGATE |  |
| POST /audit/ethics/query/evidence | Herkese açık |  |
| POST /audit/ethics/query/message | Herkese açık |  |
| POST /audit/evren/:id/degerlendir | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/evren/:id/islem | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/evren/:id/kontroller-al | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/evren/:id/onizle | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/evren/:id/surecler | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/evren/birimler | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/evren/konular | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/evren/oge/:tur/:id/geri-al | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/evren/riskler/:id/kontroller | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/evren/surecler/:id/riskler | AUDIT:UNIVERSE_MANAGE |  |
| POST /audit/extension-requests | AUDIT:EDIT |  |
| POST /audit/extension-requests/:id/geri-cek | AUDIT:EDIT |  |
| POST /audit/finding-candidates/dismiss | AUDIT:CREATE |  |
| POST /audit/finding-candidates/finding | AUDIT:CREATE |  |
| POST /audit/findings | AUDIT:CREATE |  |
| POST /audit/findings/:findingId/conciliation-messages | AUDIT:EDIT |  |
| POST /audit/findings/:id/evidence | AUDIT:EDIT |  |
| POST /audit/findings/:id/notify | AUDIT:EDIT |  |
| POST /audit/findings/:id/workflow | AUDIT:VIEW |  |
| POST /audit/findings/check-recurring | AUDIT:VIEW |  |
| POST /audit/independence | AUDIT:EDIT |  |
| POST /audit/independence/:id/karar | AUDIT:INDEPENDENCE_REVIEW |  |
| POST /audit/kagit-sablonlari | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH |  |
| POST /audit/kvkk/data-subject-requests | ADMIN:PARAM_EDIT |  |
| POST /audit/kvkk/retention-policies | ADMIN:PARAM_EDIT |  |
| POST /audit/plans | AUDIT:PLAN_MANAGE |  |
| POST /audit/plans/:id/document | AUDIT:PLAN_MANAGE veya AUDIT:PLAN_APPROVE |  |
| POST /audit/plans/:id/items | AUDIT:PLAN_MANAGE |  |
| POST /audit/plans/:id/workflow | AUDIT:PLAN_MANAGE veya AUDIT:PLAN_APPROVE |  |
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
| POST /audit/sampling | AUDIT:EDIT |  |
| POST /audit/sampling/:id/dogrula | AUDIT:VIEW |  |
| POST /audit/sampling/:id/inceleme | AUDIT:EDIT |  |
| POST /audit/sampling/:id/sonuc | AUDIT:EDIT |  |
| POST /audit/sampling/:id/workflow | AUDIT:VIEW |  |
| POST /audit/sampling/buyukluk | AUDIT:VIEW |  |
| POST /audit/sampling/onizle | AUDIT:EDIT |  |
| POST /audit/trash/audits/:id/restore | AUDIT:DELETE_APPROVE |  |
| POST /audit/trash/findings/:id/restore | AUDIT:DELETE_APPROVE |  |
| POST /audit/workpapers/:auditId | AUDIT:EDIT |  |
| POST /audit/workpapers/:auditId/sablon/:sablonId | AUDIT:EDIT |  |
| POST /audit/workpapers/:id/islem | AUDIT:VIEW |  |
| POST /auth/login | Herkese açık | Evet |
| POST /auth/logout | Oturum yeterli | Evet |
| POST /auth/sifre | Oturum yeterli | Evet |
| POST /control/assessments | CONTROL:ASSESSMENT_REVIEW |  |
| POST /control/assessments/:id/deadline | CONTROL:ASSESSMENT_REVIEW |  |
| POST /control/assessments/:id/workflow | CONTROL:VIEW |  |
| POST /control/deficiencies | CONTROL:CREATE |  |
| POST /control/deficiencies/:id/actions | CONTROL:EDIT |  |
| POST /control/deficiencies/:id/deadline | CONTROL:DEFICIENCY_DECIDE |  |
| POST /control/deficiencies/:id/decision | CONTROL:DEFICIENCY_DECIDE |  |
| POST /control/deficiencies/:id/send | CONTROL:DEFICIENCY_DECIDE |  |
| POST /control/deficiencies/:id/workflow | CONTROL:VIEW |  |
| POST /control/inventory | CONTROL:CREATE |  |
| POST /control/inventory/:id/workflow | CONTROL:VIEW |  |
| POST /control/inventory/library | CONTROL:CREATE |  |
| POST /control/tests | CONTROL:TEST_EXECUTE |  |
| POST /control/tests/:id/evidence | CONTROL:TEST_EXECUTE |  |
| POST /control/tests/:id/workflow | CONTROL:VIEW |  |
| POST /devir/:modul/:kisiId | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| POST /documents | DOCUMENT:MANAGE |  |
| POST /documents/:id/surumler | DOCUMENT:MANAGE |  |
| POST /documents/dayanak | DOCUMENT:VIEW |  |
| POST /ekip/:modul | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| POST /ekip/:modul/egitimler | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| POST /ekip/:modul/egitimler/cakismalar | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| POST /eposta/dene | ADMIN:PARAM_EDIT |  |
| POST /eposta/giden/:id/yeniden | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN veya RISK:STAFF_MANAGE |  |
| POST /eposta/metinler/:kod/onizle | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN veya RISK:STAFF_MANAGE |  |
| POST /governance/config | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya ADMIN:PARAM_EDIT |  |
| POST /governance/config/onizle | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya ADMIN:PARAM_EDIT |  |
| POST /governance/gorsel/:tur | ADMIN:PARAM_EDIT |  |
| POST /governance/ornek-belge | ADMIN:PARAM_EDIT |  |
| POST /governance/versions/:id/geri-cevir | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH |  |
| POST /governance/versions/:id/geri-don | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya ADMIN:PARAM_EDIT |  |
| POST /governance/versions/:id/onayla | AUDIT:GOVERNANCE_PUBLISH |  |
| POST /imza/:id | AUDIT:VIEW veya CONTROL:VIEW |  |
| POST /imza/:id/imzacilar/:imzaId/cikar | AUDIT:AUDIT_APPROVE veya CONTROL:STAFF_MANAGE |  |
| POST /is-akislari/:kod | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:PARAM_EDIT |  |
| POST /is-akislari/:kod/:id/ek-onay | Oturum yeterli |  |
| POST /is-akislari/:kod/onizle | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:PARAM_EDIT |  |
| POST /is-akislari/surumler/:id/geri-cevir | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:PARAM_EDIT |  |
| POST /is-akislari/surumler/:id/onayla | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:PARAM_EDIT |  |
| POST /kanit/:id/invalidate | AUDIT:FINDING_SUPERVISE veya AUDIT:EDIT veya CONTROL:DEFICIENCY_DECIDE veya RISK:ALERT_CLOSE |  |
| POST /kanit/:id/verify | AUDIT:FINDING_SUPERVISE veya AUDIT:EDIT veya CONTROL:DEFICIENCY_DECIDE veya RISK:ALERT_CLOSE |  |
| POST /leaves | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /leaves/team/:userId | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| POST /listeler/:kod | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN |  |
| POST /listeler/bagla | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN |  |
| POST /listeler/secenek/:id/durum | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN |  |
| POST /listeler/secenek/:id/sira | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN |  |
| POST /logs/aktarim | Oturum yeterli | Evet |
| POST /logs/verify | AUDIT:LOG_VIEW veya CONTROL:LOG_VIEW veya RISK:LOG_VIEW veya SANCTION:LOG_VIEW veya ADMIN:LOG_VIEW |  |
| POST /organization | ADMIN:ORG_MANAGE |  |
| POST /organization/:id/etkin | ADMIN:ORG_MANAGE |  |
| POST /organization/:id/pasif | ADMIN:ORG_MANAGE |  |
| POST /organization/:id/sira | ADMIN:ORG_MANAGE |  |
| POST /organization/bagla | ADMIN:ORG_MANAGE |  |
| POST /organization/ornek | ADMIN:ORG_MANAGE |  |
| POST /organization/titles | ADMIN:ORG_MANAGE |  |
| POST /organization/titles/:id/durum | ADMIN:ORG_MANAGE |  |
| POST /organization/titles/:id/sira | ADMIN:ORG_MANAGE |  |
| POST /organization/titles/bagla | ADMIN:ORG_MANAGE |  |
| POST /organization/titles/ornek | ADMIN:ORG_MANAGE |  |
| POST /ozluk/:kisi/deneyimler | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /ozluk/:kisi/egitimler | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /ozluk/:kisi/egitimler/:id/karar | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /ozluk/:kisi/egitimler/:id/katilim | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /ozluk/:kisi/fotograf | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /ozluk/:kisi/gorevler | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /ozluk/:kisi/ogrenimler | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /ozluk/:kisi/ozgecmis | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /ozluk/:kisi/sertifikalar | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /ozluk/:kisi/sertifikalar/:id/belge | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| POST /portal/belge-talepleri/:id/dosyalar | AUDIT:UNIT_RESPOND | Evet |
| POST /portal/belge-talepleri/:id/verilemiyor | AUDIT:UNIT_RESPOND | Evet |
| POST /portal/findings/:id/complete | AUDIT:UNIT_RESPOND | Evet |
| POST /portal/findings/:id/extension | AUDIT:UNIT_RESPOND | Evet |
| POST /portal/findings/:id/extension/:talepId/geri-cek | AUDIT:UNIT_RESPOND | Evet |
| POST /portal/items/:kaynak/:id/actions | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| POST /portal/items/:kaynak/:id/evidence | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| POST /portal/items/:kaynak/:id/response | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND veya RISK:UNIT_RESPOND | Evet |
| POST /portal/items/:kaynak/:id/risk-acceptance | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND | Evet |
| POST /portal/risk-acceptances/:id/workflow | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND | Evet |
| POST /profile/me/kutlamalar/goruldu | Oturum yeterli | Evet |
| POST /profile/me/kutlamalar/tebrik | Oturum yeterli | Evet |
| POST /risk-acceptances/:id/workflow | RISK:VIEW veya AUDIT:FINDING_APPROVE veya CONTROL:DEFICIENCY_DECIDE |  |
| POST /risk/balance-sheets | RISK:DATA_UPLOAD |  |
| POST /risk/import | RISK:DATA_UPLOAD |  |
| POST /risk/import/check | RISK:DATA_UPLOAD |  |
| POST /risk/indicators/calculate | RISK:CALCULATE |  |
| POST /risk/liquidity | RISK:DATA_UPLOAD |  |
| POST /risk/scenarios | RISK:LIMIT_EDIT |  |
| POST /sanction/cases | SANCTION:CASE_WORK |  |
| POST /sanction/cases/:id/decision | SANCTION:CASE_DECIDE |  |
| POST /sanction/cases/:id/evidence | SANCTION:CASE_WORK |  |
| POST /sanction/cases/:id/notes | SANCTION:CASE_WORK veya SANCTION:CASE_DECIDE |  |
| POST /sanction/cases/:id/proposal | SANCTION:CASE_WORK |  |
| POST /sanction/cases/:id/report | SANCTION:CASE_DECIDE |  |
| POST /sanction/cases/:id/workflow | SANCTION:CASE_WORK veya SANCTION:CASE_DECIDE |  |
| POST /sanction/cases/scan | SANCTION:CASE_WORK |  |
| POST /sanction/customer-risks/refresh | SANCTION:SCREEN |  |
| POST /sanction/ic-bildirim | Oturum yeterli | Evet |
| POST /sanction/lists/check | SANCTION:LIST_UPDATE |  |
| POST /sanction/lists/custom/entities | SANCTION:LIST_UPDATE |  |
| POST /sanction/lists/custom/entities/:id/remove | SANCTION:LIST_UPDATE |  |
| POST /sanction/lists/import | SANCTION:LIST_UPDATE |  |
| POST /sanction/matches/:id/decision | SANCTION:MATCH_DECIDE |  |
| POST /sanction/matches/:id/workflow | SANCTION:VIEW |  |
| POST /sanction/parameters/:kod | SANCTION:PARAM_EDIT |  |
| POST /sanction/parameters/:kod/approve | SANCTION:PARAM_EDIT |  |
| POST /sanction/parameters/:kod/preview | SANCTION:PARAM_EDIT |  |
| POST /sanction/parameters/:kod/reject | SANCTION:PARAM_EDIT |  |
| POST /sanction/parameters/:kod/withdraw | SANCTION:PARAM_EDIT |  |
| POST /sanction/query | SANCTION:SCREEN |  |
| POST /sanction/reviews | SANCTION:MATCH_DECIDE |  |
| POST /sanction/reviews/:id/evidence | SANCTION:MATCH_DECIDE |  |
| POST /sanction/reviews/:id/result | SANCTION:MATCH_DECIDE |  |
| POST /sanction/reviews/:id/workflow | SANCTION:VIEW |  |
| POST /sanction/screening/customer/:id | SANCTION:SCREEN |  |
| POST /sanction/screening/portfolio | SANCTION:SCREEN |  |
| POST /takvim/tatiller | ADMIN:PARAM_EDIT |  |
| POST /takvim/tatiller/onay/:yil | ADMIN:PARAM_EDIT |  |
| POST /timesheets | AUDIT:VIEW veya CONTROL:VIEW |  |
| POST /timesheets/submit | AUDIT:VIEW veya CONTROL:VIEW |  |
| PUT /admin/roles/:id | ADMIN:ROLE_MANAGE |  |
| PUT /admin/users/:id | ADMIN:USER_MANAGE |  |
| PUT /alerts/actions/:id | RISK:ALERT_CLOSE |  |
| PUT /alerts/actions/:id/status | RISK:ALERT_CLOSE |  |
| PUT /audit/:auditId/belge-talepleri/:id | AUDIT:EDIT |  |
| PUT /audit/:auditId/communications/:id | AUDIT:EDIT |  |
| PUT /audit/:auditId/klasorler/:id | AUDIT:EDIT |  |
| PUT /audit/:auditId/meetings/:id | AUDIT:EDIT |  |
| PUT /audit/audits/:auditId/team/:memberId | AUDIT:EDIT |  |
| PUT /audit/audits/:id | AUDIT:EDIT |  |
| PUT /audit/conciliation/:objectionId/decide | AUDIT:FINDING_APPROVE |  |
| PUT /audit/conciliation/:objectionId/opinion | AUDIT:EDIT |  |
| PUT /audit/ethics/:id | ETHICS:ASSIGN |  |
| PUT /audit/ethics/:id/gizlenenler | ETHICS:ASSIGN |  |
| PUT /audit/evren/:id | AUDIT:UNIVERSE_MANAGE |  |
| PUT /audit/evren/kontroller/:id | AUDIT:UNIVERSE_MANAGE |  |
| PUT /audit/evren/riskler/:id | AUDIT:UNIVERSE_MANAGE |  |
| PUT /audit/evren/surecler/:id | AUDIT:UNIVERSE_MANAGE |  |
| PUT /audit/extension-requests/:id/status | AUDIT:FINDING_APPROVE |  |
| PUT /audit/findings/:id | AUDIT:EDIT |  |
| PUT /audit/follow-up/:id | AUDIT:FINDING_SUPERVISE veya AUDIT:EDIT |  |
| PUT /audit/follow-up/:id/status | AUDIT:FINDING_SUPERVISE veya AUDIT:EDIT |  |
| PUT /audit/kagit-sablonlari/:id | AUDIT:GOVERNANCE_EDIT veya AUDIT:GOVERNANCE_PUBLISH |  |
| PUT /audit/plans/:id | AUDIT:PLAN_MANAGE |  |
| PUT /audit/plans/:id/items/:itemId | AUDIT:PLAN_MANAGE |  |
| PUT /audit/program-steps/:stepId | AUDIT:EDIT |  |
| PUT /audit/program-steps/:stepId/result | AUDIT:EDIT |  |
| PUT /audit/programs/:programId | AUDIT:EDIT |  |
| PUT /audit/quality/actions/:id | AUDIT:QUALITY_MANAGE |  |
| PUT /audit/quality/assessments/:id | AUDIT:QUALITY_MANAGE |  |
| PUT /audit/quality/metrics/:id | AUDIT:QUALITY_MANAGE |  |
| PUT /audit/quality/review-items/:itemId | AUDIT:QUALITY_MANAGE |  |
| PUT /audit/workpapers/:id/dosya | AUDIT:EDIT |  |
| PUT /control/actions/:id | CONTROL:DEFICIENCY_DECIDE |  |
| PUT /control/actions/:id/status | CONTROL:DEFICIENCY_DECIDE |  |
| PUT /control/deficiencies/:id | CONTROL:CREATE veya CONTROL:EDIT |  |
| PUT /control/inventory/:id | CONTROL:EDIT |  |
| PUT /control/tests/:id | CONTROL:TEST_EXECUTE |  |
| PUT /ekip/:modul/:id | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| PUT /ekip/:modul/:id/durum | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| PUT /ekip/:modul/:id/yetkinlikler | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| PUT /ekip/:modul/egitimler/:id | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| PUT /ekip/:modul/egitimler/:id/katilim | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| PUT /eposta/metinler/:kod | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN veya RISK:STAFF_MANAGE |  |
| PUT /leaves/team/:id | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| PUT /leaves/team/:id/decision | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE veya RISK:STAFF_MANAGE veya SANCTION:MATCH_APPROVE |  |
| PUT /listeler/secenek/:id | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN |  |
| PUT /numaralar/:anahtar | ADMIN:PARAM_EDIT veya AUDIT:GOVERNANCE_PUBLISH veya CONTROL:STAFF_MANAGE veya SANCTION:PARAM_EDIT veya ETHICS:ASSIGN |  |
| PUT /organization/:id | ADMIN:ORG_MANAGE |  |
| PUT /organization/titles/:id | ADMIN:ORG_MANAGE |  |
| PUT /ozluk/:kisi/deneyimler/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| PUT /ozluk/:kisi/egitimler/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| PUT /ozluk/:kisi/gorevler/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| PUT /ozluk/:kisi/ogrenimler/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| PUT /ozluk/:kisi/sertifikalar/:id | AUDIT:VIEW veya CONTROL:VIEW veya RISK:VIEW veya SANCTION:VIEW |  |
| PUT /portal/assessments/:id | CONTROL:UNIT_RESPOND | Evet |
| PUT /portal/risk-acceptances/:id | AUDIT:UNIT_RESPOND veya CONTROL:UNIT_RESPOND | Evet |
| PUT /risk/indicators/:kod/limits | RISK:LIMIT_EDIT |  |
| PUT /risk/scenarios/:kod | RISK:LIMIT_EDIT |  |
| PUT /sanction/cases/:id | SANCTION:CASE_WORK |  |
| PUT /sanction/cases/:id/dossier | SANCTION:CASE_WORK |  |
| PUT /sanction/cases/:id/report | SANCTION:CASE_DECIDE |  |
| PUT /sanction/reviews/:id | SANCTION:MATCH_DECIDE |  |
| PUT /takvim/tatiller/:id | ADMIN:PARAM_EDIT |  |
| PUT /timesheets/:id | AUDIT:VIEW veya CONTROL:VIEW |  |
| PUT /timesheets/team/decision | AUDIT:STAFF_MANAGE veya CONTROL:STAFF_MANAGE |  |

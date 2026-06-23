-- ================================================================
-- TPRM Seed Script — Full Supplier Evaluation Demo
-- ----------------------------------------------------------------
-- Supplier : NovaSec Cloud Solutions  (IT / SaaS / New)
-- Client   : Horizon Financial Group  (Banking, grande_entreprise)
-- Result   : Composite score 73/100 · Medium risk · Approved
-- ================================================================
-- HOW TO RUN
--   1. Open Supabase Dashboard → SQL Editor
--   2. Replace 'YOUR_USER_UUID' below with your auth.users.id
--      (find it in Authentication → Users in the Supabase dashboard)
--   3. Click "Run" — the script is idempotent (safe to re-run)
-- ================================================================

DO $$
DECLARE
  -- ⚠️  CHANGE THIS to your own auth.users.id
  v_evaluator_id   UUID := 'YOUR_USER_UUID'::UUID;

  -- Fixed UUIDs — makes the script idempotent
  v_client_id      UUID := 'a0000000-cafe-babe-0001-000000000001';
  v_supplier_id    UUID := 'b0000000-cafe-babe-0001-000000000002';
  v_evaluation_id  UUID := 'c0000000-cafe-babe-0001-000000000003';
  v_assessment_id  UUID := 'd0000000-cafe-babe-0001-000000000004';
  v_qr_id          UUID := 'e0000000-cafe-babe-0001-000000000005';

  v_now            TIMESTAMPTZ := '2026-03-15T09:00:00Z';
  v_eval_data      JSONB;
BEGIN

  -- ============================================================
  -- 0. CLEANUP — makes the script safe to re-run
  -- ============================================================
  DELETE FROM public.questionnaire_responses WHERE id = v_qr_id;
  DELETE FROM public.supplier_assessments     WHERE id = v_assessment_id;
  DELETE FROM public.tprm_evaluations         WHERE id = v_evaluation_id;
  DELETE FROM public.suppliers                WHERE id = v_supplier_id;
  DELETE FROM public.clients                  WHERE id = v_client_id;

  -- ============================================================
  -- 1. CLIENT
  -- ============================================================
  INSERT INTO public.clients (
    id, consultant_id,
    name, industry, size, country,
    contact_name, contact_email, notes,
    created_at, updated_at
  ) VALUES (
    v_client_id,
    v_evaluator_id,
    'Horizon Financial Group',
    'financial_services',
    'grande_entreprise',
    'France',
    'Jean-Pierre Moreau',
    'jp.moreau@horizon-finance.example.com',
    'Groupe bancaire régional, 1 500 collaborateurs, assujetti DORA',
    v_now, v_now
  );

  -- ============================================================
  -- 2. SUPPLIER
  -- ============================================================
  INSERT INTO public.suppliers (
    id, client_id,
    name, website, industry, country, size,
    supplier_type, status, is_it_supplier,
    contact_name, contact_email, notes,
    created_at, updated_at
  ) VALUES (
    v_supplier_id,
    v_client_id,
    'NovaSec Cloud Solutions',
    'https://novasec-cloud.io',
    'technology',
    'France',
    'pme',
    'new',
    'approved',
    true,
    'Alice Martin',
    'alice.martin@novasec-cloud.io',
    'Plateforme CRM SaaS cloud (AWS Paris) — contrat 24 mois, 215 utilisateurs',
    v_now, v_now
  );

  -- ============================================================
  -- 3. BUILD evaluation_data JSONB
  --    This is the full EvaluationData TypeScript object serialised.
  --    The app reads every field from here when displaying the report.
  -- ============================================================
  v_eval_data := jsonb_build_object(

    -- ── Metadata ─────────────────────────────────────────────
    'id',              v_evaluation_id::TEXT,
    'supplierId',      v_supplier_id::TEXT,
    'clientId',        v_client_id::TEXT,
    'evaluatorId',     v_evaluator_id::TEXT,
    'createdAt',       '2026-03-15T09:00:00.000Z',
    'updatedAt',       '2026-03-28T14:30:00.000Z',
    'createdBy',       v_evaluator_id::TEXT,
    'status',          'completed',
    'supplierName',    'NovaSec Cloud Solutions',
    'clientName',      'Horizon Financial Group',
    'consultantName',  'Sophie Lefebvre',
    'supplierScenario','new',
    'supplierSector',  'it',

    -- ── Step 1: Service Selection ─────────────────────────────
    'serviceSelection', jsonb_build_object(
      'serviceType',        'cloud_saas',
      'serviceDescription', 'Plateforme CRM SaaS hébergée en cloud public (AWS eu-west-3 Paris). '
                            'Gestion relation client pour 215 commerciaux. '
                            'Traitement de données personnelles et financières clients.',
      'contractValue',      72000,
      'contractDuration',   24,
      'serviceStartDate',   '2026-04-01',
      'renewalDate',        '2028-03-31',
      'numberOfUsers',      215,
      'dataVolumeHandled',  'medium',
      'systemsConcerned',   jsonb_build_array('CRM', 'ERP (lecture seule)', 'Email'),
      'geographicScope',    'national',
      'additionalNotes',    'Hébergement AWS eu-west-3 (France). DPA signé Art.28 RGPD. Sous-traitant: AWS EMEA SARL.'
    ),

    -- ── Step 2: Documents ────────────────────────────────────
    'collectedDocuments', jsonb_build_array(
      jsonb_build_object(
        'documentId',  'iso27001-cert',
        'fileName',    'NovaSec_ISO27001_Certificate_2025.pdf',
        'uploadedAt',  '2026-03-16T10:00:00.000Z',
        'uploadedBy',  v_evaluator_id::TEXT,
        'fileSize',    245678,
        'fileType',    'application/pdf',
        'expiryDate',  '2027-09-15',
        'verified',    true,
        'verifiedBy',  v_evaluator_id::TEXT,
        'notes',       'Certificat ISO 27001:2022 valide jusqu''au 15/09/2027 — organisme Bureau Veritas'
      ),
      jsonb_build_object(
        'documentId',  'gdpr-dpa',
        'fileName',    'NovaSec_GDPR_DPA_Signed_2026.pdf',
        'uploadedAt',  '2026-03-16T10:05:00.000Z',
        'uploadedBy',  v_evaluator_id::TEXT,
        'fileSize',    189432,
        'fileType',    'application/pdf',
        'verified',    true,
        'verifiedBy',  v_evaluator_id::TEXT,
        'notes',       'DPA conforme RGPD Art. 28 — signé le 10/03/2026, inclut clauses contractuelles types'
      ),
      jsonb_build_object(
        'documentId',  'soc2-report',
        'fileName',    'NovaSec_SOC2_TypeII_Report_2025.pdf',
        'uploadedAt',  '2026-03-16T10:10:00.000Z',
        'uploadedBy',  v_evaluator_id::TEXT,
        'fileSize',    512890,
        'fileType',    'application/pdf',
        'expiryDate',  '2026-08-31',
        'verified',    true,
        'verifiedBy',  v_evaluator_id::TEXT,
        'notes',       'Rapport SOC2 Type II — période sept 2024 – août 2025. Aucune exception critique.'
      )
    ),
    'missingDocuments', jsonb_build_array(),

    -- ── Step 3: Questionnaire (50 questions, 100% answer rate) ──
    'questionnaireResponses', jsonb_build_array(
      -- General
      jsonb_build_object('questionId','gen-001','answer','Plateforme CRM SaaS cloud — gestion relation client, pipeline commercial, reporting analytique.',
        'answeredBy','supplier','answeredAt','2026-03-18T09:00:00.000Z','confidence','high'),
      jsonb_build_object('questionId','gen-002','answer','5_10',
        'answeredBy','supplier','answeredAt','2026-03-18T09:01:00.000Z','confidence','high'),
      -- ISS Governance — Risk Management (iss-001 to iss-015)
      jsonb_build_object('questionId','iss-001','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:02:00.000Z','confidence','high','sourceDocument','NovaSec_ISO27001_Certificate_2025.pdf'),
      jsonb_build_object('questionId','iss-002','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:03:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-003','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:04:00.000Z','confidence','high','sourceDocument','NovaSec_ISO27001_Certificate_2025.pdf'),
      jsonb_build_object('questionId','iss-004','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:05:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-005','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:06:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-006','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:07:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-007','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:08:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-008','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:09:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-009','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:10:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-010','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:11:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-011','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:12:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-012','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:13:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-013','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:14:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-014','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:15:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-015','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:16:00.000Z','confidence','high'),
      -- Data Security (iss-016 to iss-021)
      jsonb_build_object('questionId','iss-016','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:17:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-017','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:18:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-018','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:19:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-019','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:20:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-020','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:21:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-021','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:22:00.000Z','confidence','high'),
      -- Asset Inventory (iss-022 to iss-028)
      jsonb_build_object('questionId','iss-022','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:23:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-023','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:24:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-024','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:25:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-025','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:26:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-026','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:27:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-028','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:28:00.000Z','confidence','high'),
      -- Access Control (iss-029 to iss-036)
      jsonb_build_object('questionId','iss-029','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:29:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-030','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:30:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-031','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:31:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-032','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:32:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-033','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:33:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-034','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:34:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-035','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:35:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-036','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:36:00.000Z','confidence','high'),
      -- Passwords (iss-037 to iss-046)
      jsonb_build_object('questionId','iss-037','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:37:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-038','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:38:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-039','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:39:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-040','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:40:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-041','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:41:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-042','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:42:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-043','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:43:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-044','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:44:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-045','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:45:00.000Z','confidence','high'),
      jsonb_build_object('questionId','iss-046','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:46:00.000Z','confidence','high'),
      -- Operational Security (ops-001 to ops-006)
      jsonb_build_object('questionId','ops-001','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:47:00.000Z','confidence','high'),
      jsonb_build_object('questionId','ops-002','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:48:00.000Z','confidence','high'),
      jsonb_build_object('questionId','ops-003','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:49:00.000Z','confidence','high'),
      jsonb_build_object('questionId','ops-004','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:50:00.000Z','confidence','high'),
      jsonb_build_object('questionId','ops-005','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:51:00.000Z','confidence','high'),
      jsonb_build_object('questionId','ops-006','answer',true,'answeredBy','supplier','answeredAt','2026-03-18T09:52:00.000Z','confidence','high')
    ),
    'unansweredQuestions', jsonb_build_array(),

    -- ── Step 4: Criticality Assessments ──────────────────────
    'businessImpact', jsonb_build_object(
      'essentialToContinuity',        true,
      'essentialToContinuityDetails', 'CRM utilisé par 215 commerciaux pour la gestion du pipeline et la relation client. Arrêt = blocage total de l''activité commerciale.',
      'interruptionStopsOperations',  false,
      'interruptionImpactLevel',      'major',
      'financialImpactLevel',         'high',
      'financialImpactPerDay',        15000,
      'estimatedFinancialImpact',     '10 000 € à 20 000 € par jour d''interruption estimés',
      'revenueDependencyPercent',     30,
      'affectedProcesses',            jsonb_build_array('CRM commercial','Suivi pipeline ventes','Support client niveau 2','Reporting direction commerciale')
    ),

    'dataAccess', jsonb_build_object(
      'accessToCustomerData',      true,
      'customerDataTypes',         jsonb_build_array('personal','contact','financial'),
      'customerDataVolume',        'medium',
      'accessToFinancialData',     true,
      'financialDataTypes',        jsonb_build_array('accounts','reports'),
      'accessToConfidentialData',  false,
      'confidentialDataTypes',     jsonb_build_array(),
      'dataSensitivityLevel',      'confidential',
      'dataVolumeAccessed',        'significant',
      'dataProcessingLocation',    'cloud',
      'crossBorderDataTransfer',   false,
      'dataRetentionPeriod',       '3 ans selon politique RGPD'
    ),

    'systemAccess', jsonb_build_object(
      'hasNetworkAccess',           false,
      'networkAccessType',          jsonb_build_array(),
      'hasVpnAccess',               false,
      'vpnAccessLevel',             null,
      'hasSystemIntegration',       true,
      'hasApiIntegration',          true,
      'integrationTypes',           jsonb_build_array('api','crm'),
      'hasAdminAccess',             false,
      'accessToProductionSystems',  false,
      'remoteAccessEnabled',        false,
      'accessLevel',                'limited_write'
    ),

    'operationalDependency', jsonb_build_object(
      'alternativesAvailable',   true,
      'hasAlternatives',         true,
      'numberOfAlternatives',    3,
      'alternativesDetails',     'Salesforce Sales Cloud, HubSpot CRM, Microsoft Dynamics 365 Sales',
      'replacementTimeWeeks',    12,
      'replacementTimeframe',    'medium',
      'replacementComplexity',   'medium',
      'isSingleSourceSupplier',  false,
      'contractDurationMonths',  24,
      'contractualCommitment',   'medium_term',
      'exitClauseExists',        true,
      'transitionPlanExists',    true
    ),

    'regulatoryCompliance', jsonb_build_object(
      'applicableRegulations',       jsonb_build_array('RGPD','ISO 27001','SOC2','DORA'),
      'complianceRequired',          true,
      'supplierCertifications',      jsonb_build_array('ISO 27001:2022','SOC2 Type II','HDS'),
      'certificationsVerified',      true,
      'legalImpactInCaseOfIncident', 'high',
      'legalImpactLevel',            'high',
      'potentialPenalties',          'Amendes RGPD jusqu''à 4% du CA annuel mondial — risque ≈ 2,88 M€',
      'auditRightsInContract',       true,
      'lastAuditDate',               '2025-09-15',
      'auditFindings',               'Aucune non-conformité critique — 3 points d''amélioration mineurs traités'
    ),

    -- ── Step 5: Computed Risk Scores ──────────────────────────
    -- criticalityScore: supplier's inherent criticality (0=low, 100=critical)
    -- IT dimension weights: BI=0.20  DA=0.30  SA=0.20  OD=0.15  RC=0.15
    -- Weighted sum: 72*0.20+68*0.30+42*0.20+38*0.15+65*0.15 = 59.85 → soft-capped ≈ 62
    'criticalityScore', jsonb_build_object(
      'dimensionScores', jsonb_build_object(
        'businessImpact',        72,
        'dataAccess',            68,
        'systemAccess',          42,
        'operationalDependency', 38,
        'regulatoryCompliance',  65
      ),
      'overallScore',     62,
      'criticalityLevel', 'high',
      'riskFactors', jsonb_build_array(
        'Accès aux données personnelles et financières clients (RGPD Art.28)',
        'Intégration API bidirectionnelle avec CRM et ERP interne',
        'Impact financier significatif en cas d''interruption (~15 000 €/j)',
        'Obligation de conformité RGPD et DORA (échéance 17/01/2027)',
        'Délai de remplacement estimé à 12 semaines'
      ),
      'mitigatingFactors', jsonb_build_array(
        'Certificat ISO 27001:2022 valide (Bureau Veritas) — expire 09/2027',
        'Rapport SOC2 Type II disponible — aucune exception critique',
        'DPA signé conforme RGPD Art.28 avec clauses contractuelles types',
        'Hébergement en France (AWS eu-west-3 Paris) — pas de transfert hors UE',
        'Pas d''accès réseau direct ni VPN — API uniquement, accès limité en écriture',
        'Pas d''accès administrateur aux systèmes de production',
        '3 alternatives identifiées (Salesforce, HubSpot, MS Dynamics) — clause de sortie en place'
      ),
      'recommendations', jsonb_build_array(
        'Planifier un audit de sécurité annuel NovaSec',
        'Vérifier la liste des sous-traitants AWS utilisés (Article 28 §2 RGPD)',
        'Mettre en place un test de PRA annuel impliquant NovaSec',
        'Renouveler la vérification des certifications ISO/SOC2 avant expiration'
      )
    ),

    -- compositeRiskScore: final 4-pillar score (0=dangerous, 100=safe)
    -- IT weights: questionnaire=0.40  criticality=0.25  docs=0.15  sanctions=0.20
    -- Score: 84*0.40 + 38*0.25 + 92*0.15 + 80*0.20
    --      = 33.6  + 9.5   + 13.8  + 16.0  = 72.9 → 73
    'compositeRiskScore', jsonb_build_object(
      'overallScore',     73,
      'criticalityLevel', 'medium',
      'pillarScores', jsonb_build_object(
        'questionnaireMaturity',  84,
        'criticalityExposure',    38,
        'documentCompliance',     92,
        'sanctionsIntelligence',  80
      ),
      'pillarWeights', jsonb_build_object(
        'questionnaireMaturity',  0.40,
        'criticalityExposure',    0.25,
        'documentCompliance',     0.15,
        'sanctionsIntelligence',  0.20
      ),
      'categoryBreakdown', jsonb_build_object(
        'iss_governance',       jsonb_build_object('score', 87, 'answeredCount', 42, 'totalCount', 42),
        'operational_security', jsonb_build_object('score', 80, 'answeredCount',  6, 'totalCount',  6),
        'general',              jsonb_build_object('score', 75, 'answeredCount',  2, 'totalCount',  2)
      ),
      'findings', jsonb_build_array(
        'Maturité sécurité élevée — 50/50 questions répondues positivement',
        'Documentation complète et vérifiée : ISO 27001, SOC2 Type II, DPA RGPD',
        'Aucune correspondance identifiée sur les listes de sanctions (UE/OFAC)',
        'Criticité fournisseur modérée (62/100) — exposition sur données clients confidentielles',
        'Pas d''accès réseau direct — surface d''attaque réduite'
      ),
      'recommendations', jsonb_build_array(
        'Maintenir une surveillance trimestrielle',
        'Surveiller le renouvellement des certifications (ISO 27001 expire 09/2027)',
        'Effectuer une revue annuelle des droits d''accès API',
        'Valider la conformité DORA avant le 17/01/2027',
        'Tester annuellement le plan de continuité d''activité'
      ),
      'mitigationPriority',  'medium',
      'monitoringFrequency', 'quarterly',
      'dataCompleteness',    97,
      'confidence', jsonb_build_object(
        'level',   'high',
        'score',   88,
        'factors', jsonb_build_array(
          'Questionnaire complet — 100% de réponses (50/50)',
          'Données criticité entièrement renseignées (5 dimensions)',
          'Documents vérifiés : ISO 27001, SOC2 Type II, DPA',
          'Vérification sanctions effectuée — aucune correspondance'
        )
      )
    ),

    -- ── Step 6: Validation ────────────────────────────────────
    'reviewNotes',   'Évaluation complète et satisfaisante. '
                     'NovaSec présente un niveau de maturité sécurité élevé (ISO 27001:2022 + SOC2 Type II). '
                     'La criticité modérée est liée au traitement de données clients confidentielles. '
                     'Certifications vérifiées. Aucune alerte sanctions. '
                     'Recommandé pour approbation avec surveillance trimestrielle.',
    'reviewedBy',    v_evaluator_id::TEXT,
    'reviewedAt',    '2026-03-28T14:00:00.000Z',
    'approved',      true,
    'approvalNotes', 'Approuvé — Score composite 73/100 (risque MEDIUM, grade B). '
                     'Surveillance trimestrielle obligatoire. '
                     'Réévaluation dans 12 mois ou en cas de changement de périmètre (DORA Article 28).'
  );

  -- ============================================================
  -- 4. TPRM EVALUATION ROW
  -- ============================================================
  INSERT INTO public.tprm_evaluations (
    id, supplier_id, client_id, evaluator_id,
    current_step, evaluation_data,
    status, overall_score, criticality_level,
    created_at, updated_at
  ) VALUES (
    v_evaluation_id,
    v_supplier_id,
    v_client_id,
    v_evaluator_id,
    'completed',
    v_eval_data,
    'approved',
    73,
    'high',            -- criticalityScore.criticalityLevel (supplier inherent criticality)
    v_now,
    '2026-03-28T14:30:00.000Z'
  );

  -- ============================================================
  -- 5. SUPPLIER ASSESSMENT (summary row for dashboard & PDF)
  --    Note: criticality_level enum = 'very_high'|'high'|'medium'|'low'
  --          'critical' from EvaluationData maps to 'very_high' here
  -- ============================================================
  INSERT INTO public.supplier_assessments (
    id, supplier_id,
    assessment_type,
    -- IT security scores
    has_sensitive_data_access, has_critical_system_access,
    has_iso27001, has_soc2,
    vulnerability_management_score,
    security_policy_score,
    access_management_score,
    encryption_score,
    -- Context
    business_criticality, dependency_level, subcontractor_visibility,
    -- Result
    overall_score, criticality_level,
    recommendations,
    status, assessed_by, assessed_at,
    created_at, updated_at
  ) VALUES (
    v_assessment_id,
    v_supplier_id,
    'initial',
    true,    -- has_sensitive_data_access  (customer + financial data)
    false,   -- has_critical_system_access (no network/VPN/admin access)
    true,    -- has_iso27001
    true,    -- has_soc2
    85,      -- vulnerability_management_score
    90,      -- security_policy_score
    88,      -- access_management_score
    82,      -- encryption_score
    'high',                 -- business_criticality
    'medium',               -- dependency_level (alternatives exist)
    'partial',              -- subcontractor_visibility (AWS known, sub-processors partial)
    73,                     -- overall_score
    'high',                 -- criticality_level enum
    ARRAY[
      'Maintenir surveillance trimestrielle obligatoire',
      'Vérifier renouvellement ISO 27001 avant le 15/09/2027',
      'Valider conformité DORA avant le 17/01/2027',
      'Renouveler évaluation TPRM dans 12 mois ou en cas de changement de scope'
    ],
    'completed',
    v_evaluator_id,
    '2026-03-28T14:00:00.000Z',
    v_now,
    '2026-03-28T14:30:00.000Z'
  );

  -- ============================================================
  -- 6. QUESTIONNAIRE RESPONSE TOKEN RECORD
  --    Stores flat key→answer map used by the supplier portal.
  --    The evaluation_data.questionnaireResponses array is the
  --    authoritative source for scoring; this table is for auditing.
  -- ============================================================
  INSERT INTO public.questionnaire_responses (
    id, supplier_id,
    questionnaire_type,
    responses,
    submitted_by, submitted_at, status,
    token,
    supplier_sector, supplier_scenario, service_type,
    tprm_evaluation_id,
    created_at, updated_at
  ) VALUES (
    v_qr_id,
    v_supplier_id,
    'it_security',
    jsonb_build_object(
      -- General
      'gen-001', 'Plateforme CRM SaaS cloud — gestion relation client, pipeline commercial.',
      'gen-002', '5_10',
      -- ISS Governance
      'iss-001', true,  'iss-002', true,  'iss-003', true,  'iss-004', true,  'iss-005', true,
      'iss-006', true,  'iss-007', true,  'iss-008', true,  'iss-009', true,  'iss-010', true,
      'iss-011', true,  'iss-012', true,  'iss-013', true,  'iss-014', true,  'iss-015', true,
      'iss-016', true,  'iss-017', true,  'iss-018', true,  'iss-019', true,  'iss-020', true,
      'iss-021', true,  'iss-022', true,  'iss-023', true,  'iss-024', true,  'iss-025', true,
      'iss-026', true,  'iss-028', true,
      'iss-029', true,  'iss-030', true,  'iss-031', true,  'iss-032', true,  'iss-033', true,
      'iss-034', true,  'iss-035', true,  'iss-036', true,
      'iss-037', true,  'iss-038', true,  'iss-039', true,  'iss-040', true,  'iss-041', true,
      'iss-042', true,  'iss-043', true,  'iss-044', true,  'iss-045', true,  'iss-046', true,
      -- Operational Security
      'ops-001', true,  'ops-002', true,  'ops-003', true,  'ops-004', true,
      'ops-005', true,  'ops-006', true
    ),
    'alice.martin@novasec-cloud.io',
    '2026-03-18T10:00:00.000Z',
    'completed',
    'novasec-demo-seed-token-2026-tprm-fixed',   -- static token for reproducibility
    'it',
    'new',
    'cloud_saas',
    v_evaluation_id,
    v_now,
    '2026-03-18T10:00:00.000Z'
  );

  -- ============================================================
  -- Done
  -- ============================================================
  RAISE NOTICE '';
  RAISE NOTICE '✓ Seed inserted successfully.';
  RAISE NOTICE '  client_id      : %', v_client_id;
  RAISE NOTICE '  supplier_id    : %', v_supplier_id;
  RAISE NOTICE '  evaluation_id  : %', v_evaluation_id;
  RAISE NOTICE '  assessment_id  : %', v_assessment_id;
  RAISE NOTICE '';
  RAISE NOTICE '→ In the app: Suppliers → NovaSec Cloud Solutions → open the supplier → View Report';
  RAISE NOTICE '  Or navigate directly to /suppliers/b0000000-cafe-babe-0001-000000000002';

END $$;

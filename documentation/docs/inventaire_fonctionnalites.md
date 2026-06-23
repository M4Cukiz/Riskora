# Inventaire Complet des Fonctionnalités – Riskora

Ce document constitue la cartographie exhaustive des fonctionnalités présentes dans le code source de la plateforme Riskora. Il décrit rigoureusement **qui** a accès à la plateforme, **ce qu'ils peuvent faire**, et **comment** la logique métier est exécutée en arrière-plan.

---

## 1. Modèle d'Habilitation et Sécurité (Qui fait quoi ?)

L'application repose sur un système d'authentification robuste (Supabase Auth) couplé à des politiques de sécurité de niveau ligne (RLS) pour garantir l'isolation des données (Multi-Tenant).

### Rôles Utilisateurs
1. **Administrateur (`admin`)** 
   - **Accès** : Tableau de bord administrateur (`/admin`).
   - **Fonctionnalités** : Gestion globale du système, consultation des journaux d'activité (`ConsultantLogs.tsx`), gestion des comptes consultants.
2. **Consultant D&A TRUST (`consultant`)**
   - **Accès** : Dashboard principal, Modules d'évaluation, Algorithmes OSINT, Génération de rapports.
   - **Fonctionnalités** : Création de clients, ajout de fournisseurs, lancement et pilotage des évaluations de bout en bout, approbation documentaire, exécution des criblages de sanctions.
3. **Client (`client`)**
   - **Accès** : Portail Client (`/portal`).
   - **Fonctionnalités** : Suivi en temps réel de l'état de ses fournisseurs, consultation du registre des risques de son périmètre (`RiskRegisterPage.tsx`), accès aux rapports finaux, vue sur les plans de remédiation.
4. **Fournisseur / Tiers (Accès Public par Jeton)**
   - **Accès** : Lien sécurisé généré dynamiquement (`/questionnaire/:token`).
   - **Fonctionnalités** : Réponse au questionnaire d'évaluation dynamique, téléversement des preuves documentaires, soumission sécurisée (`QuestionnaireSubmitted.tsx`).

---

## 2. Fonctionnalités Métier (Ce qu'ils peuvent faire)

### A. Gestion du Portefeuille et Onboarding
- **Gestion des Clients** : Création, modification et suivi des contrats clients (`Clients.tsx`, `ClientDetail.tsx`).
- **Alertes de Contrats** : Système d'alerte automatique pour les contrats fournisseurs ou clients arrivant à échéance (`useExpiringContracts.ts`).
- **Onboarding Fournisseur** : Formulaire dédié de création de fournisseur (`CreateSupplierPage.tsx`) et gestion du répertoire (`Suppliers.tsx`).

### B. Moteur d'Évaluation et Questionnaires (Assessment Engine)
- **Calculateur de Criticité** : Avant d'évaluer, l'outil classifie le fournisseur (Faible, Moyen, Fort, Critique) via `criticalityCalculator.ts`.
- **Génération de Questionnaires** : Création de formulaires dynamiques envoyés aux fournisseurs.
- **Validation Documentaire** : Interface permettant au consultant de valider, refuser ou demander des précisions sur les preuves fournies par le tiers (`documentValidator.ts`).

### C. Intelligence Automatisée et Criblage (OSINT & Screening)
*(Ces modules constituent l'algorithme avancé de l'application)*
- **Criblage Sanctions (Sanctions Screening)** : Recherche automatisée du nom du fournisseur et de ses dirigeants dans les bases de sanctions internationales via des API (`sanctionsScreeningService.ts`, `useSanctionsScreening.ts`).
- **Veille Numérique (Web Scraper & Threat Intelligence)** : Un agent intelligent collecte des données publiques, vulnérabilités (CVE) ou alertes réputationnelles concernant le fournisseur (`webScraper.ts`, `threatIntelligenceService.ts`, `intelligenceAgent.ts`).
- **Dashboard Algorithme** : Une vue dédiée (`AlgorithmePage.tsx`) permet au consultant d'exécuter ces scripts manuellement et d'analyser les résultats bruts.

### D. Scoring et Gestion des Risques (GRC Core)
- **Moteur de Scoring** : L'application consolide les réponses au questionnaire, les résultats de l'OSINT et le criblage pour calculer un Score de Risque global (`riskCalculator.ts`).
- **Registre des Risques** : Centralisation des risques identifiés dans un tableau de bord global (`RiskRegisterPage.tsx`).
- **Plan de Remédiation** : Si le score est faible, le consultant génère un plan d'action (`RemediationPlanPage.tsx`) qui est suivi informatiquement (`remediationService.ts`).

### E. Génération de Rapports et Monitoring
- **Export PDF** : Synthèse de l'évaluation, des failles trouvées et du scoring générée automatiquement en PDF professionnel (`pdfGenerator.ts`, `evaluationReportGenerator.ts`).
- **Monitoring Continu** : Suivi des fournisseurs critiques au-delà de l'évaluation initiale (`MonitoringPage.tsx`, `monitoringService.ts`).

### F. Transversal (Fonctions Système)
- **Centre de Notifications** : Alertes temps réel pour le suivi des requêtes (`useNotifications.ts`, `useAnnouncements.ts`).
- **Système d'Emails** : Envoi de notifications email lors de la soumission de questionnaires ou d'invitations (`emailService.ts`).
- **Mode Hors Ligne / Online Status** : L'application détecte si l'utilisateur perd sa connexion (`OfflineBanner.tsx`, `useOnlineStatus.ts`).
- **Palettes de Commande** : Navigation rapide au clavier (`CommandPalette.tsx`).

---

## Conclusion de l'inventaire

La plateforme Riskora intègre un cycle TPRM complet. Elle part de la création administrative d'une relation (Client $\rightarrow$ Fournisseur), automatise la collecte d'information (Questionnaire externe + Web OSINT + API Sanctions), rationalise l'évaluation (Moteur de calcul des scores ISO/DORA), et livre un produit final (Rapport PDF, Plan de remédiation) tout en isolant cryptographiquement l'accès selon 4 niveaux de permissions.

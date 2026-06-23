<div align="center">

<br/>

<img src="public/logo.png" alt="Riskora Logo" width="80" />

<h1>Riskora</h1>

<p><strong>Enterprise Third-Party Risk Management Platform</strong></p>

<p>
  <img alt="Version" src="https://img.shields.io/badge/version-1.0.0-0d6efd?style=flat-square" />
  <img alt="React" src="https://img.shields.io/badge/React-18-61dafb?style=flat-square&logo=react&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178c6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e?style=flat-square&logo=supabase&logoColor=white" />
  <img alt="License" src="https://img.shields.io/badge/license-Proprietary-dc3545?style=flat-square" />
  <img alt="Status" src="https://img.shields.io/badge/status-Production-198754?style=flat-square" />
</p>

<p><em>Streamline your vendor risk assessments with intelligent automation, real-time screening, and audit-ready reporting.</em></p>

<br/>

</div>

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Application Routes](#application-routes)
- [Compliance & Standards](#compliance--standards)
- [Security](#security)
- [Support](#support)
- [License](#license)

---

## Overview

**Riskora** is a full-stack Third-Party Risk Management (TPRM) platform built for cybersecurity consultants, GRC professionals, and their clients. It delivers structured, repeatable, and auditable vendor risk assessments — from initial onboarding through continuous monitoring — within a secure, multi-tenant environment.

The platform serves three audiences simultaneously:

| Audience | Value Delivered |
|----------|----------------|
| **Consultants** | Structured workflows, intelligent scoring, and **active remediation tracking** significantly reduce risk exposure |
| **End Clients** | A dedicated portal for transparent request tracking and scoped supplier visibility |
| **Suppliers** | A frictionless, token-secured questionnaire experience requiring no account creation |

---

## Key Features

### Risk Assessment Engine

A guided, six-step evaluation workflow produces a composite risk score (0–100) across five criticality dimensions:

| Dimension | Description |
|-----------|-------------|
| Business Impact | Revenue and operational exposure |
| Data Access | Sensitivity and volume of data shared |
| System Access | Depth of IT environment integration |
| Operational Dependency | Substitutability and recovery time |
| Regulatory Compliance | Applicable regulatory obligations |

Each dimension is independently weighted, and the final score triggers automatic risk classification (Low / Medium / High / Critical) with recommended remediation actions.

---

### Remediation & Risk Evolution

Beyond static scoring, Riskora enables the proactive management of findings through their entire lifecycle:

- **Automated Remediation Generation**: Key findings from evaluations are automatically transformed into actionable remediation items with assigned priorities and due dates.
- **Inherent vs. Residual Risk Modeling**: A mathematical risk reduction engine that calculates the real-world impact of resolved controls (Max 30pt reduction).
- **Dual-Line Trend Visualization**: Historical tracking of risk evolution, allowing stakeholders to visualize the gap between original (inherent) risk and managed (residual) risk over time.
- **Dynamic Action Management**: Full lifecycle tracking (Open, In Progress, Resolved, Accepted) with keyword-based pillar classification (Sanctions, Compliance, IT Security, etc.).

---

### Dynamic Questionnaire Engine

- Over **1,000 bilingual questions** (French / English)
- Context-aware filtering by **sector**, **scenario**, and **service type** — irrelevant questions are automatically suppressed
- **Per-question evidence upload** for document-level traceability
- Auto-save with real-time synchronization — no data loss on session interruption
- Token-secured public links allow suppliers to respond without platform accounts

---

### Sanctions & Watchlist Screening

Automated fuzzy-match screening against four major international watchlists:

| Watchlist | Authority |
|-----------|-----------|
| SDN List | U.S. OFAC |
| Financial Sanctions | EU FSF |
| Consolidated List | United Nations |
| Debarred Parties | World Bank |

Critical-program matches trigger automatic blocking with a full audit record. False positive workflow included.

---

### Supplier Intelligence (OSINT)

Automated public-source enrichment on every supplier, including:

- Corporate profile (Wikipedia / Wikidata)
- Legal registry cross-reference
- Known data breach exposure (Have I Been Pwned)
- IT supplier classification flag
- Results cached for **90 days** to minimize redundant API calls

---

### Role-Based Access Control

| Role | Scope |
|------|-------|
| **Administrator** | Full platform access · user lifecycle management · audit logs · announcements · support tickets |
| **Consultant** | Client & supplier management · evaluation workflows · remediation tracking · risk trend analysis · questionnaire dispatch · PDF reporting |
| **Client** | Scoped dashboard · request tracking · assigned supplier visibility · consultant contact details |
| **Supplier** | Questionnaire access via time-limited token link (no account required) |

---

### Client Portal

- Self-service access request form — no manual provisioning by consultants
- Real-time request status tracking (Pending → Approved → Active)
- Automatic consultant assignment notification via email
- Scoped data visibility: clients see only their own suppliers and evaluations

---

### Reporting & Export

- One-click **PDF report generation** (jsPDF + autotable) — audit-ready, branded output
- **CSV export** of evaluation history
- Transactional email notifications via Resend (Edge Functions)
- Announcement broadcasts to all platform users from the Admin Console

---

### Admin Console

- Full user lifecycle management with **soft-delete** (deactivation preserves audit trails)
- Real-time activity log across all platform events
- System-wide announcement management
- Support ticket queue
- Platform-wide stats and health overview

---

## Architecture

```
┌────────────────────────────────────────────────────────────────────┐
│                        Riskora Platform                        │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│   Presentation Layer (React 18 + TypeScript + Vite)               │
│   ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│   │  Consultant  │  │    Client    │  │    Admin     │           │
│   │  Dashboard   │  │    Portal    │  │   Console    │           │
│   └──────┬───────┘  └──────┬───────┘  └──────┬───────┘           │
│          │                 │                  │                    │
├──────────┼─────────────────┼──────────────────┼────────────────────┤
│          │                 │                  │                    │
│   Business Logic Layer                                             │
│   ┌──────┴─────────────────┴──────────────────┴──────┐            │
│   │  ┌────────────┐  ┌──────────────┐  ┌──────────┐  │            │
│   │  │    Risk    │  │  Sanctions   │  │  Intel   │  │            │
│   │  │  Scoring   │  │  Screening   │  │  Agent   │  │            │
│   │  └────────────┘  └──────────────┘  └──────────┘  │            │
│   └──────────────────────────┬───────────────────────┘            │
│                              │                                     │
├──────────────────────────────┼─────────────────────────────────────┤
│                              │                                     │
│   Data Layer — Supabase (PostgreSQL + Row Level Security)          │
│   ┌──────────────────────────┴───────────────────────┐            │
│   │  ┌──────────┐  ┌───────────┐  ┌─────────────┐   │            │
│   │  │ Clients  │  │ Suppliers │  │ Evaluations │   │            │
│   │  └──────────┘  └───────────┘  └─────────────┘   │            │
│   │  ┌──────────┐  ┌───────────┐  ┌─────────────┐   │            │
│   │  │  Users   │  │  Watchlist│  │  Audit Logs │   │            │
│   │  └──────────┘  └───────────┘  └─────────────┘   │            │
│   └──────────────────────────────────────────────────┘            │
│                                                                    │
│   Edge Functions (Supabase Deno Runtime)                           │
│   ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│   │ resend-email │  │  send-quest  │  │ validate-doc │           │
│   └──────────────┘  └──────────────┘  └──────────────┘           │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Framework | React 18 + TypeScript | UI and type safety |
| Build Tool | Vite 5 | Fast dev server and bundling |
| Styling | Tailwind CSS + shadcn/ui + Radix UI | Design system |
| State Management | TanStack Query v5 | Server state, caching, sync |
| Forms & Validation | React Hook Form + Zod | Form handling and schema validation |
| Backend / Database | Supabase (PostgreSQL + RLS) | Multi-tenant data layer |
| Authentication | Supabase Auth (JWT) | Secure session management |
| Edge Functions | Supabase Deno Runtime | Email dispatch, document validation |
| Email | Resend | Transactional email delivery |
| PDF Generation | jsPDF + jspdf-autotable | Audit-ready report export |
| Charts | Recharts | Risk score visualizations |
| Routing | React Router v6 | Client-side navigation |
| Testing | Vitest + Testing Library | Unit and component tests |

---

## Getting Started

### Prerequisites

- **Node.js** v18 or later
- **npm** (v9+) or **yarn**
- A **Supabase** project (free tier is sufficient for development)

### Installation

```bash
# 1. Clone the repository
git clone <repository-url>
cd riskora

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
```

Edit `.env` with your Supabase project credentials:

```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-anon-key>
```

```bash
# 4. Apply database migrations
supabase db push

# 5. Start the development server
npm run dev
```

The application will be available at `http://localhost:5173`.

---

### Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Compile and bundle for production |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint across the codebase |
| `npm run test` | Run the full test suite (Vitest) |
| `npm run test:watch` | Run tests in interactive watch mode |
| `npm run import-sanctions` | Import a sanctions CSV into the watchlist table |
| `npm run seed-test-data` | Populate the database with sample data |

---

## Deployment

### Production Build

```bash
npm run build
# Output is written to /dist — deploy as a static site
```

### Supported Hosting Platforms

| Platform | Notes |
|----------|-------|
| **Vercel** | Recommended — zero-config deployment |
| **Netlify** | Supported — configure `_redirects` for SPA routing |
| **AWS Amplify** | Supported |
| **Docker** | Serve `/dist` with nginx or any static file server |

> Ensure all `VITE_*` environment variables are set in your hosting platform's environment configuration before deployment.

---

## Application Routes

### Public Routes

| Route | Description |
|-------|-------------|
| `/presentation` | Marketing landing page |
| `/auth` | Sign-in and sign-up |
| `/portal` | Client self-service access request |
| `/tracking` | Request status tracking (no login required) |
| `/questionnaire/:token` | Supplier questionnaire (token-authenticated) |
| `/support` | Public support page |

### Authenticated Routes

| Route | Roles | Description |
|-------|-------|-------------|
| `/dashboard` | All | Role-aware main dashboard |
| `/profile` | All | User profile and settings |
| `/clients` | Consultant, Admin | Client portfolio management |
| `/clients/:id` | Consultant, Admin | Client detail, suppliers, and evaluations |
| `/clients/:id/create-supplier` | Consultant, Admin | Add a supplier under a client |
| `/suppliers` | Consultant, Admin, Client | Supplier directory |
| `/suppliers/:id` | Consultant, Admin, Client | Supplier detail and intelligence |
| `/evaluate` | Consultant, Admin | Initiate a new risk evaluation |
| `/evaluate/:id` | Consultant, Admin | Step-by-step evaluation wizard |
| `/history` | Consultant, Admin | Completed evaluation history |
| `/admin` | Admin only | Admin console |
| `/admin/:section` | Admin only | Admin console — specific section |

---

## Compliance & Standards

Riskora is architected to support compliance with the following frameworks and regulations:

| Standard | Jurisdiction |
|----------|-------------|
| **Bank Al-Maghrib Circular n°5/W/2025** | Morocco — Third-Party Risk |
| **DGSSI / DNSSI** | Morocco — National Information Security |
| **Law 09-08** | Morocco — Data Protection |
| **ISO 27001:2022** | International — Information Security Management |
| **ISO 27036** | International — Supplier Relationship Security |
| **DORA** | European Union — Digital Operational Resilience |
| **NIS2 Directive** | European Union — Network and Information Security |

---

## Security

| Control | Implementation |
|---------|---------------|
| **Data Isolation** | Row Level Security (RLS) enforced at the database layer — tenants cannot access each other's data |
| **Authentication** | Supabase Auth with JWT — all protected routes require a valid session |
| **Transport Security** | HTTPS enforced end-to-end |
| **Supplier Access** | Time-limited (30-day) signed token links — no account creation required |
| **Audit Trails** | Soft-delete for users; all critical actions logged in the activity log |
| **Edge Function Security** | Service-role key scoped exclusively to Edge Functions; never exposed to the client |

---

## Support

For technical support or licensing inquiries, contact the D&A TRUST team:

- **Email:** ibtissam.benabid@dna-trust.com
- **Website:** [dna-trust.com](https://dna-trust.com)

---

## License

This software is **proprietary and confidential**. Unauthorized reproduction, distribution, or use — in whole or in part — is strictly prohibited without prior written consent from D&A TRUST.

© 2026 D&A TRUST. All rights reserved.

---

<div align="center">

<br/>

**Built and maintained by D&A TRUST**

*Cyber Advisory &nbsp;·&nbsp; Technical Audit & Ethical Hacking &nbsp;·&nbsp; Managed Security Services*

<br/>

[dna-trust.com](https://dna-trust.com)

<br/>

</div>

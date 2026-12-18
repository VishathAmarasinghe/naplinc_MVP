# Project Charter - Enerjobs MVP-1

## 1) Document Control

| Field | Value |
|---|---|
| Project Name | Enerjobs - Energy Sector Job Portal and Knowledge Hub |
| Project Type | New Product Build (MVP-1) |
| Charter Version | 1.0 |
| Date | 2026-04-23 |
| Prepared By | Senior project management review draft |
| Source Baseline | BRD v1.2 (2026-03-30) |
| Sponsor / Product Owner | Przemyslaw Herok |
| Launch Market | Poland |
| MVP Languages | English, Polish |

## 2) Purpose and Business Case

Enerjobs MVP-1 is a vertical hiring and content platform for the energy sector. The project addresses a clear gap where specialized energy jobs are hard to discover on general job boards, leading to low-quality applications and weak employer branding outcomes.

The business case is to validate market fit with a focused launch in Poland by combining:
- niche job discovery,
- employer branding and candidate filtering,
- SEO-led category and region landing pages,
- subscription and promotion monetization.

## 3) Vision

Build the trusted digital destination for energy-sector careers and industry knowledge, starting in Poland and scaling to additional markets.

## 4) Strategic Objectives (Detailed)

### Objective 1: Deliver a production-ready MVP that is operationally stable
- Release a secure web platform with complete role-based journeys for Admin, Employer, and Candidate.
- Ensure business-critical flows (registration, posting, applying, moderation, billing) are tested and accepted before launch.
- Establish observability, incident response, and hypercare ownership to reduce launch risk.

### Objective 2: Build a defensible SEO-led acquisition engine
- Publish indexable category, regional, and category-region landing pages at scale.
- Connect jobs, company pages, and articles with internal linking patterns that strengthen topical authority.
- Improve discoverability for long-tail energy-sector queries in the target market.

### Objective 3: Validate monetization with clear value exchange
- Provide a compelling Free-to-Premium progression with visible feature differentiation.
- Launch paid promotion products with reliable billing and placement logic.
- Track conversion and retention signals to refine the commercial model post-launch.

### Objective 4: Maintain compliance-by-design and trust
- Implement GDPR and cookie consent controls from day one, including auditability.
- Enforce access isolation and sensitive-data handling standards across all modules.
- Operationalize privacy controls (data rights, retention, consent preferences) for support teams.

### Objective 5: Prepare for scale without rebuilding core foundations
- Use modular architecture and taxonomy governance for additional geographies/languages.
- Keep content and metadata structures extensible for future products (training, vendor ecosystems, etc.).
- Define technical and governance guardrails that allow controlled expansion.

## 5) Success Criteria and KPIs

### Delivery and Quality
- Go-live with all Critical and High requirements delivered and accepted.
- No Critical production defects at launch.
- Core workflows verified end-to-end: registration, posting, applying, moderation, subscription, promotion.

### Commercial
- Premium conversion reaches agreed baseline target within first 90 days.
- Paid job promotions process successfully and expire correctly.

### Growth and SEO
- SEO pages are indexed and organic traffic trend is positive post launch.
- Engagement with jobs/articles/company pages improves month over month.

### Compliance and Trust
- Zero confirmed cross-company data leakage incidents.
- Cookie consent decisions logged and auditable.
- GDPR data rights requests are operationally supportable.

> Numeric KPI targets to be finalized at kickoff based on budget and capacity.

## 6) Scope - In Scope (MVP-1)

The following scope is contractually treated as MVP baseline and must be delivered to release quality unless formally changed through Section 17 (Change Control).

### Core Platform
- Role-based authentication and authorization (Admin, Employer, Candidate).
- Role-aware UI and API-level authorization checks.
- Audit events for sign-up, sign-in, and denied access.
- Confirmation email on successful registration.
- Social login reuse where existing integrations are available and approved.

### Employer Capabilities
- Employer profile and public company profile (plan-based feature limits).
- Employer dashboard with listing/application overview and notifications.
- Job lifecycle: create, edit, publish, close, renew, delete.
- Premium features: refresh (7-day cooldown) and paid promote.
- Subscription lifecycle: Free/Premium, upgrade/downgrade/cancel rules.
- Sponsored article creation and resubmission (premium only).
- Subscription-aware limits:
  - Free: max 1 active listing, 30-day listing duration, limited company branding/profile.
  - Premium: up to 10 active listings, 60-day listing duration, enhanced branding/profile, analytics access.
- Application channels:
  - Internal apply form (platform capture).
  - External apply URL with validation and new-tab redirect behavior.

### Candidate Capabilities
- Search and filters (category, location, type, experience, keyword).
- Save jobs, job alerts, and expiry reminders.
- Internal apply flow plus external apply link support.
- Candidate profile and personalized recommendations by preferred categories.
- Application history view for registered users and confirmation emails for all applicants.
- Persisted saved jobs and applications across sessions.
- One-click profile-assisted apply with editable prefilled data.

### Content, SEO, and Discovery
- Content hub via Sanity CMS.
- Publishing permissions for Admin and Premium employers, with admin approval workflow.
- Dynamic SEO pages: category, regional, and category-by-region.
- Internal linking between articles, job listings, and company profiles.
- Sponsored article moderation states: draft, pending, approved, rejected, resubmitted.
- SEO templates include descriptive copy, FAQ blocks, and relevant internal links.

### Platform Administration
- User and company management.
- Payment management (subscriptions and promotions).
- Article moderation and publishing controls.
- Category taxonomy management (create/edit/disable/delete with usage safeguards).
- Admin profile management.
- Strong category governance as single classification model (no separate tags in MVP).

### Compliance and Localization
- GDPR cookie consent controls and policy pages.
- Privacy and cookie policy accessibility.
- UI localization for English and Polish with preference persistence.
- Non-essential cookies blocked until consent is captured.
- Dynamic content remains in original authoring language (no auto-translation).

### Scope Interfaces (MVP Boundary Clarifications)
- Payments are dependent on third-party gateway uptime and API behavior.
- CMS editorial data model and publishing workflow are managed via Sanity integration.
- Email deliverability depends on provider reputation, domain setup, and anti-spam policies.
- SEO outcomes depend on crawl/index behavior of search engines and content quality cadence.

## 7) Scope - Out of Scope

- Training/certification catalog.
- Equipment knowledge base and vendor directory.
- Newsletter sponsorship and directory promotion products.
- Native mobile apps.
- Real-time messaging/chat.
- AI job matching.

### Explicit Exclusions and Deferrals
- No native mobile app delivery in MVP window.
- No real-time chat/messaging infrastructure.
- No advanced recommendation engine based on behavioral ML.
- No vendor marketplace or equipment catalog module.
- No newsletter sponsorship operations as a productized offering.

## 8) Scope Description by Workstream (Detailed)

### 8.1 Employer Workstream
- Account creation and verification for employer users.
- Company profile setup with subscription-governed visibility/customization.
- Job management with clear state lifecycle: draft, active, expired, closed.
- Renewal, refresh, and promotion controls with eligibility validation and audit trails.
- Dashboard reporting aligned to plan entitlements.

### 8.2 Candidate Workstream
- Discovery across homepage, search, and filtered landing pages.
- Save, unsave, and track jobs from dedicated candidate sections.
- Apply internally with CV upload or externally via company systems.
- Personalized recommendation section for logged-in users based on profile categories.
- Application confirmation communications with recoverability for non-registered applicants.

### 8.3 Admin and Operations Workstream
- Full moderation control over users, companies, and content publication quality.
- Subscription and promotion operational oversight.
- Category taxonomy hygiene and lifecycle management.
- Policy/compliance visibility and operational control support.

### 8.4 Content and SEO Workstream
- Editorial model and publication governance through CMS.
- Public content visibility and sponsored labeling standards.
- Dynamic generation of search landing pages with structured and reusable templates.
- Internal linking and metadata discipline to support indexation and navigation.

## 9) Key Deliverables

1. Production-ready web platform for MVP scope.
2. Payment-enabled subscription and promotion monetization.
3. Sanity-powered content and moderation workflows.
4. SEO landing page generation framework and indexing readiness.
5. GDPR consent mechanism with audit-friendly records.
6. Monitoring, support, and hypercare readiness package.
7. Operational playbooks for support, moderation, subscription exceptions, and incident handling.
8. Launch readiness evidence pack (test reports, risk status, compliance checks, rollback plan).

## 10) Milestones and Indicative Timeline

| Milestone | Exit Criteria | Target Window |
|---|---|---|
| M1 Initiation | Charter approved, governance and baseline confirmed | Week 1-2 |
| M2 Design and Architecture | UX flows, data model, technical design signed off | Week 3-4 |
| M3 Build | Core employer/candidate/admin/content/payment features built | Week 5-12 |
| M4 SIT and UAT | Integrated tests complete, UAT acceptance achieved | Week 13-15 |
| M5 Go-Live | Security/compliance checks passed, launch approved | Week 16 |
| M6 Hypercare | Stabilization, incident triage, KPI baseline published | Week 17-18 |
| M7 Benefits Baseline Review | Initial KPI performance and backlog recommendations approved | Week 20 |

## 11) Budget Framework and Financial Assumptions

### Budget Buckets
- Product and engineering delivery.
- UX/UI and content operations.
- Infrastructure, hosting, CDN, and observability.
- Third-party SaaS (CMS, email, payment services).
- QA, security, and compliance activities.
- Legal policy review and release contingency.

### Revenue Model (MVP)
- Employer Free and Premium plans.
- Additional paid job promotions by duration.
- Premium employer sponsored content.

### Cost Control and Tolerances
- Budget tolerance: +/-10% before mandatory Steering Committee escalation.
- Schedule tolerance: up to 2 weeks on non-critical path items before re-baselining.
- Scope tolerance: no increase to Critical/High scope without approved trade-off.

> Absolute budget numbers are TBD and require sponsor approval after vendor/team rate confirmation.

## 12) Governance and Operating Cadence

### Governance Forums
- **Steering Committee (biweekly):** Sponsor, PM, Tech Lead, Business Lead.
- **Delivery Meeting (weekly):** PM, Engineering, QA, Product, Design, Content, Ops.
- **Go/No-Go Board (pre-launch):** Sponsor, PM, Tech Lead, QA Lead, Compliance representative.

### Decision Rights
- Scope and prioritization: Product Owner with PM and Tech Lead recommendation.
- Budget variance approvals: Sponsor / Steering Committee.
- Launch decision: Go/No-Go Board with Sponsor final approval.

### Escalation Path
1. Workstream Lead -> PM (within 1 business day).
2. PM -> Tech Lead/PO for triage and options.
3. Steering Committee decision for tolerance breaches or strategic impacts.

## 13) RACI (High-Level)

| Workstream | Sponsor/PO | PM | Engineering | QA | Compliance/Legal | Content/Ops |
|---|---|---|---|---|---|---|
| Scope and prioritization | A | R | C | C | C | C |
| Architecture and build | C | C | A/R | C | C | I |
| Test strategy and UAT | C | C | C | A/R | I | C |
| GDPR/cookie compliance | C | C | R | C | A/R | I |
| Content workflow and moderation | C | C | R | C | C | A/R |
| Launch readiness | A | R | R | R | C | C |

Legend: A = Accountable, R = Responsible, C = Consulted, I = Informed

## 14) Assumptions and Dependencies

### Assumptions
- There is sufficient niche demand in Poland for an energy-focused hiring platform.
- Employers will start on Free and convert to Premium for added value.
- SEO and content will become core acquisition channels over time.
- Users have reliable internet/email access for key flows and notifications.

### Dependencies
- Authentication service.
- Email delivery provider.
- Sanity CMS availability and integration.
- Payment integrations (Stripe, Przelewy24, BLIK).
- Hosting/CDN and monitoring stack.
- Legal approval of Privacy/Cookie policy content before go-live.
- Availability of bilingual content QA resources during hardening and UAT.

## 15) Risk Register (Expanded)

| ID | Risk | Cause | Impact | Probability | Mitigation Owner | Preventive Actions | Contingency |
|---|---|---|---|---|---|---|---|
| R1 | SEO pages not indexed effectively | Crawl/indexation issues, weak metadata | High | Medium | Engineering + SEO | Structured data, sitemap QA, URL governance, index monitoring | Manual indexing campaigns, technical SEO hotfix sprint |
| R2 | Cross-company data leakage | Access-control misconfiguration | High | Low-Med | Engineering + Security | Row-level isolation, permission regression suite, access logs | Immediate access lockdown, incident response and notifications |
| R3 | GDPR non-compliance | Incomplete consent/retention controls | High | Medium | Compliance + PM | Privacy-by-design reviews, legal approval, deletion workflows | Temporary feature restriction and remediation release |
| R4 | Payment failures affect revenue | Gateway outages or integration defects | High | Medium | Engineering + Finance Ops | Retry logic, reconciliation jobs, robust error handling | Grace-period policy and manual billing support |
| R5 | Performance degradation under growth | Insufficient caching/scaling strategy | High | Medium | Engineering | Load tests, CDN/cache strategy, performance budgets | Scale-up actions and performance incident war-room |
| R6 | Content quality/linking inconsistency | Missing editorial controls | Medium | Medium | Content Ops + Admin | Mandatory metadata and moderation checklist | Editorial remediation backlog and republishing |
| R7 | Localization quality issues | Incomplete translations, missing fallbacks | Medium | Medium | Product + QA | Bilingual UAT, fallback validation, translation QA gates | Patch translations and issue communication |
| R8 | Promotion sorting/activation defects | Payment-event sync/ranking logic issues | High | Low-Med | Engineering + QA | Event-driven tests, timestamp sort validations, observability | Manual promotion correction and billing adjustment |
| R9 | Candidate personalization failures | Rules mismatch or stale preference data | Medium | Medium | Engineering + QA | Recommendation logic tests, profile sync checks | Fallback to non-personalized feed and bugfix rollout |
| R10 | Cookie consent control failures | Banner logic gaps or script misfires | High | Low-Med | Engineering + Compliance | Consent gating tests across templates/devices | Disable non-essential scripts until fixed |
| R11 | Email delivery degradation | Domain reputation or provider throttling | Medium | Medium | Engineering + Ops | SPF/DKIM/DMARC, queue retries, bounce monitoring | Backup sender routing and support advisories |
| R12 | UAT delay from resource constraints | Limited business tester availability | Medium | Medium | PM + PO | Early UAT planning and named testers | Replan sprint scope and phased acceptance |

## 16) Issue, Assumption, and Dependency Controls (RAID)

### Issue Management
- All delivery-blocking issues logged with owner, severity, target resolution date, and escalation status.
- Critical issues reviewed daily during build/hardening windows.

### Assumption Validation
- Assumptions are reviewed at each milestone gate.
- Invalidated assumptions trigger impact assessment and change-control decision.

### Dependency Tracking
- External dependency health reviewed weekly.
- High-risk dependencies require fallback options before SIT completion.

## 17) Constraints

- MVP is limited to web platform delivery (no native mobile apps).
- Dynamic content is not auto-translated; it remains in author-entered language.
- Category taxonomy is the only classification model in MVP (no tags).
- Promotion activation requires successful payment confirmation.
- Business operations must support moderation, payment exceptions, and user support from launch day.

## 18) Benefits Realization Plan

### Expected Benefits
- Better candidate-job fit for specialized energy roles.
- Lower employer time-to-shortlist due to targeted applications.
- New recurring revenue line via subscriptions and job promotions.
- Improved organic growth resilience through SEO landing architecture and content.

### Benefit Ownership
- Commercial benefits: Product Owner and Business Lead.
- Acquisition benefits: Marketing/SEO Lead.
- Operational efficiency benefits: PM and Operations Lead.

### Measurement Cadence
- Weekly launch-phase tracking for first 8 weeks.
- Monthly reporting to Steering Committee from month 3 onward.

## 19) Quality Management and Acceptance Gates

### Quality Approach
- Shift-left validation on access control, billing events, consent controls, and core workflows.
- Test pyramid coverage: unit, integration, end-to-end, UAT.
- Regression suite mandatory before Go/No-Go.

### Stage Gates
- **Design Gate:** UX flows and data contracts signed off.
- **Build Gate:** all Critical and High stories completed and demo-accepted.
- **SIT Gate:** integration defects triaged and exit criteria met.
- **UAT Gate:** business acceptance signed off by named approvers.
- **Launch Gate:** operational readiness, rollback plan, monitoring, and compliance verified.

## 20) Operational Readiness and Support Model

### Launch Operations Checklist (Minimum)
- Monitoring dashboards and alert thresholds active.
- Incident response contacts and on-call rota confirmed.
- Support workflows defined for account, billing, moderation, and application issues.
- Known limitations documented with user communication templates.
- Rollback plan and release verification checklist approved.

### Hypercare Model
- Hypercare period: first 2 weeks post launch.
- Daily triage on incidents, user pain points, and high-priority defects.
- End-of-hypercare review with stabilization outcomes and residual risk log.

## 21) Communication Plan

| Audience | Format | Frequency | Owner | Output |
|---|---|---|---|---|
| Steering Committee | Status review | Biweekly | PM | Decisions, budget/scope status, major risks |
| Delivery Team | Standup / sync | Weekly (or more frequent as needed) | PM/Tech Lead | Progress, blockers, near-term plan |
| Sponsor/PO | Executive update | Weekly | PM | Milestone confidence, critical issues, changes |
| Business/Content Ops | Working session | Weekly | PM + Content Lead | Editorial pipeline, moderation readiness |
| Launch Stakeholders | Readiness review | Pre-launch | PM | Go/No-Go recommendation |

## 22) Change Control

All changes to MVP baseline (scope, budget, timeline, or acceptance criteria) must:
1. Be logged as a formal change request.
2. Include business rationale, impact analysis, and options.
3. Be reviewed by PM + Tech Lead + Product Owner.
4. Be approved by Steering Committee when tolerance is exceeded.
5. Be reflected in updated baselines and communicated to all impacted teams.

## 23) Acceptance and Sign-Off Criteria

Project phase sign-off requires:
- Functional acceptance for all Critical/High items in baseline scope.
- Passed regression, integration, and role-isolation tests.
- Compliance checks complete for privacy/cookie consent controls.
- Launch readiness checklist completed and approved.
- Open risks accepted explicitly by accountable owners before Go/No-Go.

## 24) Open Items to Finalize at Kickoff

- Numeric KPI targets and first-quarter benchmarks.
- Approved budget values and resource loading model.
- Named owners for PM, Tech Lead, QA Lead, Compliance, and Operations.
- UAT participant list and business acceptance calendar.
- Final launch date and contingency windows.

## 25) Formal Sign-Off

| Role | Name | Signature | Date |
|---|---|---|---|
| Sponsor / Product Owner | Przemyslaw Herok |  |  |
| Project Manager |  |  |  |
| Tech Lead |  |  |  |
| QA Lead |  |  |  |
| Compliance Representative |  |  |  |


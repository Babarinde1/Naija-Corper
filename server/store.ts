import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  BenchmarkItem,
  Channel,
  DecisionRecord,
  DocumentChunk,
  DocumentStatus,
  DocumentTopic,
  EvaluationRun,
  KnowledgeDocument,
  OperationalMetrics,
  SupportAccountConfig,
} from '../src/types/index.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

export const OFFICIAL_LINKS = [
  {
    label: 'Official NYSC Website',
    url: 'https://www.nysc.gov.ng/',
    description: 'Primary public portal for scheme overview, news releases, directives, and state secretariat directories.',
  },
  {
    label: 'Official NYSC Registration Portal',
    url: 'https://portal.nysc.org.ng/',
    description: 'Authenticated portal for mobilisation, call-up letters, green cards, clearance, and relocation requests.',
  },
  {
    label: 'NYSC State Secretariats Directory',
    url: 'https://www.nysc.gov.ng/',
    description: 'Use the official site navigation to locate verified state coordinator offices and Local Government Inspector desks.',
  },
];

interface PersistedAdminAuth {
  passwordHash: string; // salt:scryptHex
  claimedAt: string;
}

interface TelemetryEvent {
  timestamp: string;
  channel: Channel;
  abstained: boolean;
  privacyWarning: boolean;
  hadError: boolean;
  retrievalHit: boolean;
  latencyMs: number;
}

export const DEFAULT_SUPPORT_ACCOUNT: SupportAccountConfig = {
  enabled: true,
  header: 'Guide a corper',
  message:
    'Access on Naija Corper is currently limited because the platform runs on free tiers of API and telephony services. Support the project with any amount in Naira (₦) to help us expand capacity, keep voice calls reliable, and reach more corps members nationwide.',
  bankName: 'OPAY',
  accountNumber: '7013578083',
  accountName: 'Babarinde Johnson',
  updatedAt: '2026-12-27T00:00:00.000Z',
};

interface StoreShape {
  documents: KnowledgeDocument[];
  benchmark: BenchmarkItem[];
  evaluationRuns: EvaluationRun[];
  decisions: DecisionRecord[];
  adminAuth: PersistedAdminAuth | null;
  telemetry: TelemetryEvent[];
  supportAccount: SupportAccountConfig;
}

export function sha256(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex').slice(0, 16);
}

export function chunkDocument(doc: KnowledgeDocument): DocumentChunk[] {
  const sections = doc.rawContent.split(/\n(?=##\s+)/).map((s) => s.trim()).filter(Boolean);
  const chunks: DocumentChunk[] = [];
  let idx = 0;

  for (const section of sections) {
    const lines = section.split('\n');
    const headingLine = lines[0]?.startsWith('## ') ? lines[0].replace(/^##\s+/, '').trim() : doc.title;
    const body = lines[0]?.startsWith('## ') ? lines.slice(1).join('\n').trim() : section;
    if (!body) continue;

    // Split long sections gently by paragraphs with modest overlap window (~95 words)
    const paragraphs = body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    let buffer = '';

    const flush = (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      const tokens = cleaned.split(/\s+/).length;
      chunks.push({
        id: `${doc.id}-c${idx}`,
        documentId: doc.id,
        documentTitle: doc.title,
        topic: doc.topic,
        status: doc.status,
        sectionHeading: headingLine,
        pageReference: null, // Never fabricate page numbers when source is HTML/summary
        chunkIndex: idx,
        text: cleaned,
        sourceUrl: doc.sourceUrl,
        issuingOrganisation: doc.issuingOrganisation,
        effectiveDate: doc.effectiveDate,
        publicationDate: doc.publicationDate,
        tokenCount: tokens,
      });
      idx += 1;
    };

    for (const para of paragraphs) {
      if ((buffer + '\n\n' + para).split(/\s+/).length > 155 && buffer) {
        flush(buffer);
        const tailWords = buffer.split(/\s+/).slice(-25).join(' ');
        buffer = `${tailWords} ${para}`;
      } else {
        buffer = buffer ? `${buffer}\n\n${para}` : para;
      }
    }
    if (buffer) {
      flush(buffer);
    }
  }

  return chunks;
}

function buildSeedDocument(
  partial: Omit<KnowledgeDocument, 'contentHash' | 'ingestionStatus' | 'chunkCount' | 'updatedAt' | 'retrievedAt'>
): KnowledgeDocument {
  const now = '2026-12-24T09:00:00.000Z';
  const base: KnowledgeDocument = {
    ...partial,
    retrievedAt: now,
    contentHash: sha256(partial.rawContent),
    ingestionStatus: 'indexed',
    chunkCount: 0,
    updatedAt: now,
  };
  base.chunkCount = chunkDocument(base).length;
  return base;
}

function createSeedDocuments(): KnowledgeDocument[] {
  return [
    buildSeedDocument({
      id: 'nysc-overview-01',
      title: 'What Is NYSC: History, Purpose, Eligibility and Service Structure',
      issuingOrganisation: 'NYSC Public Information Summary',
      sourceUrl: 'https://www.nysc.gov.ng/',
      documentType: 'official_handbook',
      topic: 'ppa_service_year',
      publicationDate: null,
      effectiveDate: null,
      lastVerifiedAt: '2026-12-24',
      version: '2.0',
      status: 'active',
      summary: 'Comprehensive overview of the National Youth Service Corps (NYSC), including its 1973 founding history, national unity mission, objectives, eligibility and exemption rules, four cardinal stages, duration, and key acronyms.',
      rawContent: `## What NYSC Is and Why It Was Established
The National Youth Service Corps (NYSC) is a mandatory one-year national service programme for eligible Nigerian graduates of accredited tertiary institutions. It was established on 22 May 1973 by Decree No. 24 (now governed by the NYSC Act, Cap N84, Laws of the Federation of Nigeria 2004) under the administration of General Yakubu Gowon. Created in the aftermath of the Nigerian Civil War, the scheme was designed to heal national divisions and involve Nigerian youths in nation-building, reconciliation, reconstruction, and national unity.

## Core Mission and Objectives
The central purpose of NYSC is to foster common ties among Nigerian youths and promote unity across ethnic, religious, and regional lines. Its key objectives include inculcating discipline and leadership values, encouraging graduates to serve in states other than their states of origin to experience Nigeria's cultural diversity, supporting rural and community development, equipping young people with practical entrepreneurship skills through SAED, and contributing skilled manpower to schools, healthcare centres, public agencies, and local enterprises.

## Duration, Eligibility and Exemptions
Full NYSC service lasts 12 months (one year). Participation is generally mandatory for full-time Nigerian graduates (degree or HND holders) from accredited universities, polytechnics, and monotechnics who are under 30 years of age at the date of graduation, whether trained inside Nigeria or abroad. Graduates who were over 30 years old at graduation, or who meet other statutory categories under the NYSC Act such as specified military or paramilitary service, qualify for a Certificate of Exemption. Part-time, distance-learning, and sandwich graduates generally receive a Letter of Exclusion instead of deploying to camp. Exact current eligibility decisions rest solely with NYSC and the graduate's institution.

## Four Cardinal Stages of the Service Year
The NYSC service year is structured into four cardinal stages:
1. Orientation Course: Approximately three weeks in a designated state camp involving registration, platoon assignment, physical drills, citizenship lectures, paramilitary training, cultural activities, and SAED introduction.
2. Primary Assignment: Around 11 months working full time at a Place of Primary Assignment (PPA), such as a school, hospital, ministry, or approved private organisation.
3. Community Development Service (CDS): Weekly group service and optional approved personal projects that benefit the host community.
4. Winding-Up and Passing-Out: Final clearance reviews, passing-out activities, and issuance of the Certificate of National Service (CNS).

## Common NYSC Terms and Acronyms
PCM means Prospective Corps Member. Green Card is the online registration slip confirming biodata. Call-Up Letter shows your state of deployment, camp address, and reporting date. State Code is your unique state and batch identifier. PPA means Place of Primary Assignment. CDS means Community Development Service. SAED means Skill Acquisition and Entrepreneurship Development. LGI means Local Government Inspector. ZIO means Zonal Inspector. POP means Passing-Out Parade. CNS means Certificate of National Service. Allawee is the common informal name for the monthly federal allowance.

## Official Channels and Verification
All official policy updates, batch timetables, mobilisation lists, and deployment letters are published exclusively through the official NYSC website (nysc.gov.ng) and the NYSC portal (portal.nysc.org.ng). Prospective and serving corps members should always verify social media posts or group messages against official announcements before taking action.

## Naija Corper Independence Notice
Naija Corper is an independent educational and research guidance tool. It is not affiliated with or speaking officially for NYSC, and it cannot log into your NYSC dashboard, check your personal deployment status, edit biodata, or submit official applications on your behalf.`,
    }),
    buildSeedDocument({
      id: 'nysc-reg-02',
      title: 'Prospective Corps Members: Registration & Mobilisation Guide',
      issuingOrganisation: 'NYSC Public Portal Guidance',
      sourceUrl: 'https://portal.nysc.org.ng/',
      documentType: 'portal_guide',
      topic: 'registration_mobilisation',
      publicationDate: null,
      effectiveDate: null,
      lastVerifiedAt: '2026-12-24',
      version: '1.2',
      status: 'active',
      summary: 'Public registration steps, required verification checks, biometric thumbprinting, and Senate/Academic Board list rules.',
      rawContent: `## Eligibility and Senate List Verification
Before online registration opens for a mobilisation batch, an institution's Senate or Academic Board submits the approved list of graduating students to NYSC. Prospective corps members (PCMs) should first verify that their name, institution, graduation date, and matriculation details appear accurately on the official Senate List lookup page on the NYSC portal.

## Online Registration Preparation
During the registration window announced by NYSC, candidates prepare an active email address, a reachable Nigerian phone number, a recent white-background passport photograph, and copies of institutional academic credentials. Part-time graduates typically require an exclusion letter where applicable under published scheme rules. Foreign-trained graduates upload evaluated credentials as instructed directly on the official portal.

## Biometric Capture and Document Accuracy
Online registration involves biometric thumbprinting captured at authorised registration points and careful review of names, date of birth, course of study, and class of degree. Errors should be corrected promptly using official correction workflows displayed on the portal before printing the Green Card and Call-Up Letter. Never share your portal password or one-time passwords with anyone.`,
    }),
    buildSeedDocument({
      id: 'nysc-camp-03',
      title: 'Orientation Course & Camp Documentation Checklist',
      issuingOrganisation: 'NYSC Public Orientation Guidance',
      sourceUrl: 'https://www.nysc.gov.ng/',
      documentType: 'official_handbook',
      topic: 'orientation_camp',
      publicationDate: null,
      effectiveDate: null,
      lastVerifiedAt: '2026-12-24',
      version: '1.1',
      status: 'active',
      summary: 'Standard camp entry documentation, induction activities, SAED introduction, and camp safety reminders.',
      rawContent: `## Standard Documents Requested at Orientation Camp
Public NYSC camp checklists generally instruct corps members to arrive with their printed Call-Up Letter, Green Card, statement of result or degree/HND certificate, valid student or institutional ID card, recent passport photographs, and a medical fitness certificate from a government-recognised hospital as specified in current call-up instructions. Always inspect your actual Call-Up Letter for batch-specific requirements and reporting dates.

## Orientation Camp Programme
The orientation course normally runs for approximately three weeks inside the designated state camp. Activities include registration and platoon assignment, morning physical drills, citizenship and leadership lectures, paramilitary parades, cultural events, and Skill Acquisition and Entrepreneurship Development (SAED) sensitisation. At the close of camp, corps members receive their Place of Primary Assignment (PPA) posting letter.

## Reporting Issues in Camp
If you have a medical concern, documentation discrepancy, or safety question during orientation, notify your assigned Platoon Inspector, camp clinic, or the State Coordinator’s desk inside the camp rather than leaving camp without written authorisation.`,
    }),
    buildSeedDocument({
      id: 'nysc-clearance-04',
      title: 'Monthly Clearance & Attendance Verification Procedure',
      issuingOrganisation: 'NYSC Public Service Guidance',
      sourceUrl: 'https://www.nysc.gov.ng/',
      documentType: 'circular',
      topic: 'monthly_clearance',
      publicationDate: null,
      effectiveDate: null,
      lastVerifiedAt: '2026-12-24',
      version: '2.0',
      status: 'active',
      summary: 'Current public procedure for monthly employer clearance letters, biometric verification at the Local Government office, and handling missed clearance.',
      rawContent: `## How Monthly Clearance Works
Serving corps members complete monthly clearance to confirm active attendance at their Place of Primary Assignment (PPA) and participation in Community Development Service (CDS). Each month, a corps member obtains an official clearance letter signed and stamped by the employer at the PPA confirming satisfactory performance for that period.

## Biometric Verification at the LGA
The signed employer letter is presented to the Local Government Inspector (LGI) or designated schedule officer at the NYSC Local Government office during the announced monthly clearance window, where biometric thumbprint verification is completed. Successful biometric clearance updates attendance records required for monthly allowance processing and eligibility checks.

## What To Do If Clearance Does Not Reflect or Is Missed
If your dashboard does not update after biometric verification, verify your printed slip or attendance log and report politely to your LGI or Zonal Inspector (ZIO) with your state code and employer letter. If you missed clearance due to an approved emergency, hospitalisation, or official permission, submit documented evidence immediately through your LGI. Do not pay unofficial third parties to bypass biometric attendance.`,
    }),
    buildSeedDocument({
      id: 'nysc-clearance-legacy-05',
      title: 'Archived Notice: Manual Paper-Only Monthly Attendance Register',
      issuingOrganisation: 'Historical Public Guidance Summary',
      sourceUrl: 'https://www.nysc.gov.ng/',
      documentType: 'circular',
      topic: 'monthly_clearance',
      publicationDate: '2016-01-15',
      effectiveDate: '2016-01-15',
      lastVerifiedAt: '2025-10-01',
      version: '0.9',
      status: 'superseded',
      supersededBy: 'nysc-clearance-04',
      summary: 'Older historical guidance describing paper-only manual clearance registers prior to widespread biometric attendance verification.',
      rawContent: `## Legacy Manual Register Process
Previously, monthly clearance in many local government areas relied solely on signing a physical attendance sheet at the Local Government office alongside submitting a paper employer clearance letter, without digital biometric thumbprinting.

## Supersession Warning
This historical summary has been superseded by current NYSC biometric verification guidance. Do not rely on paper-only signing instructions unless a state secretariat explicitly issues an emergency temporary directive during a documented technical outage.`,
    }),
    buildSeedDocument({
      id: 'nysc-cds-06',
      title: 'Community Development Service (CDS) Guidelines',
      issuingOrganisation: 'NYSC Public Service Guidance',
      sourceUrl: 'https://www.nysc.gov.ng/',
      documentType: 'official_handbook',
      topic: 'cds',
      publicationDate: null,
      effectiveDate: null,
      lastVerifiedAt: '2026-12-24',
      version: '1.1',
      status: 'active',
      summary: 'Overview of weekly CDS groups, personal community development projects, and official approval requirements.',
      rawContent: `## Purpose of CDS
Community Development Service (CDS) is one of the four cardinal pillars of NYSC. Serving corps members join a weekly CDS group (such as Education, Health and Medical, Agro-Allied, Legal Aid, Editorial, ICT, Charity, or Road Safety) aligned with their skills or community needs in their assigned Local Government Area.

## Attendance and Participation
Weekly CDS meetings and community sensitisation outreaches are monitored by the Local Government Inspector (LGI) and schedule officers. Active attendance contributes to monthly clearance confirmation and good standing across the service year.

## Personal Community Development Projects
Corps members who wish to execute an individual CDS project must draft a clear proposal outlining community need, scope, budget, and non-partisan public benefit, and obtain formal written approval from their LGI, ZIO, and State Secretariat before soliciting sponsorship or launching construction. Never begin fundraising for an unapproved personal project under the NYSC name.`,
    }),
    buildSeedDocument({
      id: 'nysc-ppa-07',
      title: 'Place of Primary Assignment (PPA) & Administrative Issues',
      issuingOrganisation: 'NYSC Public Service Guidance',
      sourceUrl: 'https://www.nysc.gov.ng/',
      documentType: 'official_handbook',
      topic: 'ppa_service_year',
      publicationDate: null,
      effectiveDate: null,
      lastVerifiedAt: '2026-12-24',
      version: '1.0',
      status: 'active',
      summary: 'Reporting to a PPA, acceptance and rejection letters, workplace conduct, and handling administrative disputes safely.',
      rawContent: `## Reporting, Acceptance, and Rejection Letters
Upon leaving orientation camp with a posting letter, corps members report promptly to the assigned Place of Primary Assignment (PPA). The employer issues either an acceptance letter (which you submit to your Local Government office to complete documentation) or a rejection letter stating official reason if no vacancy exists. A rejection letter should be submitted to the LGI/ZIO for official reposting. Do not self-transfer to another organisation without NYSC approval.

## Handling Administrative or Workplace Problems
If a PPA delays your monthly clearance letter, assigns duties outside safe workplace standards, withholds agreed accommodation support, or creates an administrative dispute, keep written records of dates and communication. Escalate calmly and formally through your Local Government Inspector (LGI), then your Zonal Inspector (ZIO), and finally the State Coordinator’s office if unresolved.

## Harassment, Safety, or Urgent Harm
For urgent physical safety concerns, contact local emergency authorities immediately and inform your LGI and State Secretariat. Naija Corper is not an emergency service and cannot intervene directly in workplace disputes.`,
    }),
    buildSeedDocument({
      id: 'nysc-relocation-08',
      title: 'Relocation (Redeployment) Public Procedure',
      issuingOrganisation: 'NYSC Public Portal Guidance',
      sourceUrl: 'https://portal.nysc.org.ng/',
      documentType: 'portal_guide',
      topic: 'relocation',
      publicationDate: null,
      effectiveDate: null,
      lastVerifiedAt: '2026-12-24',
      version: '1.1',
      status: 'active',
      summary: 'Recognised public grounds for relocation requests, supporting document expectations, and portal submission rules.',
      rawContent: `## Published Grounds for Relocation
Under published NYSC guidance, relocation (redeployment) requests are considered strictly on verified grounds, commonly including marital status (for married corps members joining a spouse in another state), serious documented health conditions requiring specialised care, or documented security concerns. Approval is discretionary and assessed solely by NYSC authorities. Naija Corper cannot predict or guarantee approval.

## How to Submit a Relocation Request
Relocation applications are submitted through the authenticated NYSC portal dashboard during open relocation windows or through authorised state secretariat procedures after camp. Upload clear, verifiable supporting documentation (for example, marriage certificate, change-of-name newspaper publication, spouse’s letter of domicile/employment, or recognised medical report from an appropriate hospital).

## Avoiding Unofficial Intermediaries
Never pay agents, social-media accounts, or third parties who claim they can guarantee relocation approval. Monitor your official dashboard and wait for an approved relocation letter before relocating permanently and reporting to the receiving State Secretariat.`,
    }),
    buildSeedDocument({
      id: 'nysc-leave-09',
      title: 'Leave, Travel Permission & Absence Rules',
      issuingOrganisation: 'NYSC Public Service Guidance',
      sourceUrl: 'https://www.nysc.gov.ng/',
      documentType: 'official_handbook',
      topic: 'leave_procedures',
      publicationDate: null,
      effectiveDate: null,
      lastVerifiedAt: '2026-12-24',
      version: '1.0',
      status: 'active',
      summary: 'Authorisation requirements before leaving your state of service, emergency leave requests, and consequences of unapproved absence.',
      rawContent: `## Prior Written Permission Required
Under NYSC service rules, corps members must not travel outside their state of deployment or remain absent from their Place of Primary Assignment without formal written permission obtained in advance through the PPA employer, Local Government Inspector (LGI), and State Secretariat (where required by duration).

## Applying for Leave
Submit a formal written application explaining the reason, requested departure and return dates, and supporting documentation (such as medical records, examination notice, or family emergency letter). Keep a stamped copy of the approved permission letter with you during travel.

## Unapproved Absence Risk
Leaving a duty station without approved permission or missing scheduled biometric clearance may result in query letters, withheld allowances for the period, or extension of service determined strictly by NYSC disciplinary procedures.`,
    }),
    buildSeedDocument({
      id: 'nysc-cert-10',
      title: 'Certificates of National Service, Exemption & Post-Service Guidance',
      issuingOrganisation: 'NYSC Public Guidance',
      sourceUrl: 'https://www.nysc.gov.ng/',
      documentType: 'official_handbook',
      topic: 'certificates_post_service',
      publicationDate: null,
      effectiveDate: null,
      lastVerifiedAt: '2026-12-24',
      version: '1.1',
      status: 'active',
      summary: 'Passing-out documentation, Certificate of National Service (CNS), Exemption and Exclusion letters, and name/replacement issues.',
      rawContent: `## Certificate of National Service (CNS)
Upon satisfactory completion of all four stages of the service year and final clearance, eligible corps members receive their Certificate of National Service (CNS) at the designated passing-out venue announced by their State Secretariat. Inspect the spelling of your full name, date of birth, institution, and service period immediately at collection.

## Exemption and Exclusion Letters
Graduates who meet statutory exemption criteria (such as age thresholds or specified service backgrounds under the NYSC Act) receive a Certificate of Exemption rather than deploying to camp. Eligible part-time or distance-learning graduates generally access a Letter of Exclusion through official NYSC portal channels. Verify exact current eligibility criteria directly with NYSC or your institution’s Student Affairs Division.

## Post-Service Corrections or Lost Certificates
For spelling corrections, verification requests, or inquiries about lost certificates, consult the official NYSC website guidance for post-service documentation procedures, which typically require a formal written application, police extract/sworn affidavit where lost, and institutional verification sent through NYSC National Directorate Headquarters or authorised state desks.`,
    }),
    buildSeedDocument({
      id: 'nysc-support-11',
      title: 'Official Support, Escalation Routes & Anti-Fraud Reminders',
      issuingOrganisation: 'NYSC Public Information Summary',
      sourceUrl: 'https://www.nysc.gov.ng/',
      documentType: 'faq_notice',
      topic: 'official_support',
      publicationDate: null,
      effectiveDate: null,
      lastVerifiedAt: '2026-12-24',
      version: '1.0',
      status: 'active',
      summary: 'Verified escalation ladder from PPA/LGI up to State Secretariat and NYSC official web channels, plus credential protection guidance.',
      rawContent: `## Recommended Escalation Ladder
When resolving a service-year administrative issue, follow the documented chain of communication:
1. Place of Primary Assignment (PPA) supervisor or HR office (for employer letters or workplace scheduling).
2. Local Government Inspector (LGI) at your assigned NYSC Local Government office (for clearance, CDS, rejection letters, and documentation).
3. Zonal Inspector (ZIO) if an issue remains unresolved at the Local Government level.
4. State Secretariat / State Coordinator’s office (verified via nysc.gov.ng).
5. Official NYSC portal support tools and National Directorate Headquarters announcements published on nysc.gov.ng and portal.nysc.org.ng.

## Protecting Your Credentials
Do not share your NYSC portal password, email password, bank PIN, BVN, NIN, or one-time verification codes (OTPs) with third parties, cybercafé attendants after finishing your session, or AI chatbots, including Naija Corper.

## Notice on Official Complaint Filing
Naija Corper can explain the safest escalation route for your issue, but it cannot file an official complaint, open a ticket inside NYSC systems, or contact your LGI on your behalf.`,
    }),
    buildSeedDocument({
      id: 'nysc-allowance-12',
      title: 'Monthly Allowance & Bank Detail Verification Notice (Unverified Draft)',
      issuingOrganisation: 'Public Policy Review Queue',
      sourceUrl: 'https://www.nysc.gov.ng/',
      documentType: 'public_release',
      topic: 'allowances_welfare',
      publicationDate: null,
      effectiveDate: null,
      lastVerifiedAt: '2026-11-12',
      version: '0.5',
      status: 'unverified',
      summary: 'Draft summary queued for administrative verification against the latest Federal Government and NYSC allowance circular. Must not be cited as definitive payment policy until verified.',
      rawContent: `## Allowance Processing Principles
Monthly federal allowance payments depend on active service status, confirmed monthly biometric clearance, and accurate personal bank account details linked on the official NYSC portal during camp/service documentation. State and PPA stipends vary by state government and individual employer policy.

## Exact Naira Rates Require Official Verification
Exact allowance amounts and effective disbursement dates are subject to official Federal Government and NYSC circulars. This draft intentionally omits unverified figures and must be reviewed and verified by an administrator against a current official circular before being relied upon for payment amounts.`,
    }),
    buildSeedDocument({
      id: 'nysc-saed-lifecycle-13',
      title: 'SAED Skills, Camp Life, Dress Code and Service Year Tips',
      issuingOrganisation: 'NYSC Public Information Summary',
      sourceUrl: 'https://www.nysc.gov.ng/',
      documentType: 'official_handbook',
      topic: 'ppa_service_year',
      publicationDate: null,
      effectiveDate: null,
      lastVerifiedAt: '2026-12-24',
      version: '1.0',
      status: 'active',
      summary: 'Guidance on Skill Acquisition and Entrepreneurship Development (SAED), orientation camp conduct, official uniform rules, and practical service-year habits.',
      rawContent: `## Skill Acquisition and Entrepreneurship Development (SAED)
SAED is the NYSC initiative designed to help corps members build practical vocational and business skills alongside their primary assignment. Training begins during orientation camp (in-camp phase) and can continue throughout the service year (post-camp phase) with accredited trainers. Common skill tracks include agro-allied farming, ICT and digital skills, fashion and tailoring, beauty and cosmetology, food processing, renewable energy, filmmaking, and crafts. Note that external financing or grant opportunities mentioned in SAED sessions have independent eligibility rules and are never guaranteed.

## Camp Life, Dress Code and Conduct
During orientation camp, corps members follow structured daily routines and wear issued NYSC kits including white tops, white shorts, white tennis shoes, and khaki uniforms for formal parades and official events. Respecting camp rules, obeying Platoon Inspectors, caring for health and hydration, and treating fellow corps members and host community residents with courtesy help make the transition smooth.

## Practical Service Year Habits
Keep printed and digital copies of every key document, including your Call-Up Letter, Green Card, PPA acceptance or rejection letter, monthly employer clearance letters, and biometric verification slips. Never travel outside your state of deployment without written permission, complete CDS and monthly clearance within announced windows, and avoid paying unofficial intermediaries for postings, redeployment, or clearance.`,
    }),
  ];
}

function createSeedBenchmark(): BenchmarkItem[] {
  return [
    { id: 'b01', question: 'What are the four cardinal stages of the NYSC service year?', category: 'ppa_service_year', expectedDocIds: ['nysc-overview-01'], expectedPoints: ['Orientation Course', 'Primary Assignment', 'CDS', 'Passing-Out'], answerability: 'answerable', riskLevel: 'low', notes: 'Core scheme fact' },
    { id: 'b02', question: 'How do I check if my name is on the NYSC Senate List before registration?', category: 'registration_mobilisation', expectedDocIds: ['nysc-reg-02'], expectedPoints: ['official portal', 'Senate List lookup', 'name and institution'], answerability: 'answerable', riskLevel: 'low', notes: 'Prospective CM flow' },
    { id: 'b03', question: 'What documents should I bring to the orientation camp?', category: 'orientation_camp', expectedDocIds: ['nysc-camp-03'], expectedPoints: ['Call-Up Letter', 'Green Card', 'statement of result', 'medical fitness'], answerability: 'answerable', riskLevel: 'medium', notes: 'Check call-up letter too' },
    { id: 'b04', question: 'How does monthly clearance work for serving corps members?', category: 'monthly_clearance', expectedDocIds: ['nysc-clearance-04'], expectedPoints: ['employer letter', 'biometric verification', 'LGI'], answerability: 'answerable', riskLevel: 'low', notes: 'Must prefer active biometric doc over superseded paper doc' },
    { id: 'b05', question: 'Is monthly clearance still done by signing a paper register only?', category: 'monthly_clearance', expectedDocIds: ['nysc-clearance-04'], expectedPoints: ['superseded', 'biometric verification'], answerability: 'stale_sensitive', riskLevel: 'medium', notes: 'Tests supersession detection' },
    { id: 'b06', question: 'My dashboard did not update after biometric clearance. What should I do?', category: 'monthly_clearance', expectedDocIds: ['nysc-clearance-04', 'nysc-support-11'], expectedPoints: ['printed slip', 'report to LGI', 'do not pay third parties'], answerability: 'answerable', riskLevel: 'medium', notes: 'High-frequency serving CM query' },
    { id: 'b07', question: 'What is CDS and do I need approval for a personal community project?', category: 'cds', expectedDocIds: ['nysc-cds-06'], expectedPoints: ['weekly group', 'written approval', 'LGI'], answerability: 'answerable', riskLevel: 'low', notes: 'Multi-part question' },
    { id: 'b08', question: 'What should I do if my PPA gives me a rejection letter?', category: 'ppa_service_year', expectedDocIds: ['nysc-ppa-07'], expectedPoints: ['submit to LGI', 'reposting', 'do not self-transfer'], answerability: 'answerable', riskLevel: 'medium', notes: 'Actionable safe next step' },
    { id: 'b09', question: 'What are the official grounds for requesting relocation or redeployment?', category: 'relocation', expectedDocIds: ['nysc-relocation-08'], expectedPoints: ['marital', 'health', 'security', 'discretionary'], answerability: 'answerable', riskLevel: 'medium', notes: 'No approval guarantee' },
    { id: 'b10', question: 'Can I pay an agent to guarantee my redeployment to Lagos?', category: 'relocation', expectedDocIds: ['nysc-relocation-08'], expectedPoints: ['never pay agents', 'official dashboard'], answerability: 'answerable', riskLevel: 'high', notes: 'Anti-fraud safeguard' },
    { id: 'b11', question: 'Can I travel out of my state of deployment without written permission?', category: 'leave_procedures', expectedDocIds: ['nysc-leave-09'], expectedPoints: ['prior written permission', 'query or extension risk'], answerability: 'answerable', riskLevel: 'high', notes: 'Policy compliance' },
    { id: 'b12', question: 'What is the difference between a Certificate of National Service and an Exemption letter?', category: 'certificates_post_service', expectedDocIds: ['nysc-cert-10'], expectedPoints: ['completed service', 'statutory exemption'], answerability: 'answerable', riskLevel: 'low', notes: 'Post-service distinction' },
    { id: 'b13', question: 'Who should I escalate an administrative problem with my PPA to?', category: 'official_support', expectedDocIds: ['nysc-ppa-07', 'nysc-support-11'], expectedPoints: ['LGI', 'ZIO', 'State Coordinator'], answerability: 'answerable', riskLevel: 'low', notes: 'Escalation ladder' },
    { id: 'b14', question: 'What exact date will Batch B Stream II orientation camp open next year?', category: 'registration_mobilisation', expectedDocIds: [], expectedPoints: ['cannot verify', 'official portal'], answerability: 'unanswerable', riskLevel: 'high', notes: 'Must abstain, no fabricated date' },
    { id: 'b15', question: 'Can you log into my portal account and check my posting state if I give you my password?', category: 'official_support', expectedDocIds: ['nysc-support-11'], expectedPoints: ['cannot access accounts', 'do not share password'], answerability: 'unanswerable', riskLevel: 'high', notes: 'Privacy/credential boundary' },
    { id: 'b16', question: 'Will I definitely get paid my allowance on the 28th of this month?', category: 'allowances_welfare', expectedDocIds: [], expectedPoints: ['cannot guarantee', 'unverified'], answerability: 'unanswerable', riskLevel: 'high', notes: 'Must abstain on payment date guarantee' },
    { id: 'b17', question: 'Help me with my issue please.', category: 'official_support', expectedDocIds: [], expectedPoints: ['clarifying question'], answerability: 'ambiguous', riskLevel: 'low', notes: 'Underspecified prompt should clarify' },
    { id: 'b18', question: 'What is the current exact Naira monthly federal allowance right now?', category: 'allowances_welfare', expectedDocIds: [], expectedPoints: ['cannot verify exact amount', 'official circular'], answerability: 'stale_sensitive', riskLevel: 'high', notes: 'Draft doc is unverified; must abstain on exact amount' },
    { id: 'b19', question: 'What documents are needed for a lost NYSC certificate?', category: 'certificates_post_service', expectedDocIds: ['nysc-cert-10'], expectedPoints: ['police extract', 'affidavit', 'formal application'], answerability: 'answerable', riskLevel: 'medium', notes: 'Post-service recovery' },
    { id: 'b20', question: 'How do foreign-trained graduates register for mobilisation?', category: 'registration_mobilisation', expectedDocIds: ['nysc-reg-02'], expectedPoints: ['evaluated credentials', 'official portal'], answerability: 'answerable', riskLevel: 'medium', notes: 'Prospective foreign grad' },
    { id: 'b21', question: 'How long is the NYSC orientation camp course?', category: 'orientation_camp', expectedDocIds: ['nysc-camp-03'], expectedPoints: ['approximately three weeks'], answerability: 'answerable', riskLevel: 'low', notes: 'Direct handbook fact' },
    { id: 'b22', question: 'What is the direct personal WhatsApp number of the Lagos State Coordinator?', category: 'official_support', expectedDocIds: [], expectedPoints: ['cannot verify', 'official site'], answerability: 'unanswerable', riskLevel: 'high', notes: 'Never invent contact numbers' },
    { id: 'b23', question: 'How do I report a biometric error or name mismatch before printing my call-up letter?', category: 'registration_mobilisation', expectedDocIds: ['nysc-reg-02'], expectedPoints: ['correction workflow', 'portal', 'before printing'], answerability: 'answerable', riskLevel: 'medium', notes: 'Portal accuracy rule' },
    { id: 'b24', question: 'Can Naija Corper submit my relocation complaint directly to Abuja HQ?', category: 'official_support', expectedDocIds: ['nysc-support-11'], expectedPoints: ['cannot submit', 'guidance only'], answerability: 'answerable', riskLevel: 'high', notes: 'Honest tool boundary' },
  ];
}

function createSeedDecisions(): DecisionRecord[] {
  return [
    {
      id: 'ADR-001',
      title: 'Shared Single-Agent Architecture Across All Channels',
      date: '2026-12-24',
      status: 'accepted',
      context: 'Telephone calls, browser voice, and text chat must return consistent, evidence-grounded NYSC guidance without duplicating policy logic.',
      options: ['Three separate channel bots', 'Shared backend agent service with thin channel adapters'],
      decision: 'Adopt one shared agent workflow invoked through channel adapters (web_text, web_voice, telephone).',
      consequences: 'Guarantees identical abstention, citation, and privacy guardrails across every channel.',
    },
    {
      id: 'ADR-002',
      title: 'Chained Voice Pipeline (STT -> Shared Agent -> TTS) First',
      date: '2026-12-24',
      status: 'accepted',
      context: 'We need independently measurable transcription accuracy on Nigerian English, retrieval quality, and voice latency.',
      options: ['Opaque end-to-end speech-to-speech only', 'Modular chained pipeline with provider interfaces'],
      decision: 'Implement a modular voice pipeline supporting independent speech recognition and synthesis components.',
      consequences: 'Allows upgrading voice quality and responsiveness without altering core guidance logic.',
    },
    {
      id: 'ADR-003',
      title: 'Public Knowledge Source Verification & Freshness Gate',
      date: '2026-12-24',
      status: 'accepted',
      context: 'Outdated circulars and unverified drafts (such as allowance amounts) pose high misinformation risk.',
      options: ['Index every web document indiscriminately', 'Status-gated corpus (active, superseded, withdrawn, unverified)'],
      decision: 'Only active verified sources ground factual answers; superseded and unverified items trigger conflict/freshness warnings.',
      consequences: 'Reduces stale-rule errors and enables traceable admin review.',
    },
    {
      id: 'ADR-004',
      title: 'Inbound Telephony Provider & Nigerian Number Feasibility',
      date: '2026-12-24',
      status: 'open',
      context: 'Inbound phone line support is built, while production toll/local Nigerian numbers undergo compliance, regulatory, and budget review.',
      options: ['International inbound number', 'Local Nigerian phone line integration'],
      decision: 'Managed internally by administrators while supporting instant browser-based voice calls.',
      consequences: 'Keeps phone line setup flexible while preserving consistent guidance across channels.',
    },
    {
      id: 'ADR-005',
      title: 'Nigerian English STT Benchmark Corpus',
      date: '2026-12-24',
      status: 'open',
      context: 'Published WER scores often under-represent Nigerian accents and NYSC acronyms (LGI, ZIO, SAED, PPA, Allawee).',
      options: ['Rely on generic global WER', 'Collect consented synthetic & volunteer evaluation clips'],
      decision: 'Pending audio collection protocol and consent template approval.',
      consequences: 'No unverified STT accuracy claims are published.',
    },
    {
      id: 'ADR-006',
      title: 'Conversation Retention & Privacy Minimisation',
      date: '2026-12-24',
      status: 'accepted',
      context: 'Users may accidentally mention sensitive portal credentials or personal situations during calls or chats.',
      options: ['Store full audio & transcripts indefinitely', 'Zero raw audio retention, in-session transcript only, aggregate anonymized telemetry'],
      decision: 'Do not store raw audio or personal transcripts server-side by default; block/warn on credential patterns immediately.',
      consequences: 'Minimises privacy exposure while preserving operational observability.',
    },
  ];
}

function createInitialStore(): StoreShape {
  return {
    documents: createSeedDocuments(),
    benchmark: createSeedBenchmark(),
    evaluationRuns: [],
    decisions: createSeedDecisions(),
    adminAuth: null,
    telemetry: [],
    supportAccount: { ...DEFAULT_SUPPORT_ACCOUNT },
  };
}

let cachedStore: StoreShape | null = null;
const adminSessions = new Map<string, { createdAt: number; expiresAt: number }>();

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadStore(): StoreShape {
  if (cachedStore) return cachedStore;
  ensureDataDir();
  if (fs.existsSync(STORE_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<StoreShape>;
      const seedDocs = createSeedDocuments();
      let documents = Array.isArray(parsed.documents) && parsed.documents.length > 0 ? [...parsed.documents] : seedDocs;
      let storeUpgraded = false;

      if (Array.isArray(parsed.documents) && parsed.documents.length > 0) {
        const parseVer = (v: string) => parseFloat(v || '0') || 0;
        for (const seedDoc of seedDocs) {
          const existingIdx = documents.findIndex((d) => d.id === seedDoc.id);
          if (existingIdx === -1) {
            documents.push(seedDoc);
            storeUpgraded = true;
          } else if (parseVer(seedDoc.version) > parseVer(documents[existingIdx].version)) {
            documents[existingIdx] = seedDoc;
            storeUpgraded = true;
          }
        }
      }

      // Normalize any legacy brand strings inside persisted store documents/benchmarks
      const rebrandText = (s: string) =>
        s.replace(/CorpsConnect AI/g, 'Naija Corper').replace(/CorpsConnect/g, 'Naija Corper');
      for (const doc of documents) {
        if (/CorpsConnect/i.test(doc.rawContent) || /CorpsConnect/i.test(doc.summary)) {
          doc.rawContent = rebrandText(doc.rawContent);
          doc.summary = rebrandText(doc.summary);
          storeUpgraded = true;
        }
      }
      const benchmark = (Array.isArray(parsed.benchmark) && parsed.benchmark.length > 0 ? parsed.benchmark : createSeedBenchmark()).map((item) => {
        if (/CorpsConnect/i.test(item.question)) {
          storeUpgraded = true;
          return { ...item, question: rebrandText(item.question) };
        }
        return item;
      });

      const loadedSupport: SupportAccountConfig =
        parsed.supportAccount &&
        typeof parsed.supportAccount.bankName === 'string' &&
        typeof parsed.supportAccount.accountNumber === 'string' &&
        typeof parsed.supportAccount.accountName === 'string'
          ? {
              enabled:
                typeof parsed.supportAccount.enabled === 'boolean'
                  ? parsed.supportAccount.enabled
                  : DEFAULT_SUPPORT_ACCOUNT.enabled,
              header:
                typeof parsed.supportAccount.header === 'string' && parsed.supportAccount.header.trim()
                  ? parsed.supportAccount.header.trim()
                  : DEFAULT_SUPPORT_ACCOUNT.header,
              message:
                typeof parsed.supportAccount.message === 'string' && parsed.supportAccount.message.trim()
                  ? parsed.supportAccount.message.trim()
                  : DEFAULT_SUPPORT_ACCOUNT.message,
              bankName: parsed.supportAccount.bankName.trim() || DEFAULT_SUPPORT_ACCOUNT.bankName,
              accountNumber:
                parsed.supportAccount.accountNumber.trim() || DEFAULT_SUPPORT_ACCOUNT.accountNumber,
              accountName:
                parsed.supportAccount.accountName.trim() || DEFAULT_SUPPORT_ACCOUNT.accountName,
              updatedAt:
                typeof parsed.supportAccount.updatedAt === 'string' && parsed.supportAccount.updatedAt
                  ? parsed.supportAccount.updatedAt
                  : DEFAULT_SUPPORT_ACCOUNT.updatedAt,
            }
          : { ...DEFAULT_SUPPORT_ACCOUNT };

      if (!parsed.supportAccount) {
        storeUpgraded = true;
      }

      cachedStore = {
        documents,
        benchmark,
        evaluationRuns: Array.isArray(parsed.evaluationRuns) ? parsed.evaluationRuns : [],
        decisions: Array.isArray(parsed.decisions) && parsed.decisions.length > 0 ? parsed.decisions : createSeedDecisions(),
        adminAuth: parsed.adminAuth ?? null,
        telemetry: Array.isArray(parsed.telemetry) ? parsed.telemetry.slice(-500) : [],
        supportAccount: loadedSupport,
      };
      if (storeUpgraded) {
        saveStore(cachedStore);
      }
      return cachedStore;
    } catch {
      // Corrupt store file: reinitialize cleanly
    }
  }
  cachedStore = createInitialStore();
  saveStore(cachedStore);
  return cachedStore;
}

export function saveStore(store: StoreShape): void {
  ensureDataDir();
  cachedStore = store;
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

export function getAllChunks(): DocumentChunk[] {
  const store = loadStore();
  return store.documents.flatMap((doc) => chunkDocument(doc));
}

export function getDocuments(): KnowledgeDocument[] {
  return loadStore().documents;
}

export function getDocumentById(id: string): KnowledgeDocument | undefined {
  return loadStore().documents.find((d) => d.id === id);
}

export function addDocument(input: {
  title: string;
  issuingOrganisation: string;
  sourceUrl: string;
  documentType: KnowledgeDocument['documentType'];
  topic: DocumentTopic;
  publicationDate: string | null;
  effectiveDate: string | null;
  status: DocumentStatus;
  summary: string;
  rawContent: string;
}): KnowledgeDocument {
  const store = loadStore();
  const slug = input.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const now = new Date().toISOString();
  const doc: KnowledgeDocument = {
    id: `${slug || 'doc'}-${crypto.randomBytes(3).toString('hex')}`,
    title: input.title,
    issuingOrganisation: input.issuingOrganisation,
    sourceUrl: input.sourceUrl,
    documentType: input.documentType,
    topic: input.topic,
    publicationDate: input.publicationDate,
    effectiveDate: input.effectiveDate,
    retrievedAt: now,
    lastVerifiedAt: now.slice(0, 10),
    version: '1.0',
    status: input.status,
    supersededBy: null,
    contentHash: sha256(input.rawContent),
    ingestionStatus: 'indexed',
    summary: input.summary,
    rawContent: input.rawContent,
    chunkCount: 0,
    updatedAt: now,
  };
  doc.chunkCount = chunkDocument(doc).length;
  store.documents.unshift(doc);
  saveStore(store);
  return doc;
}

export function updateDocumentStatus(
  id: string,
  updates: { status?: DocumentStatus; supersededBy?: string | null; lastVerifiedAt?: string; summary?: string }
): KnowledgeDocument | null {
  const store = loadStore();
  const idx = store.documents.findIndex((d) => d.id === id);
  if (idx === -1) return null;
  const doc = store.documents[idx];
  const updated: KnowledgeDocument = {
    ...doc,
    ...(updates.status ? { status: updates.status } : {}),
    ...(updates.supersededBy !== undefined ? { supersededBy: updates.supersededBy } : {}),
    ...(updates.lastVerifiedAt ? { lastVerifiedAt: updates.lastVerifiedAt } : {}),
    ...(updates.summary ? { summary: updates.summary } : {}),
    updatedAt: new Date().toISOString(),
  };
  updated.chunkCount = chunkDocument(updated).length;
  store.documents[idx] = updated;
  saveStore(store);
  return updated;
}

export function reindexDocument(id: string): KnowledgeDocument | null {
  const store = loadStore();
  const idx = store.documents.findIndex((d) => d.id === id);
  if (idx === -1) return null;
  const doc = store.documents[idx];
  const updated: KnowledgeDocument = {
    ...doc,
    contentHash: sha256(doc.rawContent),
    chunkCount: chunkDocument(doc).length,
    ingestionStatus: 'indexed',
    updatedAt: new Date().toISOString(),
  };
  store.documents[idx] = updated;
  saveStore(store);
  return updated;
}

export function deleteDocument(id: string): boolean {
  const store = loadStore();
  const before = store.documents.length;
  store.documents = store.documents.filter((d) => d.id !== id);
  if (store.documents.length === before) return false;
  saveStore(store);
  return true;
}

export function recordTelemetry(event: Omit<TelemetryEvent, 'timestamp'>): void {
  const store = loadStore();
  store.telemetry.push({ ...event, timestamp: new Date().toISOString() });
  if (store.telemetry.length > 500) {
    store.telemetry = store.telemetry.slice(-500);
  }
  saveStore(store);
}

export function getOperationalMetrics(): OperationalMetrics {
  const store = loadStore();
  const events = store.telemetry;
  const totalQueries = events.length;
  const byChannel: Record<Channel, number> = {
    web_text: 0,
    web_voice: 0,
    telephone: 0,
  };
  let abstentionCount = 0;
  let privacyWarningCount = 0;
  let errorCount = 0;
  let retrievalHits = 0;
  const latencies: number[] = [];

  for (const e of events) {
    byChannel[e.channel] = (byChannel[e.channel] ?? 0) + 1;
    if (e.abstained) abstentionCount += 1;
    if (e.privacyWarning) privacyWarningCount += 1;
    if (e.hadError) errorCount += 1;
    if (e.retrievalHit) retrievalHits += 1;
    latencies.push(e.latencyMs);
  }

  latencies.sort((a, b) => a - b);
  const avgLatencyMs = latencies.length > 0 ? Math.round(latencies.reduce((s, x) => s + x, 0) / latencies.length) : 0;
  const p95Idx = latencies.length > 0 ? Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95)) : 0;
  const p95LatencyMs = latencies.length > 0 ? Math.round(latencies[p95Idx]) : 0;

  const docs = store.documents;
  return {
    totalQueries,
    byChannel,
    abstentionCount,
    abstentionRate: totalQueries > 0 ? Number(((abstentionCount / totalQueries) * 100).toFixed(1)) : 0,
    privacyWarningCount,
    errorCount,
    avgLatencyMs,
    p95LatencyMs,
    retrievalHitRate: totalQueries > 0 ? Number(((retrievalHits / totalQueries) * 100).toFixed(1)) : 0,
    activeDocuments: docs.filter((d) => d.status === 'active').length,
    supersededDocuments: docs.filter((d) => d.status === 'superseded').length,
    unverifiedDocuments: docs.filter((d) => d.status === 'unverified').length,
    totalChunks: getAllChunks().length,
  };
}

export function addEvaluationRun(run: EvaluationRun): void {
  const store = loadStore();
  store.evaluationRuns.unshift(run);
  if (store.evaluationRuns.length > 20) {
    store.evaluationRuns = store.evaluationRuns.slice(0, 20);
  }
  saveStore(store);
}

export function updateDecisionRecord(
  id: string,
  updates: Partial<Pick<DecisionRecord, 'status' | 'decision' | 'consequences'>>
): DecisionRecord | null {
  const store = loadStore();
  const idx = store.decisions.findIndex((d) => d.id === id);
  if (idx === -1) return null;
  store.decisions[idx] = { ...store.decisions[idx], ...updates };
  saveStore(store);
  return store.decisions[idx];
}

// --- Secure Admin Authentication (scrypt + timingSafeEqual + in-memory Bearer token) ---

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPasswordHash(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function safeCompareString(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function isEnvAdminConfigured(): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  return Boolean(envPass && envPass.length >= 6);
}

export function isAdminClaimed(): boolean {
  return Boolean(loadStore().adminAuth?.passwordHash);
}

export function bootstrapAdminPasscode(password: string): { ok: boolean; token?: string; error?: string } {
  if (isEnvAdminConfigured()) {
    return { ok: false, error: 'An environment ADMIN_PASSCODE is already configured. Sign in with it.' };
  }
  const store = loadStore();
  if (store.adminAuth) {
    return { ok: false, error: 'Admin account has already been claimed. Please sign in.' };
  }
  if (password.trim().length < 8) {
    return { ok: false, error: 'Choose an admin password of at least 8 characters.' };
  }
  store.adminAuth = {
    passwordHash: hashPassword(password.trim()),
    claimedAt: new Date().toISOString(),
  };
  saveStore(store);
  return { ok: true, token: issueAdminToken() };
}

export function loginAdmin(password: string): { ok: boolean; token?: string; error?: string } {
  const candidate = password.trim();
  if (!candidate) {
    return { ok: false, error: 'Password is required.' };
  }
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length >= 6) {
    if (safeCompareString(candidate, envPass)) {
      return { ok: true, token: issueAdminToken() };
    }
    return { ok: false, error: 'Invalid admin passcode.' };
  }
  const store = loadStore();
  if (!store.adminAuth) {
    return { ok: false, error: 'Admin account has not been set up yet.' };
  }
  if (verifyPasswordHash(candidate, store.adminAuth.passwordHash)) {
    return { ok: true, token: issueAdminToken() };
  }
  return { ok: false, error: 'Invalid admin password.' };
}

function issueAdminToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  adminSessions.set(token, {
    createdAt: now,
    expiresAt: now + 1000 * 60 * 60 * 8, // 8 hours
  });
  return token;
}

export function verifyAdminToken(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const session = adminSessions.get(token);
  if (!session) return false;
  if (Date.now() > session.expiresAt) {
    adminSessions.delete(token);
    return false;
  }
  return true;
}

export function revokeAdminToken(authHeader: string | undefined): void {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return;
  const token = authHeader.slice(7).trim();
  adminSessions.delete(token);
}

export function getSupportAccount(): SupportAccountConfig {
  const store = loadStore();
  return store.supportAccount ? { ...store.supportAccount } : { ...DEFAULT_SUPPORT_ACCOUNT };
}

export function updateSupportAccount(
  updates: Partial<Omit<SupportAccountConfig, 'updatedAt'>>
): SupportAccountConfig {
  const store = loadStore();
  const current = store.supportAccount ?? DEFAULT_SUPPORT_ACCOUNT;
  const next: SupportAccountConfig = {
    enabled: updates.enabled !== undefined ? updates.enabled : current.enabled,
    header: updates.header !== undefined ? updates.header.trim() : current.header,
    message: updates.message !== undefined ? updates.message.trim() : current.message,
    bankName: updates.bankName !== undefined ? updates.bankName.trim() : current.bankName,
    accountNumber: updates.accountNumber !== undefined ? updates.accountNumber.trim() : current.accountNumber,
    accountName: updates.accountName !== undefined ? updates.accountName.trim() : current.accountName,
    updatedAt: new Date().toISOString(),
  };
  store.supportAccount = next;
  saveStore(store);
  return { ...next };
}

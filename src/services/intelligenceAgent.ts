import { CrawlResult, IntelligenceDataType } from '@/types/database';

// Calculate data sufficiency based on crawl results
export function calculateDataSufficiency(results: CrawlResult[]): {
  isSufficient: boolean;
  score: number;
  missingAreas: string[];
} {
  const requiredDataTypes: IntelligenceDataType[] = [
    'company_info',
    'security',
    'certifications',
  ];
  
  const foundDataTypes = new Set(results.map(r => r.dataType));
  const missingAreas: string[] = [];
  
  const dataTypeLabels: Record<IntelligenceDataType, string> = {
    company_info: 'Company information',
    security: 'Security policy',
    certifications: 'Certifications',
    news: 'News',
    threat_intel: 'Threat Intelligence',
    financial: 'Financial data',
    references: 'Customer references',
  };

  for (const dataType of requiredDataTypes) {
    if (!foundDataTypes.has(dataType)) {
      missingAreas.push(dataTypeLabels[dataType]);
    }
  }

  const score = (results.length / 5) * 100; // Normalized score
  const isSufficient = missingAreas.length <= 1 && score >= 40;

  return {
    isSufficient,
    score: Math.min(score, 100),
    missingAreas,
  };
}

// Generate questionnaire questions based on missing data
export function generateDynamicQuestionnaire(missingAreas: string[]): QuestionSection[] {
  const sections: QuestionSection[] = [];

  // Base company info section
  sections.push({
    id: 'company_info',
    title: 'General information',
    description: 'Basic information about your company',
    questions: [
      {
        id: 'company_description',
        type: 'textarea',
        label: 'Description of main activity',
        required: true,
      },
      {
        id: 'employee_count',
        type: 'select',
        label: 'Number of employees',
        options: ['1-10', '11-50', '51-200', '201-500', '500+'],
        required: true,
      },
      {
        id: 'year_founded',
        type: 'number',
        label: 'Year founded',
        required: true,
      },
    ],
  });

  // Security section if missing
  if (missingAreas.includes('Security policy')) {
    sections.push({
      id: 'security',
      title: 'Security',
      description: 'Information security practices',
      questions: [
        {
          id: 'has_security_policy',
          type: 'radio',
          label: 'Do you have a formalized security policy?',
          options: ['Yes', 'No', 'In progress'],
          required: true,
        },
        {
          id: 'security_officer',
          type: 'radio',
          label: 'Do you have a security officer (CISO/CIO)?',
          options: ['Yes, full-time', 'Yes, shared', 'No'],
          required: true,
        },
        {
          id: 'incident_process',
          type: 'radio',
          label: 'Do you have an incident management process?',
          options: ['Yes, formalized', 'Yes, informal', 'No'],
          required: true,
        },
      ],
    });
  }

  // Certifications section if missing
  if (missingAreas.includes('Certifications')) {
    sections.push({
      id: 'certifications',
      title: 'Certifications & Compliance',
      description: 'Certifications and regulatory compliance',
      questions: [
        {
          id: 'iso27001',
          type: 'radio',
          label: 'ISO 27001 certification',
          options: ['Certified', 'In progress', 'Not certified'],
          required: true,
        },
        {
          id: 'soc2',
          type: 'radio',
          label: 'SOC 2 attestation',
          options: ['Type I', 'Type II', 'In progress', 'No'],
          required: true,
        },
        {
          id: 'gdpr_compliant',
          type: 'radio',
          label: 'GDPR compliance',
          options: ['Compliant', 'Working toward compliance', 'Not applicable'],
          required: true,
        },
        {
          id: 'other_certifications',
          type: 'textarea',
          label: 'Other certifications (HDS, PCI-DSS, etc.)',
          required: false,
        },
      ],
    });
  }

  // Subcontracting section
  sections.push({
    id: 'subcontracting',
    title: 'Subcontracting',
    description: 'Subcontractor management',
    questions: [
      {
        id: 'uses_subcontractors',
        type: 'radio',
        label: 'Do you use subcontractors for your services?',
        options: ['Yes', 'No'],
        required: true,
      },
      {
        id: 'subcontractor_audit',
        type: 'radio',
        label: 'Do you assess the security of your subcontractors?',
        options: ['Yes, regularly', 'Yes, occasionally', 'No'],
        required: false,
      },
    ],
  });

  return sections;
}

export interface QuestionSection {
  id: string;
  title: string;
  description: string;
  questions: Question[];
}

export interface Question {
  id: string;
  type: 'text' | 'textarea' | 'select' | 'radio' | 'checkbox' | 'number';
  label: string;
  options?: string[];
  required: boolean;
}

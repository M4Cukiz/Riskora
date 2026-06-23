import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Supplier, SupplierAssessment } from '@/types/database';
import type { EvaluationData } from '@/types/evaluation';
import { generateEvaluationReport } from '@/services/evaluationReportGenerator';
import { getRequiredDocumentsForSupplier, questionnaireBank } from '@/data/questionnaire-bank';

const QUESTION_MAP = Object.fromEntries(questionnaireBank.map(q => [q.id, q]));

const CATEGORY_LABELS: Record<string, string> = {
  general: 'Informations générales',
  iss_governance: 'Gouvernance SSI',
  operational_security: 'Sécurité opérationnelle',
  incident_management: 'Gestion des incidents',
  business_continuity: "Continuité d'activité",
  data_protection: 'Protection des données',
  encryption: 'Chiffrement',
  network_security: 'Sécurité réseau',
  supplier_management: 'Gestion des sous-traitants',
  compliance: 'Conformité',
  physical_security: 'Sécurité physique',
};

// ─── Palette ──────────────────────────────────────────────────────────────────
type RGB = [number, number, number];
const C = {
  primary:  [13, 148, 136]  as RGB,
  dark:     [15, 23, 42]    as RGB,
  slate:    [51, 65, 85]    as RGB,
  gray:     [100, 116, 139] as RGB,
  muted:    [148, 163, 184] as RGB,
  light:    [248, 250, 252] as RGB,
  border:   [226, 232, 240] as RGB,
  white:    [255, 255, 255] as RGB,
  green:    [22, 163, 74]   as RGB,
  yellow:   [161, 98, 7]    as RGB,
  orange:   [194, 65, 12]   as RGB,
  red:      [185, 28, 28]   as RGB,
  greenBg:  [240, 253, 244] as RGB,
  yellowBg: [254, 252, 232] as RGB,
  orangeBg: [255, 247, 237] as RGB,
  redBg:    [254, 242, 242] as RGB,
};

function riskColor(level: string): RGB {
  if (level === 'very_high' || level === 'critical') return C.red;
  if (level === 'high')   return C.orange;
  if (level === 'medium') return C.yellow;
  return C.green;
}

function scoreColor(score: number): RGB {
  // higher score = better maturity = green
  if (score >= 70) return C.green;
  if (score >= 50) return C.yellow;
  if (score >= 30) return C.orange;
  return C.red;
}

function riskLevelLabel(level: string): string {
  const map: Record<string, string> = {
    very_high: 'TRÈS ÉLEVÉ', critical: 'CRITIQUE',
    high: 'ÉLEVÉ', medium: 'MOYEN', low: 'FAIBLE',
  };
  return map[level] ?? level.toUpperCase();
}

// ─── Shared page builder helpers ──────────────────────────────────────────────

function makeHelpers(doc: jsPDF) {
  const PW = doc.internal.pageSize.width;
  const PH = doc.internal.pageSize.height;
  const ML = 14;
  const CW = PW - ML * 2;
  let y = 0;

  const setY = (val: number) => { y = val; };
  const getY = () => y;
  const bump = (n: number) => { y += n; };

  const checkPage = (needed: number, headerTitle = '') => {
    if (y + needed > PH - 16) {
      doc.addPage();
      y = 14;
      if (headerTitle) runningHeader(headerTitle);
    }
  };

  const runningHeader = (title: string) => {
    doc.setFillColor(...C.light);
    doc.rect(0, 0, PW, 10, 'F');
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.2);
    doc.line(0, 10, PW, 10);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.muted);
    doc.text('RISKORA — RAPPORT D\'ÉVALUATION TPRM — CONFIDENTIEL', ML, 6.5);
    doc.text(title, PW - ML, 6.5, { align: 'right' });
  };

  const sectionBar = (label: string) => {
    checkPage(14, label);
    doc.setFillColor(...C.primary);
    doc.rect(ML, y, CW, 7.5, 'F');
    doc.setTextColor(...C.white);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text(label, ML + 3, y + 5.2);
    y += 11;
  };

  const label7 = (text: string, x: number, ly: number) => {
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.muted);
    doc.text(text.toUpperCase(), x, ly);
  };

  const value9 = (text: string, x: number, vy: number, color: RGB = C.dark) => {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...color);
    doc.text(text, x, vy);
  };

  const scoreBar = (score: number, x: number, by: number, w = CW - 20, h = 2.5) => {
    doc.setFillColor(...C.border);
    doc.rect(x, by, w, h, 'F');
    const col = scoreColor(score);
    doc.setFillColor(...col);
    doc.rect(x, by, (score / 100) * w, h, 'F');
  };

  const kpiBox = (kx: number, ky: number, w: number, h: number, topColor: RGB, labelTxt: string, valueTxt: string, subTxt: string) => {
    doc.setFillColor(...C.light);
    doc.rect(kx, ky, w, h, 'F');
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.2);
    doc.rect(kx, ky, w, h);
    doc.setFillColor(...topColor);
    doc.rect(kx, ky, w, 2, 'F');
    label7(labelTxt, kx + w / 2, ky + 8);
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(topColor[0], topColor[1], topColor[2]);
    doc.text(valueTxt, kx + w / 2, ky + 16, { align: 'center' });
    label7(subTxt, kx + w / 2, ky + h - 3);
    // center the label7 manually
    const tw = doc.getTextWidth(subTxt.toUpperCase()) * 0.65;
    doc.text(subTxt.toUpperCase(), kx + w / 2 - tw / 2, ky + h - 3);
  };

  const bodyText = (text: string, indent = 0, color: RGB = C.slate) => {
    const lines = doc.splitTextToSize(text, CW - indent - 4);
    checkPage(lines.length * 4.5 + 2);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...color);
    doc.text(lines, ML + indent, y);
    y += lines.length * 4.5 + 2;
  };

  return { PW, PH, ML, CW, setY, getY, bump, checkPage, runningHeader, sectionBar, label7, value9, scoreBar, kpiBox, bodyText };
}

// ─── Executive Report (called from SupplierDetail) ────────────────────────────

export const generateExecutiveReport = (supplier: Supplier, assessment: SupplierAssessment | null) => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const h = makeHelpers(doc);
  const { PW, PH, ML, CW } = h;
  let y = 0;

  // ── Cover ──────────────────────────────────────────────────────────────────
  doc.setFillColor(...C.dark);
  doc.rect(0, 0, PW, 70, 'F');
  doc.setFillColor(...C.primary);
  doc.rect(0, 70, PW, 2.5, 'F');

  doc.setTextColor(...C.primary);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text('THIRD-PARTY RISK MANAGEMENT (TPRM)', ML, 20);

  doc.setTextColor(...C.white);
  doc.setFontSize(20);
  doc.text('RAPPORT EXÉCUTIF', ML, 36);
  doc.text('DES RISQUES FOURNISSEUR', ML, 48);

  doc.setTextColor(...C.primary);
  doc.setFontSize(14);
  doc.text(supplier.name, ML, 63);

  // Metadata row
  y = 82;
  const infoCol = (lbl: string, val: string, x: number) => {
    h.label7(lbl, x, y);
    h.value9(val, x, y + 6);
  };

  infoCol('Date', new Date().toLocaleDateString('fr-FR'), ML);
  infoCol('Secteur', supplier.industry || 'Non spécifié', ML + 50);
  infoCol('Pays', supplier.country || 'Non spécifié', ML + 100);
  infoCol('Taille', supplier.size || 'Non spécifiée', ML + 140);
  y += 16;

  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.3);
  doc.line(ML, y, PW - ML, y);
  y += 8;

  if (!assessment) {
    doc.setFontSize(10);
    doc.setTextColor(...C.muted);
    doc.setFont('helvetica', 'italic');
    doc.text('Aucune évaluation disponible pour ce fournisseur.', ML, y + 20);
    doc.save(`RC_Executif_${supplier.name.replace(/\s+/g, '_')}.pdf`);
    return;
  }

  const score = assessment.overall_score ?? 0;
  const scoreCol = scoreColor(score);

  // Big score display
  doc.setFontSize(7);
  h.label7('SCORE GLOBAL', ML, y);
  h.label7('CRITICITÉ MÉTIER', ML + 50, y);
  h.label7('NIVEAU DE RISQUE', ML + 110, y);
  y += 5;

  doc.setFontSize(28);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...scoreCol);
  doc.text(String(score), ML, y + 10);
  doc.setFontSize(12);
  doc.setTextColor(...C.muted);
  doc.text('/100', ML + 16, y + 10);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...C.slate);
  doc.text(assessment.business_criticality || '—', ML + 50, y + 10);

  const lvl = score >= 80 ? 'FAIBLE' : score >= 60 ? 'MODÉRÉ' : score >= 40 ? 'ÉLEVÉ' : 'CRITIQUE';
  const lvlCol = score >= 80 ? C.green : score >= 60 ? C.yellow : score >= 40 ? C.orange : C.red;
  doc.setFillColor(...lvlCol);
  doc.roundedRect(ML + 108, y + 2, 38, 10, 1.5, 1.5, 'F');
  doc.setTextColor(...C.white);
  doc.setFontSize(8.5);
  doc.text(lvl, ML + 127, y + 9, { align: 'center' });
  y += 22;

  // Scores table
  const rows: [string, string][] = [
    ['Gestion des vulnérabilités',  assessment.vulnerability_management_score != null ? `${assessment.vulnerability_management_score}/100` : 'N/A'],
    ["Politique de sécurité",       assessment.security_policy_score != null ? `${assessment.security_policy_score}/100` : 'N/A'],
    ['Gestion des accès',           assessment.access_management_score != null ? `${assessment.access_management_score}/100` : 'N/A'],
    ['Chiffrement',                 assessment.encryption_score != null ? `${assessment.encryption_score}/100` : 'N/A'],
    ["Continuité d'activité",       assessment.continuity_score != null ? `${assessment.continuity_score}/100` : 'N/A'],
    ['Assurance & garantie',        assessment.insurance_score != null ? `${assessment.insurance_score}/100` : 'N/A'],
    ['Qualité & retours',           assessment.quality_score != null ? `${assessment.quality_score}/100` : 'N/A'],
    ['Délais de livraison',         assessment.delivery_score != null ? `${assessment.delivery_score}/100` : 'N/A'],
    ['Conformité (ESG/RGPD)',       assessment.compliance_score != null ? `${assessment.compliance_score}/100` : 'N/A'],
    ['Surface d\'attaque (OSINT)', assessment.attack_surface_score != null ? `${assessment.attack_surface_score}/100` : 'N/A'],
    ['Renseignement sur les menaces', assessment.threat_intel_score != null ? `${assessment.threat_intel_score}/100` : 'N/A'],
  ].filter(r => r[1] !== 'N/A') as [string, string][];

  autoTable(doc, {
    startY: y,
    head: [['Domaine d\'évaluation', 'Score']],
    body: rows,
    theme: 'striped',
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [C.dark[0], C.dark[1], C.dark[2]], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'center', fontStyle: 'bold', cellWidth: 30 } },
  });
  y = (doc as any).lastAutoTable.finalY + 10;

  // Recommendations
  if (assessment.recommendations && assessment.recommendations.length > 0) {
    if (y + 20 > PH - 16) { doc.addPage(); y = 14; }
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.dark);
    doc.text('Recommandations', ML, y);
    y += 6;

    assessment.recommendations.slice(0, 8).forEach((rec: string) => {
      const lines = doc.splitTextToSize(`• ${rec}`, CW - 4);
      if (y + lines.length * 5 > PH - 16) { doc.addPage(); y = 14; }
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...C.slate);
      doc.text(lines, ML + 2, y);
      y += lines.length * 5 + 1;
    });
  }

  // Footer on all pages
  const total = (doc.internal as any).getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFillColor(...C.light);
    doc.rect(0, PH - 8, PW, 8, 'F');
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.2);
    doc.line(0, PH - 8, PW, PH - 8);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.muted);
    doc.text('Riskora — Rapport Exécutif — CONFIDENTIEL', ML, PH - 3);
    doc.text(`Page ${i} / ${total}`, PW - ML, PH - 3, { align: 'right' });
  }

  doc.save(`RC_Executif_${supplier.name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`);
};

// ─── Full TPRM Evaluation Report ──────────────────────────────────────────────

export const generateEvaluationDetailedPdf = (data: EvaluationData) => {
  const compositeScore = data.compositeRiskScore;
  const criticalityScore = data.criticalityScore;

  if (!compositeScore) {
    console.error('generateEvaluationDetailedPdf: compositeRiskScore is null');
    return;
  }

  // Build structured report
  const requiredDocs = getRequiredDocumentsForSupplier(
    data.supplierScenario ?? 'new',
    data.supplierSector ?? 'it',
    compositeScore.criticalityLevel,
  );
  const totalQ = data.questionnaireResponses.length + data.unansweredQuestions.length;
  const answerRate = totalQ > 0 ? data.questionnaireResponses.length / totalQ : 0;
  const criticalFailCount = data.questionnaireResponses.filter(r => {
    const q = QUESTION_MAP[r.questionId];
    return q && q.riskWeight >= 4 && r.answer === false;
  }).length;

  const report = generateEvaluationReport({
    evaluationData: data,
    compositeScore,
    criticalityScore,
    questionnaireAnswerRate: answerRate,
    highWeightFailureCount: criticalFailCount,
    requiredDocuments: requiredDocs,
    sanctionsRiskLevel: compositeScore.pillarScores.sanctionsIntelligence >= 70 ? 'clear' : 'medium',
  });

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const h = makeHelpers(doc);
  const { PW, PH, ML, CW } = h;
  let y = 0;

  // ─── Helper shorthands ────────────────────────────────────────────────────
  const runHeader = (title: string) => h.runningHeader(title);

  const checkPage = (needed: number, headerTitle = '') => {
    if (y + needed > PH - 16) {
      doc.addPage();
      y = 14;
      if (headerTitle) runHeader(headerTitle);
    }
  };

  const section = (num: string, title: string) => {
    const label = num ? `${num}  ${title.toUpperCase()}` : title.toUpperCase();
    checkPage(14, title);
    doc.setFillColor(...C.primary);
    doc.rect(ML, y, CW, 7.5, 'F');
    doc.setTextColor(...C.white);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text(label, ML + 3, y + 5.2);
    y += 11;
  };

  const subSection = (title: string) => {
    checkPage(12, title);
    doc.setFillColor(...C.light);
    doc.rect(ML, y, CW, 6.5, 'F');
    doc.setFillColor(...C.primary);
    doc.rect(ML, y, 2.5, 6.5, 'F');
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.dark);
    doc.text(title, ML + 5, y + 4.5);
    y += 9;
  };

  const bodyLine = (text: string, indent = 0, color: RGB = C.slate) => {
    const lines = doc.splitTextToSize(text, CW - indent - 2);
    checkPage(lines.length * 4.5 + 2);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...color);
    doc.text(lines, ML + indent, y);
    y += lines.length * 4.5 + 2;
  };

  const pageFooter = () => {
    const total = (doc.internal as any).getNumberOfPages();
    for (let i = 2; i <= total; i++) {
      doc.setPage(i);
      doc.setFillColor(...C.light);
      doc.rect(0, PH - 8, PW, 8, 'F');
      doc.setDrawColor(...C.border);
      doc.setLineWidth(0.2);
      doc.line(0, PH - 8, PW, PH - 8);
      doc.setFontSize(7);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...C.muted);
      doc.text(`Riskora TPRM  ·  ${data.supplierName}  ·  CONFIDENTIEL`, ML, PH - 3);
      doc.text(`Page ${i} / ${total}`, PW - ML, PH - 3, { align: 'right' });
    }
  };

  // ══════════════════════════════════════════════════════════════════════════
  // PAGE 1 — COVER
  // ══════════════════════════════════════════════════════════════════════════

  // Dark header band
  doc.setFillColor(...C.dark);
  doc.rect(0, 0, PW, 78, 'F');
  doc.setFillColor(...C.primary);
  doc.rect(0, 78, PW, 2.5, 'F');

  // Left accent stripe
  doc.setFillColor(...C.primary);
  doc.rect(0, 0, 4, 78, 'F');

  // Report type label
  doc.setTextColor(...C.primary);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text('THIRD-PARTY RISK MANAGEMENT (TPRM)', ML + 6, 18);

  // Main title
  doc.setTextColor(...C.white);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text("RAPPORT D'ÉVALUATION", ML + 6, 34);
  doc.text('DES RISQUES FOURNISSEUR', ML + 6, 47);

  // Supplier name
  doc.setTextColor(...C.primary);
  doc.setFontSize(15);
  doc.text(data.supplierName || 'Fournisseur', ML + 6, 64);

  // Risk level badge (top-right)
  const rCol = riskColor(compositeScore.criticalityLevel);
  const rLbl = riskLevelLabel(compositeScore.criticalityLevel);
  doc.setFillColor(...rCol);
  doc.roundedRect(PW - ML - 46, 22, 46, 20, 2, 2, 'F');
  doc.setTextColor(...C.white);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.text('NIVEAU DE RISQUE', PW - ML - 23, 30, { align: 'center' });
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(rLbl, PW - ML - 23, 38, { align: 'center' });

  // Metadata grid
  y = 90;
  const midX = ML + CW / 2;
  const infoCell = (lbl: string, val: string, x: number, iy: number) => {
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.muted);
    doc.text(lbl.toUpperCase(), x, iy);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.dark);
    doc.text(val || '—', x, iy + 5.5);
  };

  infoCell('Rapport ID',        report.metadata.reportId,     ML,    y);
  infoCell('Date de génération', new Date().toLocaleDateString('fr-FR'), midX, y);
  y += 13;
  infoCell('Client',     data.clientName || '—',     ML,    y);
  infoCell('Consultant', data.consultantName || '—', midX,  y);
  y += 13;
  infoCell('Secteur', data.supplierSector === 'it' ? 'Technologie de l\'Information' : 'Hors-IT', ML, y);
  infoCell('Scénario', data.supplierScenario === 'new' ? 'Nouveau fournisseur' : data.supplierScenario === 'referenced' ? 'Référencé' : 'Existant', midX, y);

  // Divider
  y += 16;
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.3);
  doc.line(ML, y, PW - ML, y);
  y += 8;

  // Score summary row
  const scoreVal = compositeScore.overallScore;
  const scoreCol = scoreColor(scoreVal);
  doc.setFontSize(6.5);
  doc.setTextColor(...C.muted);
  doc.text('SCORE GLOBAL', ML, y);
  doc.text('NOTE', ML + 48, y);
  doc.text('CONFIANCE', ML + 80, y);
  doc.text('COMPLÉTUDE', ML + 120, y);
  doc.text('PROCHAINE RÉVISION', ML + 156, y);
  y += 5.5;

  doc.setFontSize(26);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...scoreCol);
  doc.text(String(scoreVal), ML, y + 10);
  doc.setFontSize(9);
  doc.setTextColor(...C.muted);
  doc.text('/100', ML + 17, y + 10);

  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...scoreCol);
  doc.text(report.headline.riskGrade, ML + 48, y + 10);

  doc.setFontSize(13);
  doc.setTextColor(...C.slate);
  doc.text(`${compositeScore.confidence.score}`, ML + 80, y + 10);
  doc.setFontSize(8);
  doc.setTextColor(...C.muted);
  doc.text('/100', ML + 91, y + 10);

  doc.setFontSize(13);
  doc.setTextColor(...C.slate);
  doc.text(`${compositeScore.dataCompleteness}%`, ML + 120, y + 10);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...C.slate);
  doc.text(report.headline.nextReviewDate, ML + 156, y + 10);

  y += 20;

  // Recommendation box
  const recColorMap: Record<string, RGB> = {
    approve: C.green, conditional_approve: C.yellow, escalate: C.orange, reject: C.red,
  };
  const recLabelMap: Record<string, string> = {
    approve: '✓  APPROUVÉ',
    conditional_approve: '⚠  APPROBATION CONDITIONNELLE',
    escalate: '!  ESCALADE REQUISE',
    reject: '✗  REJETÉ',
  };
  const recCol = recColorMap[report.headline.approvalRecommendation] ?? C.gray;
  const recLbl = recLabelMap[report.headline.approvalRecommendation] ?? 'INCONNU';

  doc.setFillColor(...recCol);
  doc.roundedRect(ML, y, CW, 16, 1.5, 1.5, 'F');
  doc.setTextColor(...C.white);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(recLbl, ML + 5, y + 7);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  const ratLines = doc.splitTextToSize(report.headline.approvalRationale, CW - 10);
  doc.text(ratLines, ML + 5, y + 13);
  y += 22;

  // Confidentiality notice
  y = PH - 24;
  doc.setFillColor(...C.light);
  doc.rect(ML, y, CW, 12, 'F');
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.2);
  doc.rect(ML, y, CW, 12);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(...C.muted);
  const confText = 'Document strictement confidentiel — destiné exclusivement à l\'organisation mentionnée ci-dessus. Toute reproduction ou divulgation non autorisée est interdite.';
  doc.text(doc.splitTextToSize(confText, CW - 6), ML + 3, y + 4.5);

  // ══════════════════════════════════════════════════════════════════════════
  // PAGE 2 — SYNTHÈSE EXÉCUTIVE
  // ══════════════════════════════════════════════════════════════════════════
  doc.addPage();
  runHeader('Synthèse Exécutive');
  y = 16;

  section('', 'SYNTHÈSE EXÉCUTIVE');

  // One-line summary
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(...C.slate);
  const sumLines = doc.splitTextToSize(report.executiveSummary.oneLineSummary, CW);
  doc.text(sumLines, ML, y);
  y += sumLines.length * 5 + 6;

  // 4 KPI boxes
  const kpiW = (CW - 9) / 4;
  const kpiH = 22;
  const kpis = [
    { lbl: 'Score global',       val: `${compositeScore.overallScore}/100`, sub: `Note ${report.headline.riskGrade}`, col: scoreColor(scoreVal) },
    { lbl: 'Niveau de risque',   val: report.headline.riskLevelLabel,       sub: compositeScore.criticalityLevel,     col: riskColor(compositeScore.criticalityLevel) },
    { lbl: 'Niveau de confiance', val: compositeScore.confidence.level,      sub: `Score ${compositeScore.confidence.score}/100`, col: C.primary },
    { lbl: 'Surveillance',       val: report.headline.monitoringFrequency,  sub: `Révision ${report.headline.nextReviewDate}`, col: C.slate },
  ];
  kpis.forEach((k, i) => {
    const kx = ML + i * (kpiW + 3);
    doc.setFillColor(...C.light);
    doc.rect(kx, y, kpiW, kpiH, 'F');
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.2);
    doc.rect(kx, y, kpiW, kpiH);
    doc.setFillColor(...k.col);
    doc.rect(kx, y, kpiW, 2, 'F');
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.muted);
    doc.text(k.lbl.toUpperCase(), kx + kpiW / 2, y + 8, { align: 'center' });
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(k.col[0], k.col[1], k.col[2]);
    doc.text(k.val, kx + kpiW / 2, y + 15, { align: 'center' });
    doc.setFontSize(6);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.muted);
    const sub = doc.splitTextToSize(k.sub, kpiW - 2);
    doc.text(sub[0], kx + kpiW / 2, y + 20, { align: 'center' });
  });
  y += kpiH + 8;

  // Pillar scorecard table
  const ps = compositeScore.pillarScores;
  const pw = compositeScore.pillarWeights;
  autoTable(doc, {
    startY: y,
    head: [['Pilier TPRM', 'Score', 'Poids', 'Contribution pondérée', 'Statut']],
    body: [
      ['Maturité Questionnaire', `${ps.questionnaireMaturity}/100`, `${(pw.questionnaireMaturity * 100).toFixed(0)}%`, `${(ps.questionnaireMaturity * pw.questionnaireMaturity).toFixed(1)} pts`, report.pillars.questionnaire.status.toUpperCase()],
      ['Exposition Criticité',   `${ps.criticalityExposure}/100`,   `${(pw.criticalityExposure * 100).toFixed(0)}%`,   `${(ps.criticalityExposure   * pw.criticalityExposure).toFixed(1)} pts`,   report.pillars.criticality.status.toUpperCase()],
      ['Conformité Documentaire', `${ps.documentCompliance}/100`,   `${(pw.documentCompliance * 100).toFixed(0)}%`,    `${(ps.documentCompliance    * pw.documentCompliance).toFixed(1)} pts`,    report.pillars.documents.status.toUpperCase()],
      ['Criblage Sanctions',     `${ps.sanctionsIntelligence}/100`, `${(pw.sanctionsIntelligence * 100).toFixed(0)}%`, `${(ps.sanctionsIntelligence * pw.sanctionsIntelligence).toFixed(1)} pts`, report.pillars.sanctions.status.toUpperCase()],
    ],
    theme: 'striped',
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [C.dark[0], C.dark[1], C.dark[2]], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'center', fontStyle: 'bold' }, 2: { halign: 'center' }, 3: { halign: 'center' }, 4: { halign: 'center' } },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  // Strengths vs Risks side-by-side
  const colW = (CW - 5) / 2;

  subSection('POINTS FORTS');
  report.executiveSummary.keyStrengths.slice(0, 4).forEach(s => {
    checkPage(10, 'Synthèse Exécutive');
    doc.setFillColor(...C.greenBg);
    const sl = doc.splitTextToSize(`✓  ${s}`, colW - 6);
    doc.rect(ML, y - 1, CW, sl.length * 4.5 + 3, 'F');
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.green);
    doc.text(sl, ML + 3, y + 2);
    y += sl.length * 4.5 + 4;
  });

  subSection('RISQUES PRINCIPAUX');
  report.executiveSummary.keyRisks.slice(0, 4).forEach(r => {
    checkPage(10, 'Synthèse Exécutive');
    doc.setFillColor(...C.redBg);
    const rl = doc.splitTextToSize(`✗  ${r}`, CW - 6);
    doc.rect(ML, y - 1, CW, rl.length * 4.5 + 3, 'F');
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.red);
    doc.text(rl, ML + 3, y + 2);
    y += rl.length * 4.5 + 4;
  });

  if (report.executiveSummary.immediateActions.length > 0) {
    subSection('ACTIONS IMMÉDIATES REQUISES (< 48h)');
    report.executiveSummary.immediateActions.forEach(a => {
      checkPage(8, 'Synthèse Exécutive');
      const al = doc.splitTextToSize(`⚠  ${a}`, CW - 6);
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...C.orange);
      doc.text(al, ML + 3, y);
      y += al.length * 4.5 + 3;
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PAGE 3+ — 6 ÉTAPES D'ÉVALUATION
  // ══════════════════════════════════════════════════════════════════════════
  doc.addPage();
  runHeader("Étapes d'Évaluation");
  y = 16;

  // ── ÉTAPE 1: QUALIFICATION DU SERVICE ─────────────────────────────────────
  section('01', 'QUALIFICATION DU SERVICE');

  const ss = data.serviceSelection;
  const step1: [string, string][] = [
    ["Type de service",         ss.serviceType?.replace(/_/g, ' ') || '—'],
    ["Description",             ss.serviceDescription || 'Aucune description fournie'],
    ["Périmètre géographique",  ss.geographicScope || '—'],
    ["Valeur contractuelle",    ss.contractValue ? `${ss.contractValue.toLocaleString('fr-FR')} €` : '—'],
    ["Durée du contrat",        ss.contractDuration ? `${ss.contractDuration} mois` : '—'],
    ["Date de début",           ss.serviceStartDate || '—'],
    ["Date de renouvellement",  ss.renewalDate || '—'],
  ];
  if (ss.numberOfUsers) step1.push(["Nombre d'utilisateurs", String(ss.numberOfUsers)]);
  if (ss.dataVolumeHandled) step1.push(["Volume de données", ss.dataVolumeHandled]);
  if (ss.systemsConcerned?.length) step1.push(["Systèmes concernés", ss.systemsConcerned.join(', ')]);
  if (ss.additionalNotes) step1.push(["Notes complémentaires", ss.additionalNotes]);

  autoTable(doc, {
    startY: y,
    body: step1,
    theme: 'plain',
    styles: { fontSize: 8, cellPadding: 3 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 58, textColor: [C.slate[0], C.slate[1], C.slate[2]] } },
    alternateRowStyles: { fillColor: [C.light[0], C.light[1], C.light[2]] },
  });
  y = (doc as any).lastAutoTable.finalY + 10;

  // ── ÉTAPE 2: CONFORMITÉ DOCUMENTAIRE ──────────────────────────────────────
  section('02', 'CONFORMITÉ DOCUMENTAIRE');

  const ds = report.documentStatus;
  const docKpiW = (CW - 6) / 3;
  const docKpis = [
    { lbl: 'Obligatoires collectés', val: `${ds.mandatoryCollected}/${ds.mandatoryRequired}`, pct: ds.mandatoryCompletionRate },
    { lbl: 'Optionnels collectés',   val: `${ds.optionalCollected}/${ds.optionalRequired}`,   pct: ds.optionalRequired > 0 ? ds.optionalCollected / ds.optionalRequired : 1 },
    { lbl: 'Documents vérifiés',     val: `${ds.verifiedCount}/${ds.totalCollected}`,         pct: ds.totalCollected > 0 ? ds.verifiedCount / ds.totalCollected : 1 },
  ];
  docKpis.forEach((k, i) => {
    const kx = ML + i * (docKpiW + 3);
    const col = k.pct >= 0.9 ? C.green : k.pct >= 0.6 ? C.yellow : C.red;
    doc.setFillColor(...C.light);
    doc.rect(kx, y, docKpiW, 16, 'F');
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.2);
    doc.rect(kx, y, docKpiW, 16);
    doc.setFillColor(...col);
    doc.rect(kx, y, docKpiW, 1.5, 'F');
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.muted);
    doc.text(k.lbl.toUpperCase(), kx + docKpiW / 2, y + 6, { align: 'center' });
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...col);
    doc.text(k.val, kx + docKpiW / 2, y + 13, { align: 'center' });
  });
  y += 20;

  if (data.collectedDocuments.length > 0) {
    const docRows = data.collectedDocuments.slice(0, 20).map(d => [
      d.fileName,
      d.verified ? 'Vérifié ✓' : 'En attente',
      d.uploadedAt ? new Date(d.uploadedAt).toLocaleDateString('fr-FR') : '—',
      d.expiryDate ? new Date(d.expiryDate).toLocaleDateString('fr-FR') : '—',
      d.notes || '—',
    ]);
    autoTable(doc, {
      startY: y,
      head: [['Document', 'Statut', 'Déposé le', 'Expire le', 'Notes']],
      body: docRows,
      theme: 'striped',
      styles: { fontSize: 7.5, cellPadding: 2.5 },
      headStyles: { fillColor: [C.slate[0], C.slate[1], C.slate[2]], textColor: 255, fontStyle: 'bold' },
      columnStyles: {
        1: { halign: 'center', cellWidth: 22 },
        2: { halign: 'center', cellWidth: 22 },
        3: { halign: 'center', cellWidth: 22 },
        4: { cellWidth: 35 },
      },
      didParseCell: (hookData: any) => {
        if (hookData.column.index === 1) {
          if (hookData.cell.text[0].includes('✓')) hookData.cell.styles.textColor = [22, 163, 74];
          else hookData.cell.styles.textColor = [161, 98, 7];
        }
      },
    });
    y = (doc as any).lastAutoTable.finalY + 5;
  }

  if (ds.missingMandatoryIds.length > 0) {
    checkPage(10);
    doc.setFillColor(...C.redBg);
    doc.rect(ML, y, CW, 8, 'F');
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.red);
    doc.text(`⚠  Documents obligatoires manquants : ${ds.missingMandatoryIds.join(', ')}`, ML + 3, y + 5.5);
    y += 12;
  }

  // ── ÉTAPE 3: QUESTIONNAIRE DE MATURITÉ ────────────────────────────────────
  section('03', 'MATURITÉ & QUESTIONNAIRE DE SÉCURITÉ');

  // Answer rate bar
  const qa = report.questionnaireAnalysis;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...C.slate);
  doc.text('Taux de réponse global :', ML, y);
  const arCol = qa.overallAnswerRatePercent >= 80 ? C.green : qa.overallAnswerRatePercent >= 50 ? C.yellow : C.red;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...arCol);
  doc.text(`${qa.overallAnswerRatePercent}%`, ML + 42, y);
  if (qa.highWeightFailureCount > 0) {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.slate);
    doc.text('  ·  Contrôles critiques échoués :', ML + 58, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.red);
    doc.text(String(qa.highWeightFailureCount), ML + 118, y);
  }
  y += 7;

  if (qa.weakestCategory) {
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.slate);
    doc.text(`Catégorie la plus faible : ${qa.weakestCategory.label} (${qa.weakestCategory.score}/100)`, ML, y);
    y += 5;
  }

  if (qa.categoryScores.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [['Catégorie de sécurité', 'Réponses', 'Couverture', 'Score maturity']],
      body: qa.categoryScores.map(c => [
        c.label,
        `${c.answeredCount}/${c.totalCount}`,
        `${(c.coverageRate * 100).toFixed(0)}%`,
        `${c.score}/100`,
      ]),
      theme: 'striped',
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [C.slate[0], C.slate[1], C.slate[2]], textColor: 255, fontStyle: 'bold' },
      columnStyles: {
        1: { halign: 'center', cellWidth: 25 },
        2: { halign: 'center', cellWidth: 25 },
        3: { halign: 'center', cellWidth: 30, fontStyle: 'bold' },
      },
      didParseCell: (hookData: any) => {
        if (hookData.column.index === 3 && hookData.section === 'body') {
          const val = parseInt(hookData.cell.text[0]);
          if (!isNaN(val)) {
            hookData.cell.styles.textColor = val >= 70 ? [22, 163, 74] : val >= 50 ? [161, 98, 7] : [185, 28, 28];
          }
        }
      },
    });
    y = (doc as any).lastAutoTable.finalY + 8;
  }

  // Critical failures list
  const critFails = data.questionnaireResponses.filter(r => {
    const q = QUESTION_MAP[r.questionId];
    return q && q.riskWeight >= 4 && r.answer === false;
  }).slice(0, 10);

  if (critFails.length > 0) {
    checkPage(15, "Étapes d'Évaluation");
    doc.setFillColor(...C.redBg);
    doc.rect(ML, y, CW, 7.5, 'F');
    doc.setFillColor(...C.red);
    doc.rect(ML, y, 2.5, 7.5, 'F');
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.red);
    doc.text('CONTRÔLES CRITIQUES ABSENTS  (poids ≥ 4/5)', ML + 5, y + 5);
    y += 10;
    critFails.forEach(r => {
      const q = QUESTION_MAP[r.questionId];
      if (!q) return;
      const lines = doc.splitTextToSize(`•  ${q.questionFr}`, CW - 8);
      checkPage(lines.length * 4.5 + 2, "Étapes d'Évaluation");
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...C.red);
      doc.text(lines, ML + 5, y);
      y += lines.length * 4.5 + 1.5;
    });
    y += 4;
  }

  // ── ÉTAPE 4: ÉVALUATION DE LA CRITICITÉ ───────────────────────────────────
  section('04', 'ÉVALUATION DE LA CRITICITÉ');

  const dims = report.dimensions;
  autoTable(doc, {
    startY: y,
    head: [['Dimension de Criticité', "Score d'Exposition (0–100)", 'Niveau d\'Impact', 'Principaux facteurs']],
    body: [
      [dims.businessImpact.nameFr,        `${dims.businessImpact.score}`,        dims.businessImpact.level.toUpperCase(),        dims.businessImpact.topFactors.join(' · ') || '—'],
      [dims.dataAccess.nameFr,            `${dims.dataAccess.score}`,            dims.dataAccess.level.toUpperCase(),            dims.dataAccess.topFactors.join(' · ') || '—'],
      [dims.systemAccess.nameFr,          `${dims.systemAccess.score}`,          dims.systemAccess.level.toUpperCase(),          dims.systemAccess.topFactors.join(' · ') || '—'],
      [dims.operationalDependency.nameFr, `${dims.operationalDependency.score}`, dims.operationalDependency.level.toUpperCase(), dims.operationalDependency.topFactors.join(' · ') || '—'],
      [dims.regulatoryCompliance.nameFr,  `${dims.regulatoryCompliance.score}`,  dims.regulatoryCompliance.level.toUpperCase(),  dims.regulatoryCompliance.topFactors.join(' · ') || '—'],
    ],
    theme: 'striped',
    styles: { fontSize: 7.5, cellPadding: 3 },
    headStyles: { fillColor: [C.dark[0], C.dark[1], C.dark[2]], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      1: { halign: 'center', cellWidth: 35, fontStyle: 'bold' },
      2: { halign: 'center', cellWidth: 25 },
    },
    didParseCell: (hookData: any) => {
      if (hookData.column.index === 1 && hookData.section === 'body') {
        const v = parseInt(hookData.cell.text[0]);
        if (!isNaN(v)) hookData.cell.styles.textColor = riskColor(v >= 75 ? 'very_high' : v >= 50 ? 'high' : v >= 25 ? 'medium' : 'low');
      }
      if (hookData.column.index === 2 && hookData.section === 'body') {
        const txt = hookData.cell.text[0];
        if (txt === 'CRITICAL' || txt === 'HIGH') hookData.cell.styles.textColor = C.red;
        else if (txt === 'MEDIUM') hookData.cell.styles.textColor = C.yellow;
        else hookData.cell.styles.textColor = C.green;
      }
    },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  // Risk factors
  if (report.riskFactors.length > 0) {
    checkPage(12, "Étapes d'Évaluation");
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.dark);
    doc.text('Facteurs de risque identifiés :', ML, y);
    y += 5;
    report.riskFactors.slice(0, 6).forEach(f => bodyLine(`•  ${f}`, 3, C.slate));
    y += 2;
  }
  if (report.mitigatingFactors.length > 0) {
    checkPage(12, "Étapes d'Évaluation");
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.dark);
    doc.text('Facteurs atténuants :', ML, y);
    y += 5;
    report.mitigatingFactors.slice(0, 4).forEach(f => bodyLine(`✓  ${f}`, 3, C.green));
    y += 2;
  }

  // ── ÉTAPE 5: SCORE DE RISQUE COMPOSITE ────────────────────────────────────
  section('05', 'SCORE DE RISQUE COMPOSITE');

  // Pillar bars
  const pillarDefs = [
    { label: 'Maturité Questionnaire', score: ps.questionnaireMaturity, weight: pw.questionnaireMaturity, findings: report.pillars.questionnaire.findings },
    { label: 'Exposition Criticité',   score: ps.criticalityExposure,   weight: pw.criticalityExposure,   findings: report.pillars.criticality.findings },
    { label: 'Conformité Documentaire', score: ps.documentCompliance,   weight: pw.documentCompliance,    findings: report.pillars.documents.findings },
    { label: 'Criblage Sanctions',     score: ps.sanctionsIntelligence, weight: pw.sanctionsIntelligence, findings: report.pillars.sanctions.findings },
  ];
  pillarDefs.forEach(p => {
    checkPage(18, "Étapes d'Évaluation");
    const pCol = scoreColor(p.score);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.dark);
    doc.text(p.label, ML, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.muted);
    doc.text(`poids ${(p.weight * 100).toFixed(0)}%`, ML + 65, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...pCol);
    doc.text(`${p.score}/100`, PW - ML, y, { align: 'right' });
    y += 4;
    // bar
    doc.setFillColor(...C.border);
    doc.rect(ML, y, CW, 3, 'F');
    doc.setFillColor(...pCol);
    doc.rect(ML, y, (p.score / 100) * CW, 3, 'F');
    y += 6;
    if (p.findings[0]) {
      const fl = doc.splitTextToSize(`  ↳  ${p.findings[0]}`, CW - 4);
      doc.setFontSize(7);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(...C.muted);
      doc.text(fl, ML + 2, y);
      y += fl.length * 3.5 + 1;
    }
    y += 3;
  });

  // Composite score banner
  checkPage(14);
  const bannerCol = riskColor(compositeScore.criticalityLevel);
  doc.setFillColor(...bannerCol);
  doc.roundedRect(ML, y, CW, 12, 1.5, 1.5, 'F');
  doc.setTextColor(...C.white);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.text('SCORE COMPOSITE GLOBAL', ML + 4, y + 5);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `${compositeScore.overallScore}/100  —  ${report.headline.riskLevelLabel.toUpperCase()}  (Grade ${report.headline.riskGrade})`,
    ML + 4, y + 10.5
  );
  y += 16;

  // ── ÉTAPE 6: VALIDATION ───────────────────────────────────────────────────
  section('06', 'VALIDATION & NOTES DE RÉVISION');

  const notes = data.reviewNotes?.trim() || 'Aucune note de révision.';
  const noteLines = doc.splitTextToSize(notes, CW - 6);
  checkPage(noteLines.length * 5 + 10);
  doc.setFillColor(...C.light);
  doc.rect(ML, y, CW, noteLines.length * 5 + 8, 'F');
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.2);
  doc.rect(ML, y, CW, noteLines.length * 5 + 8);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...C.slate);
  doc.text(noteLines, ML + 3, y + 5.5);
  y += noteLines.length * 5 + 12;

  if (data.reviewedBy || data.reviewedAt) {
    doc.setFontSize(7.5);
    doc.setTextColor(...C.muted);
    const revLine = [
      data.reviewedBy ? `Révisé par : ${data.reviewedBy}` : '',
      data.reviewedAt ? `Le ${new Date(data.reviewedAt).toLocaleDateString('fr-FR')}` : '',
    ].filter(Boolean).join('  ·  ');
    doc.text(revLine, ML, y);
    y += 8;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PAGE N — RECOMMANDATIONS & PLAN DE SURVEILLANCE
  // ══════════════════════════════════════════════════════════════════════════
  doc.addPage();
  runHeader("Plan d'Action & Surveillance");
  y = 16;

  section('', "PLAN D'ACTION & RECOMMANDATIONS");

  const recGroups = [
    { title: 'ACTIONS IMMÉDIATES  (< 30 jours)',   items: report.recommendations.immediate,  bgCol: C.redBg,    bar: C.red    },
    { title: 'COURT TERME  (30 – 90 jours)',        items: report.recommendations.shortTerm,  bgCol: C.orangeBg, bar: C.orange },
    { title: 'MOYEN TERME  (90 – 180 jours)',       items: report.recommendations.mediumTerm, bgCol: C.yellowBg, bar: C.yellow },
    { title: 'SURVEILLANCE CONTINUE',               items: report.recommendations.ongoing,    bgCol: C.greenBg,  bar: C.green  },
  ];

  recGroups.forEach(grp => {
    if (grp.items.length === 0) return;
    checkPage(16 + grp.items.length * 8, "Plan d'Action");
    doc.setFillColor(...grp.bgCol);
    doc.rect(ML, y, CW, 7.5, 'F');
    doc.setFillColor(...grp.bar);
    doc.rect(ML, y, 3, 7.5, 'F');
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.dark);
    doc.text(grp.title, ML + 6, y + 5.2);
    y += 10;
    grp.items.forEach(item => {
      const lines = doc.splitTextToSize(`•  ${item}`, CW - 8);
      checkPage(lines.length * 4.5 + 3, "Plan d'Action");
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...C.slate);
      doc.text(lines, ML + 5, y);
      y += lines.length * 4.5 + 2;
    });
    y += 4;
  });

  // Monitoring plan
  section('', 'PLAN DE SURVEILLANCE');

  const mp = report.monitoringPlan;
  autoTable(doc, {
    startY: y,
    body: [
      ["Fréquence de révision", mp.frequency],
      ["Prochaine révision",    mp.nextReviewDate],
    ],
    theme: 'plain',
    styles: { fontSize: 8, cellPadding: 3 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 58, textColor: [C.slate[0], C.slate[1], C.slate[2]] } },
    alternateRowStyles: { fillColor: [C.light[0], C.light[1], C.light[2]] },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  if (mp.keyIndicators.length > 0) {
    checkPage(15);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.dark);
    doc.text('Indicateurs clés à surveiller :', ML, y);
    y += 5;
    mp.keyIndicators.forEach(ind => {
      const l = doc.splitTextToSize(`→  ${ind}`, CW - 5);
      checkPage(l.length * 4.5 + 2, 'Surveillance');
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...C.slate);
      doc.text(l, ML + 3, y);
      y += l.length * 4.5 + 1.5;
    });
    y += 4;
  }

  if (mp.escalationTriggers.length > 0) {
    checkPage(15);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.dark);
    doc.text("Déclencheurs d'escalade :", ML, y);
    y += 5;
    mp.escalationTriggers.forEach(trig => {
      const l = doc.splitTextToSize(`⚡  ${trig}`, CW - 5);
      checkPage(l.length * 4.5 + 2, 'Surveillance');
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...C.red);
      doc.text(l, ML + 3, y);
      y += l.length * 4.5 + 1.5;
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  // ANNEXE — DÉTAIL DU QUESTIONNAIRE
  // ══════════════════════════════════════════════════════════════════════════
  if (data.questionnaireResponses.length > 0) {
    doc.addPage();
    runHeader('Annexe — Détail du Questionnaire');
    y = 16;

    section('', 'ANNEXE — DÉTAIL DES RÉPONSES AU QUESTIONNAIRE');

    // Group by category
    const byCat: Record<string, typeof data.questionnaireResponses> = {};
    data.questionnaireResponses.forEach(r => {
      const q = QUESTION_MAP[r.questionId];
      const cat = q?.category ?? 'other';
      if (!byCat[cat]) byCat[cat] = [];
      byCat[cat].push(r);
    });

    Object.entries(byCat).forEach(([cat, responses]) => {
      const catLabel = CATEGORY_LABELS[cat] ?? cat;
      checkPage(18, 'Annexe');

      doc.setFillColor(...C.light);
      doc.rect(ML, y, CW, 7, 'F');
      doc.setFillColor(...C.primary);
      doc.rect(ML, y, 2.5, 7, 'F');
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...C.primary);
      doc.text(catLabel.toUpperCase(), ML + 5, y + 4.8);
      y += 9;

      autoTable(doc, {
        startY: y,
        head: [['#', 'Question', 'Réponse', 'Observations']],
        body: responses.map((r, idx) => {
          const q = QUESTION_MAP[r.questionId];
          let ans = String(r.answer);
          if (r.answer === true)  ans = 'OUI';
          if (r.answer === false) ans = 'NON';
          return [String(idx + 1), q?.questionFr ?? r.questionId, ans, r.notes ?? ''];
        }),
        theme: 'striped',
        styles: { fontSize: 7, cellPadding: 2.2, overflow: 'linebreak' },
        headStyles: { fillColor: [C.slate[0], C.slate[1], C.slate[2]], textColor: 255, fontStyle: 'bold', fontSize: 7 },
        columnStyles: {
          0: { cellWidth: 8,  halign: 'center' },
          1: { cellWidth: 'auto' },
          2: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
          3: { cellWidth: 42 },
        },
        didParseCell: (hookData: any) => {
          if (hookData.column.index === 2 && hookData.section === 'body') {
            const v = hookData.cell.text[0];
            if (v === 'NON') hookData.cell.styles.textColor = [185, 28, 28];
            else if (v === 'OUI') hookData.cell.styles.textColor = [22, 163, 74];
          }
        },
      });
      y = (doc as any).lastAutoTable.finalY + 6;
    });
  }

  // ── Footer on every page except cover ────────────────────────────────────
  const totalPg = (doc.internal as any).getNumberOfPages();
  for (let i = 2; i <= totalPg; i++) {
    doc.setPage(i);
    doc.setFillColor(...C.light);
    doc.rect(0, PH - 8, PW, 8, 'F');
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.2);
    doc.line(0, PH - 8, PW, PH - 8);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.muted);
    doc.text(`Riskora TPRM  ·  ${data.supplierName}  ·  ${report.metadata.reportId}  ·  CONFIDENTIEL`, ML, PH - 3);
    doc.text(`${i} / ${totalPg}`, PW - ML, PH - 3, { align: 'right' });
  }

  const filename = `TPRM_${(data.supplierName ?? 'Fournisseur').replace(/\s+/g, '_').toUpperCase()}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
};

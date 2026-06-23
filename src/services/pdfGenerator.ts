import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { RiskScore } from './riskCalculator';
import { Supplier, SupplierAssessment, Client } from '@/types/database';

interface ReportData {
  supplier: Supplier;
  client: Client;
  assessment: SupplierAssessment;
  riskScore: RiskScore;
  generatedAt: Date;
  consultantName?: string;
}

const normalizeRiskScore = (input: unknown): RiskScore => {
  const raw = (input && typeof input === 'object') ? (input as Record<string, any>) : {};

  const normalizeBreakdown = () => {
    if (Array.isArray(raw.breakdown)) {
      return raw.breakdown.map((item: any) => ({
        category: String(item?.category ?? 'Catégorie'),
        score: Number(item?.score ?? 0),
        weight: Number(item?.weight ?? 0),
        weightedScore: Number(
          item?.weightedScore ?? ((Number(item?.score ?? 0) * Number(item?.weight ?? 0)))
        ),
      }));
    }

    if (raw.categoryBreakdown && typeof raw.categoryBreakdown === 'object') {
      const entries = Object.entries(raw.categoryBreakdown as Record<string, any>);
      const fallbackWeight = entries.length > 0 ? 1 / entries.length : 0;
      return entries.map(([category, values]) => {
        const score = Number(values?.score ?? 0);
        const weight = fallbackWeight;
        return {
          category,
          score,
          weight,
          weightedScore: Math.round(score * weight),
        };
      });
    }

    return [];
  };

  const recommendations = Array.isArray(raw.recommendations) ? raw.recommendations : [];
  const overallFindings = Array.isArray(raw.overallFindings)
    ? raw.overallFindings
    : (Array.isArray(raw.findings) ? raw.findings : []);
  const recommendedActions = Array.isArray(raw.recommendedActions)
    ? raw.recommendedActions
    : recommendations;
  const breakdown = normalizeBreakdown();

  return {
    overallScore: Number(raw.overallScore ?? 0),
    criticalityLevel: (raw.criticalityLevel ?? 'medium') as RiskScore['criticalityLevel'],
    breakdown,
    riskAssessments: Array.isArray(raw.riskAssessments)
      ? raw.riskAssessments
      : breakdown.map((item) => ({
        category: item.category,
        score: item.score,
        weight: item.weight,
        findings: [],
        recommendations: [],
      })),
    recommendations,
    overallFindings,
    mitigationPriority: (raw.mitigationPriority ?? 'medium') as RiskScore['mitigationPriority'],
    recommendedActions,
    monitoringFrequency: raw.monitoringFrequency === 'monthly' || raw.monitoringFrequency === 'quarterly' || raw.monitoringFrequency === 'annually'
      ? raw.monitoringFrequency
      : 'quarterly',
  };
};

// Teal accent matching the supplier questionnaire PDF
const TEAL: [number, number, number] = [0, 166, 160];
const DARK_BG: [number, number, number] = [31, 41, 55];
const LIGHT_BG: [number, number, number] = [245, 247, 250];
const ACCENT_LIGHT: [number, number, number] = [230, 250, 249];
const WHITE: [number, number, number] = [255, 255, 255];
const BLACK: [number, number, number] = [0, 0, 0];
const GRAY: [number, number, number] = [100, 100, 100];

const criticalityColors: Record<string, [number, number, number]> = {
  very_high: [220, 53, 69],
  high: [249, 115, 22],
  medium: [234, 179, 8],
  low: [34, 197, 94],
};

const criticalityLabels: Record<string, string> = {
  very_high: 'TRÈS ÉLEVÉ',
  high: 'ÉLEVÉ',
  medium: 'MOYEN',
  low: 'FAIBLE',
};

const criticalityGrades: Record<string, string> = {
  very_high: 'D',
  high: 'C',
  medium: 'B',
  low: 'A',
};

export async function generateRiskReport(data: ReportData): Promise<Blob> {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  const riskScore = normalizeRiskScore(data.riskScore);
  let y = 0;

  // ── Helpers ──
  const addText = (text: string, x: number, yPos: number, options?: {
    fontSize?: number;
    fontStyle?: 'normal' | 'bold' | 'italic';
    color?: [number, number, number];
    align?: 'left' | 'center' | 'right';
  }) => {
    const { fontSize = 11, fontStyle = 'normal', color = BLACK, align = 'left' } = options || {};
    doc.setFontSize(fontSize);
    doc.setFont('helvetica', fontStyle);
    doc.setTextColor(...color);
    doc.text(text, x, yPos, { align });
  };

  const checkNewPage = (needed: number) => {
    if (y + needed > pageHeight - 25) {
      doc.addPage();
      y = margin;
      return true;
    }
    return false;
  };

  const drawSectionHeader = (title: string) => {
    checkNewPage(20);
    doc.setFillColor(...TEAL);
    doc.roundedRect(margin, y, contentWidth, 10, 2, 2, 'F');
    addText(title, margin + 5, y + 7, { fontSize: 11, fontStyle: 'bold', color: WHITE });
    y += 15;
  };

  // Draw a horizontal bar for a score (0–100)
  const drawScoreBar = (x: number, yPos: number, width: number, score: number, label: string) => {
    const barHeight = 7;
    // Label
    addText(label, x, yPos - 1, { fontSize: 8, fontStyle: 'bold', color: DARK_BG });
    addText(`${Math.round(score)}/100`, x + width - 2, yPos - 1, { fontSize: 8, fontStyle: 'bold', color: DARK_BG, align: 'right' });

    // Background track
    doc.setFillColor(230, 230, 230);
    doc.roundedRect(x, yPos + 1, width, barHeight, 2, 2, 'F');

    // Filled portion
    const fillWidth = Math.max(2, (score / 100) * width);
    const barColor: [number, number, number] = score >= 75 ? [34, 197, 94] : score >= 50 ? [234, 179, 8] : score >= 25 ? [249, 115, 22] : [220, 53, 69];
    doc.setFillColor(...barColor);
    doc.roundedRect(x, yPos + 1, fillWidth, barHeight, 2, 2, 'F');
  };

  // Draw a circular gauge for the overall score
  const drawScoreGauge = (cx: number, cy: number, radius: number, score: number, gradeLabel: string) => {
    const gaugeColor = criticalityColors[riskScore.criticalityLevel] || criticalityColors.medium;
    // Outer ring (background)
    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(3);
    doc.circle(cx, cy, radius, 'S');

    // Draw arc segments (simulate by 36 small segments)
    const segments = 36;
    const filledSegments = Math.round((score / 100) * segments);
    for (let i = 0; i < filledSegments; i++) {
      const angle1 = (Math.PI * 2 * i / segments) - Math.PI / 2;
      const angle2 = (Math.PI * 2 * (i + 1) / segments) - Math.PI / 2;
      const x1 = cx + Math.cos(angle1) * radius;
      const y1 = cy + Math.sin(angle1) * radius;
      const x2 = cx + Math.cos(angle2) * radius;
      const y2 = cy + Math.sin(angle2) * radius;
      doc.setDrawColor(...gaugeColor);
      doc.setLineWidth(3.5);
      doc.line(x1, y1, x2, y2);
    }

    // Center text - score
    addText(String(Math.round(score)), cx, cy - 1, { fontSize: 22, fontStyle: 'bold', color: gaugeColor, align: 'center' });
    addText('/100', cx, cy + 6, { fontSize: 9, color: GRAY, align: 'center' });
    // Grade letter
    addText(`Grade ${gradeLabel}`, cx, cy + 13, { fontSize: 10, fontStyle: 'bold', color: gaugeColor, align: 'center' });
  };

  // ============================================
  // PAGE 1: COVER
  // ============================================

  // Top banner – teal gradient band
  doc.setFillColor(...TEAL);
  doc.rect(0, 0, pageWidth, 55, 'F');
  // Dark overlay stripe
  doc.setFillColor(0, 140, 135);
  doc.rect(0, 0, pageWidth, 12, 'F');

  addText('Riskora', margin, 9, { fontSize: 10, fontStyle: 'bold', color: [200, 255, 253] });
  addText('TPRM — Third Party Risk Management', pageWidth - margin, 9, { fontSize: 8, color: [200, 255, 253], align: 'right' });

  addText('RAPPORT D\'ÉVALUATION DES RISQUES FOURNISSEUR', pageWidth / 2, 30, { fontSize: 16, fontStyle: 'bold', color: WHITE, align: 'center' });
  addText(data.supplier.name.toUpperCase(), pageWidth / 2, 42, { fontSize: 14, fontStyle: 'bold', color: [200, 255, 253], align: 'center' });
  addText(`Généré le ${data.generatedAt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}`, pageWidth / 2, 51, { fontSize: 9, color: [220, 255, 253], align: 'center' });

  y = 68;

  // ── Document metadata box ──
  doc.setFillColor(...LIGHT_BG);
  doc.roundedRect(margin, y, contentWidth, 28, 3, 3, 'F');
  doc.setDrawColor(210, 210, 210);
  doc.roundedRect(margin, y, contentWidth, 28, 3, 3, 'S');

  const metaCol1 = margin + 5;
  const metaCol2 = margin + contentWidth / 2 + 5;
  addText('Client:', metaCol1, y + 8, { fontSize: 9, color: GRAY });
  addText(data.client.name, metaCol1 + 22, y + 8, { fontSize: 9, fontStyle: 'bold' });
  addText('Consultant:', metaCol1, y + 16, { fontSize: 9, color: GRAY });
  addText(data.consultantName || data.assessment.assessed_by || 'Non spécifié', metaCol1 + 30, y + 16, { fontSize: 9 });
  addText('ID Évaluation:', metaCol2, y + 8, { fontSize: 9, color: GRAY });
  addText(data.assessment.id.slice(0, 8).toUpperCase(), metaCol2 + 38, y + 8, { fontSize: 9, fontStyle: 'bold' });
  addText('Statut:', metaCol2, y + 16, { fontSize: 9, color: GRAY });
  addText(data.assessment.status === 'completed' ? 'Finalisé' : data.assessment.status === 'approved' ? 'Approuvé' : 'En cours', metaCol2 + 20, y + 16, { fontSize: 9, fontStyle: 'bold', color: TEAL });
  addText('Confidentiel', metaCol1, y + 24, { fontSize: 8, fontStyle: 'italic', color: [180, 50, 50] });
  y += 35;

  // ============================================
  // SECTION 1: EXECUTIVE SUMMARY
  // ============================================
  drawSectionHeader('SYNTHÈSE EXÉCUTIVE');

  // Two-column layout: Gauge on left, Summary on right
  const gaugeX = margin + 35;
  const gaugeY = y + 22;
  drawScoreGauge(gaugeX, gaugeY, 18, riskScore.overallScore, criticalityGrades[riskScore.criticalityLevel] || criticalityGrades.medium);

  // Right side summary
  const summaryX = margin + 80;
  const riskColor = criticalityColors[riskScore.criticalityLevel] || criticalityColors.medium;
  const riskLabel = criticalityLabels[riskScore.criticalityLevel] || criticalityLabels.medium;

  // Risk level badge
  doc.setFillColor(...riskColor);
  doc.roundedRect(summaryX, y, 72, 10, 2, 2, 'F');
  addText(`Criticité: ${riskLabel}`, summaryX + 36, y + 7, { fontSize: 10, fontStyle: 'bold', color: WHITE, align: 'center' });

  addText('Fréquence de surveillance:', summaryX, y + 18, { fontSize: 9, color: GRAY });
  const freqLabels: Record<string, string> = { monthly: 'Mensuelle', quarterly: 'Trimestrielle', annually: 'Annuelle' };
  addText(freqLabels[riskScore.monitoringFrequency] || riskScore.monitoringFrequency, summaryX + 58, y + 18, { fontSize: 9, fontStyle: 'bold' });

  addText('Priorité de mitigation:', summaryX, y + 26, { fontSize: 9, color: GRAY });
  const prioLabels: Record<string, string> = { low: 'Faible', medium: 'Moyenne', high: 'Haute', critical: 'Critique' };
  addText(prioLabels[riskScore.mitigationPriority] || riskScore.mitigationPriority, summaryX + 52, y + 26, { fontSize: 9, fontStyle: 'bold' });

  addText('Type de service:', summaryX, y + 34, { fontSize: 9, color: GRAY });
  addText(data.supplier.is_it_supplier ? 'IT / Numérique' : 'Non-IT / Opérationnel', summaryX + 42, y + 34, { fontSize: 9, fontStyle: 'bold' });

  addText('Scénario:', summaryX, y + 42, { fontSize: 9, color: GRAY });
  const scenarioLabels: Record<string, string> = { new: 'Nouveau fournisseur', referenced: 'Fournisseur référencé', existing: 'Fournisseur existant' };
  addText(scenarioLabels[data.supplier.supplier_type] || data.supplier.supplier_type, summaryX + 28, y + 42, { fontSize: 9, fontStyle: 'bold' });

  y += 52;

  // ============================================
  // SECTION 2: SUPPLIER PROFILE
  // ============================================
  drawSectionHeader('PROFIL FOURNISSEUR');

  const supplierInfo = [
    ['Raison sociale', data.supplier.name],
    ['Secteur d\'activité', data.supplier.industry || 'Non renseigné'],
    ['Pays', data.supplier.country],
    ['Taille', data.supplier.size || 'Non renseignée'],
    ['Site web', data.supplier.website || 'Non renseigné'],
    ['Contact', data.supplier.contact_name || 'Non renseigné'],
    ['Email', data.supplier.contact_email || 'Non renseigné'],
  ];

  autoTable(doc, {
    startY: y,
    head: [],
    body: supplierInfo,
    theme: 'plain',
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 48, textColor: GRAY as any },
      1: { cellWidth: 'auto' },
    },
    styles: { fontSize: 9, cellPadding: 2.5 },
    margin: { left: margin, right: margin },
    alternateRowStyles: { fillColor: [250, 250, 250] },
  });
  y = (doc as any).lastAutoTable.finalY + 10;

  // ============================================
  // SECTION 3: RISK CONTEXT
  // ============================================
  checkNewPage(65);
  drawSectionHeader('CONTEXTE DE RISQUE');

  // Info tiles row
  const tileWidth = (contentWidth - 8) / 3;
  const tiles = [
    { label: 'Criticité métier', value: data.assessment.business_criticality ? criticalityLabels[data.assessment.business_criticality] || data.assessment.business_criticality : '—', color: data.assessment.business_criticality ? criticalityColors[data.assessment.business_criticality] : GRAY },
    { label: 'Dépendance', value: data.assessment.dependency_level === 'mono_supplier' ? 'Mono-fournisseur' : data.assessment.dependency_level === 'strong' ? 'Forte' : data.assessment.dependency_level === 'medium' ? 'Moyenne' : data.assessment.dependency_level === 'low' ? 'Faible' : '—', color: TEAL },
    { label: 'Sous-traitance', value: data.assessment.subcontractor_visibility === 'known' ? 'Connue' : data.assessment.subcontractor_visibility === 'partial' ? 'Partielle' : data.assessment.subcontractor_visibility === 'unknown' ? 'Inconnue' : '—', color: DARK_BG },
  ];

  tiles.forEach((tile, i) => {
    const tx = margin + i * (tileWidth + 4);
    doc.setFillColor(...ACCENT_LIGHT);
    doc.roundedRect(tx, y, tileWidth, 20, 2, 2, 'F');
    doc.setDrawColor(...TEAL);
    doc.setLineWidth(0.3);
    doc.roundedRect(tx, y, tileWidth, 20, 2, 2, 'S');
    addText(tile.label, tx + tileWidth / 2, y + 7, { fontSize: 8, color: GRAY, align: 'center' });
    addText(tile.value, tx + tileWidth / 2, y + 15, { fontSize: 10, fontStyle: 'bold', color: tile.color as [number, number, number], align: 'center' });
  });
  y += 28;

  // IT-specific context
  if (data.supplier.is_it_supplier) {
    const itInfo = [
      ['Accès données sensibles', data.assessment.has_sensitive_data_access ? 'Oui' : 'Non'],
      ['Accès systèmes critiques', data.assessment.has_critical_system_access ? 'Oui' : 'Non'],
      ['Certification ISO 27001', data.assessment.has_iso27001 ? 'Oui' : 'Non'],
      ['Certification SOC 2', data.assessment.has_soc2 ? 'Oui' : 'Non'],
    ];
    autoTable(doc, {
      startY: y,
      head: [['Attribut de sécurité IT', 'Valeur']],
      body: itInfo,
      theme: 'striped',
      headStyles: { fillColor: TEAL as any, textColor: WHITE as any, fontStyle: 'bold' },
      styles: { fontSize: 9, cellPadding: 3 },
      columnStyles: { 0: { cellWidth: 65 }, 1: { cellWidth: 'auto', halign: 'center' } },
      margin: { left: margin, right: margin },
    });
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // ============================================
  // SECTION 4: SCORE BREAKDOWN (visual bars)
  // ============================================
  checkNewPage(80);
  drawSectionHeader('DÉTAIL DES SCORES PAR CATÉGORIE');

  // Summary table
  const breakdownData = riskScore.breakdown.map(item => [
    item.category,
    `${Math.round(item.score)}/100`,
    `${Math.round(item.weight * 100)}%`,
    `${Math.round(item.weightedScore)}`,
  ]);

  autoTable(doc, {
    startY: y,
    head: [['Catégorie', 'Score', 'Poids', 'Score Pondéré']],
    body: breakdownData,
    theme: 'striped',
    headStyles: { fillColor: TEAL as any, textColor: WHITE as any, fontStyle: 'bold' },
    styles: { fontSize: 9, cellPadding: 3.5 },
    columnStyles: {
      0: { cellWidth: 65 },
      1: { cellWidth: 28, halign: 'center' },
      2: { cellWidth: 22, halign: 'center' },
      3: { cellWidth: 30, halign: 'center' },
    },
    margin: { left: margin, right: margin },
    didParseCell: (hookData: any) => {
      if (hookData.section === 'body' && hookData.column.index === 1) {
        const scoreVal = parseInt(hookData.cell.raw as string);
        if (scoreVal >= 75) hookData.cell.styles.textColor = [34, 197, 94];
        else if (scoreVal >= 50) hookData.cell.styles.textColor = [234, 179, 8];
        else hookData.cell.styles.textColor = [220, 53, 69];
      }
    },
  });
  y = (doc as any).lastAutoTable.finalY + 10;

  // Visual bar chart
  checkNewPage(riskScore.breakdown.length * 16 + 10);
  riskScore.breakdown.forEach((item) => {
    checkNewPage(18);
    drawScoreBar(margin, y, contentWidth, item.score, item.category);
    y += 16;
  });
  y += 5;

  // ============================================
  // SECTION 5: DETAILED SCORES (if available)
  // ============================================
  const detailedScores: [string, number | undefined][] = data.supplier.is_it_supplier
    ? [
      ['Gestion des Vulnérabilités', data.assessment.vulnerability_management_score],
      ['Politique de Sécurité', data.assessment.security_policy_score],
      ['Gestion des Accès', data.assessment.access_management_score],
      ['Chiffrement', data.assessment.encryption_score],
      ['Surface d\'Attaque (OSINT)', data.assessment.attack_surface_score],
      ['Renseignement Menaces', data.assessment.threat_intel_score],
    ]
    : [
      ['Continuité d\'Activité', data.assessment.continuity_score],
      ['Assurance & Garantie', data.assessment.insurance_score],
      ['Qualité & Retours', data.assessment.quality_score],
      ['Délais de Livraison', data.assessment.delivery_score],
      ['Conformité (ESG/RGPD)', data.assessment.compliance_score],
      ['Références', data.assessment.reference_score],
      ['Expertise', data.assessment.expertise_score],
      ['Confidentialité', data.assessment.confidentiality_score],
    ];

  const availableScores = detailedScores.filter(([, v]) => v !== undefined && v !== null) as [string, number][];

  if (availableScores.length > 0) {
    checkNewPage(availableScores.length * 16 + 25);
    drawSectionHeader(data.supplier.is_it_supplier ? 'SCORES DE SÉCURITÉ IT' : 'SCORES OPÉRATIONNELS');

    availableScores.forEach(([label, score]) => {
      checkNewPage(18);
      drawScoreBar(margin, y, contentWidth, score, label);
      y += 16;
    });
    y += 5;
  }

  // ============================================
  // SECTION 6: KEY FINDINGS
  // ============================================
  if (riskScore.overallFindings.length > 0) {
    checkNewPage(40);
    drawSectionHeader('CONSTATS PRINCIPAUX');

    riskScore.overallFindings.forEach((finding) => {
      checkNewPage(15);
      // Bullet dot
      doc.setFillColor(...TEAL);
      doc.circle(margin + 3, y - 1.5, 1.5, 'F');
      const lines = doc.splitTextToSize(finding, contentWidth - 15);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(40, 40, 40);
      doc.text(lines, margin + 10, y);
      y += lines.length * 5 + 4;
    });
    y += 5;
  }

  // ============================================
  // SECTION 7: RECOMMENDATIONS
  // ============================================
  checkNewPage(40);
  drawSectionHeader('RECOMMANDATIONS');

  // Priority badge
  const prioColor: [number, number, number] = riskScore.mitigationPriority === 'critical' ? [220, 53, 69]
    : riskScore.mitigationPriority === 'high' ? [249, 115, 22]
    : riskScore.mitigationPriority === 'medium' ? [234, 179, 8]
    : [34, 197, 94];
  doc.setFillColor(...prioColor);
  doc.roundedRect(margin, y, 55, 8, 2, 2, 'F');
  addText(`Priorité: ${prioLabels[riskScore.mitigationPriority] || riskScore.mitigationPriority}`, margin + 27.5, y + 5.5, { fontSize: 8, fontStyle: 'bold', color: WHITE, align: 'center' });
  y += 14;

  riskScore.recommendations.forEach((rec, index) => {
    checkNewPage(18);
    // Numbered circle
    doc.setFillColor(...TEAL);
    doc.circle(margin + 4, y - 1, 3.5, 'F');
    addText(String(index + 1), margin + 4, y + 0.5, { fontSize: 7, fontStyle: 'bold', color: WHITE, align: 'center' });

    const lines = doc.splitTextToSize(rec, contentWidth - 18);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(40, 40, 40);
    doc.text(lines, margin + 12, y);
    y += lines.length * 5 + 5;
  });

  // Recommended actions (if different from recommendations)
  if (riskScore.recommendedActions.length > 0) {
    y += 3;
    checkNewPage(30);
    addText('Actions recommandées:', margin, y, { fontSize: 10, fontStyle: 'bold', color: DARK_BG });
    y += 7;
    riskScore.recommendedActions.forEach((action) => {
      checkNewPage(12);
      doc.setFillColor(...DARK_BG);
      doc.rect(margin + 4, y - 2.5, 3, 3, 'F');
      const lines = doc.splitTextToSize(action, contentWidth - 18);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(40, 40, 40);
      doc.text(lines, margin + 12, y);
      y += lines.length * 5 + 4;
    });
  }

  // ============================================
  // SECTION 8: MONITORING PLAN
  // ============================================
  checkNewPage(45);
  drawSectionHeader('PLAN DE SURVEILLANCE');

  doc.setFillColor(...ACCENT_LIGHT);
  doc.roundedRect(margin, y, contentWidth, 32, 3, 3, 'F');
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentWidth, 32, 3, 3, 'S');

  addText('Fréquence de réévaluation:', margin + 5, y + 8, { fontSize: 9, color: GRAY });
  addText(freqLabels[riskScore.monitoringFrequency] || riskScore.monitoringFrequency, margin + 60, y + 8, { fontSize: 10, fontStyle: 'bold', color: TEAL });

  addText('Prochaine évaluation estimée:', margin + 5, y + 18, { fontSize: 9, color: GRAY });
  const nextDate = new Date(data.generatedAt);
  if (riskScore.monitoringFrequency === 'monthly') nextDate.setMonth(nextDate.getMonth() + 1);
  else if (riskScore.monitoringFrequency === 'quarterly') nextDate.setMonth(nextDate.getMonth() + 3);
  else nextDate.setFullYear(nextDate.getFullYear() + 1);
  addText(nextDate.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }), margin + 65, y + 18, { fontSize: 10, fontStyle: 'bold' });

  addText('Niveau de vigilance:', margin + 5, y + 28, { fontSize: 9, color: GRAY });
  const vigilanceLevel = riskScore.overallScore < 40 ? 'Renforcé' : riskScore.overallScore < 70 ? 'Standard' : 'Allégé';
  addText(vigilanceLevel, margin + 48, y + 28, { fontSize: 10, fontStyle: 'bold', color: riskScore.overallScore < 40 ? [220, 53, 69] : riskScore.overallScore < 70 ? [234, 179, 8] : [34, 197, 94] });

  y += 40;

  // ============================================
  // FOOTER on every page
  // ============================================
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    // Bottom teal stripe
    doc.setFillColor(...TEAL);
    doc.rect(0, pageHeight - 12, pageWidth, 12, 'F');
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    doc.text('Riskora — Rapport confidentiel — Ne pas diffuser sans autorisation', margin, pageHeight - 5);
    doc.text(`Page ${i} / ${totalPages}`, pageWidth - margin, pageHeight - 5, { align: 'right' });
  }

  return doc.output('blob');
}

export function downloadReport(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// Generate a questionnaire PDF containing unanswered questions for supplier
export async function generateQuestionnairePdf(
  supplierName: string,
  questions: { field: string; question: string; category?: string; type?: string; options?: { label: string; value: string }[] }[]
): Promise<Blob> {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  let y = margin;

  // Helper: Draw checkbox
  const drawCheckbox = (x: number, yPos: number, size: number = 5) => {
    doc.setDrawColor(80, 80, 80);
    doc.setLineWidth(0.5);
    doc.rect(x, yPos - size + 1, size, size, 'S');
    // Add a subtle background
    doc.setFillColor(250, 250, 250);
    doc.rect(x, yPos - size + 1, size, size, 'F');
    doc.rect(x, yPos - size + 1, size, size, 'S');
  };

  // Helper: Check if need new page
  const checkNewPage = (neededSpace: number) => {
    if (y + neededSpace > pageHeight - 30) {
      doc.addPage();
      y = margin;
      return true;
    }
    return false;
  };

  // ============================================
  // HEADER
  // ============================================

  // Logo placeholder / Company header (personalized, teal color #00A6A0)
  doc.setFillColor(0, 166, 160);
  doc.rect(0, 0, pageWidth, 44, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(`QUESTIONNAIRE FOURNISSEUR — ${supplierName}`, pageWidth / 2, 16, { align: 'center' });

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('Évaluation des risques tiers (TPRM) — Veuillez compléter les sections ci-dessous', pageWidth / 2, 30, { align: 'center' });
  doc.setFontSize(9);
  doc.text(`Généré le ${new Date().toLocaleDateString('fr-FR')}`, pageWidth / 2, 38, { align: 'center' });

  y = 60;

  // ============================================
  // SUPPLIER INFO BOX
  // ============================================

  doc.setTextColor(0, 0, 0);
  doc.setFillColor(245, 245, 250);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 30, 3, 3, 'F');

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 100, 100);
  doc.text('Fournisseur:', margin + 5, y + 10);
  doc.text('Date:', margin + 5, y + 20);

  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(supplierName, margin + 35, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(new Date().toLocaleDateString('fr-FR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }), margin + 20, y + 20);

  y += 40;

  // ============================================
  // INSTRUCTIONS / HELPFUL TIP
  // ============================================
  doc.setFillColor(245, 245, 250);
  doc.setDrawColor(200, 200, 200);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 30, 3, 3, 'F');
  doc.setFontSize(10);
  doc.setTextColor(50, 50, 50);
  doc.setFont('helvetica', 'bold');
  doc.text('Mode d\'emploi', margin + 6, y + 10);
  doc.setFont('helvetica', 'normal');
  const instructions = doc.splitTextToSize(
    "Merci de compléter les champs demandés. Pour les questions Oui/Non, cochez la case correspondante ; pour les sélections, cochez l'option ; pour les zones de texte, écrivez votre réponse dans l'espace prévu.",
    pageWidth - margin * 2 - 12
  );
  doc.setFontSize(9);
  doc.text(instructions, margin + 6, y + 18);
  y += 42;

  // Additional note about filling the form
  doc.setFillColor(230, 245, 255);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 24, 2, 2, 'F');
  doc.setFontSize(9);
  doc.setTextColor(30, 64, 175);
  doc.setFont('helvetica', 'bold');
  doc.text('✓', margin + 6, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.text('Cochez les cases correspondant à vos réponses et remplissez les champs texte le cas échéant.', margin + 14, y + 8);
  doc.text('Pour les réponses textuelles, écrivez lisiblement sur les lignes prévues.', margin + 14, y + 14);
  doc.setFont('helvetica', 'bold');
  doc.text('📎', margin + 6, y + 20);
  doc.setFont('helvetica', 'normal');
  doc.text('Pour certaines questions, vous devrez fournir des documents justificatifs (voir instructions ci-dessous).', margin + 14, y + 20);
  y += 32;

  // ============================================
  // QUESTIONS grouped by category
  // ============================================
  doc.setTextColor(0, 0, 0);

  // Group questions by category (fallback to 'Général')
  const grouped: Record<string, typeof questions> = {};
  questions.forEach((q) => {
    const cat = q.category || 'general';
    if (!grouped[cat]) grouped[cat] = [] as any;
    grouped[cat].push(q);
  });

  const categoryLabels: Record<string, string> = {
    general: 'Informations générales',
    iss_governance: 'Gouvernance de la sécurité',
    access_control: 'Contrôle d\'accès',
    data_protection: 'Protection des données',
    business_continuity: 'Continuité des activités',
    compliance: 'Conformité',
  };

  Object.entries(grouped).forEach(([category, qs], catIndex) => {
    // Add spacing if not first category
    if (catIndex > 0) {
      y += 10;
    }

    // Category header
    checkNewPage(30);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 166, 160);
    const catLabel = categoryLabels[category] || category.replace(/_/g, ' ').toUpperCase();
    doc.text(catLabel, margin, y);
    y += 2;

    // Underline for category
    doc.setDrawColor(0, 166, 160);
    doc.setLineWidth(0.8);
    doc.line(margin, y, margin + 80, y);
    y += 12;

    qs.forEach((q, idx) => {
      // Determine if this question requires supporting documents
      const requiresDocuments = q.question.toLowerCase().includes('policy') ||
        q.question.toLowerCase().includes('procedure') ||
        q.question.toLowerCase().includes('certification') ||
        q.question.toLowerCase().includes('documented') ||
        q.question.toLowerCase().includes('certificate') ||
        q.question.toLowerCase().includes('audit') ||
        q.question.toLowerCase().includes('insurance') ||
        q.question.toLowerCase().includes('compliance');

      // Estimate space needed for this question
      const questionLines = doc.splitTextToSize(q.question, pageWidth - margin * 2 - 15);
      const estimatedHeight = q.type === 'boolean' || q.type === 'select'
        ? questionLines.length * 5 + (requiresDocuments ? 35 : 25)
        : questionLines.length * 5 + (requiresDocuments ? 50 : 35);

      checkNewPage(estimatedHeight);

      // Question number badge
      doc.setFillColor(0, 166, 160);
      doc.circle(margin + 4, y + 2, 4, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.text(String(idx + 1), margin + 4, y + 4, { align: 'center' });

      // Question text
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(questionLines, margin + 12, y + 3);
      y += questionLines.length * 5 + 3;

      // Add document requirement indicator if needed
      if (requiresDocuments) {
        doc.setFontSize(8);
        doc.setFont('helvetica', 'italic');
        doc.setTextColor(220, 53, 69);
        doc.text('📎 Joindre un document justificatif si réponse "Oui" ou pour plus de détails', margin + 12, y + 3);
        y += 8;
      } else {
        y += 2;
      }

      // Answer section based on question type
      if (q.type === 'boolean') {
        // Yes/No checkboxes
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        doc.setTextColor(0, 0, 0);

        drawCheckbox(margin + 15, y, 5);
        doc.setFont('helvetica', 'bold');
        doc.text('Oui', margin + 23, y);

        drawCheckbox(margin + 60, y, 5);
        doc.text('Non', margin + 68, y);

        y += 15;
      } else if (q.type === 'select' && q.options && q.options.length > 0) {
        // Multiple choice with checkboxes
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);

        doc.setTextColor(80, 80, 80);
        doc.text('(Cochez une ou plusieurs options)', margin + 15, y);
        y += 7;

        q.options.forEach((option) => {
          checkNewPage(10);
          drawCheckbox(margin + 15, y, 5);
          const optionText = doc.splitTextToSize(option.label, pageWidth - margin * 2 - 35);
          doc.setTextColor(0, 0, 0);
          doc.setFont('helvetica', 'normal');
          doc.text(optionText, margin + 24, y);
          y += Math.max(optionText.length * 5, 8);
        });

        y += 8;
      } else {
        // Text answer with formatted lines
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(100, 100, 100);
        doc.text('Réponse:', margin + 10, y);
        y += 5;

        doc.setDrawColor(150, 150, 150);
        doc.setLineWidth(0.3);

        // Draw 4 lines for answer
        for (let i = 0; i < 4; i++) {
          doc.line(margin + 10, y + (i * 10), pageWidth - margin - 10, y + (i * 10));
        }

        y += 45;
      }

      // Separator line between questions
      doc.setDrawColor(220, 220, 220);
      doc.setLineWidth(0.5);
      doc.line(margin + 5, y, pageWidth - margin - 5, y);
      y += 15;
    });
  });

  // ============================================
  // FOOTER
  // ============================================

  checkNewPage(80);

  y += 15;

  // Document submission instructions section
  doc.setFillColor(255, 243, 205);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 48, 3, 3, 'F');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.text('📎 Soumission des documents justificatifs', margin + 5, y + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const docInstructions = doc.splitTextToSize(
    'Certaines questions nécessitent des documents justificatifs (politiques, certifications, audits, etc.). ' +
    'Veuillez les préparer et les envoyer avec ce questionnaire complété. Les documents acceptés incluent : ' +
    'PDF, Word, Excel, images (JPG, PNG). Vous pouvez aussi les soumettre via le lien en ligne fourni dans l\'email.',
    pageWidth - margin * 2 - 10
  );
  doc.setTextColor(60, 60, 60);
  doc.text(docInstructions, margin + 5, y + 20);

  y += 55;

  // Final notes section
  doc.setFillColor(255, 250, 240);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 28, 3, 3, 'F');
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.text('Note importante:', margin + 5, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const noteText = doc.splitTextToSize(
    'Ce questionnaire fait partie intégrante du processus d\'évaluation des risques tiers (TPRM). Vos réponses doivent être exactes et complètes. En cas de doute, veuillez contacter votre interlocuteur.',
    pageWidth - margin * 2 - 10
  );
  doc.text(noteText, margin + 5, y + 16);

  y += 35;

  // Signature section with better layout
  doc.setFillColor(245, 245, 250);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 42, 3, 3, 'F');

  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.text('Signature et validation', margin + 5, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Nom et prénom: ___________________________________', margin + 5, y + 22);
  doc.text('Date: ____/____/________', margin + 5, y + 32);

  // Signature box with better styling
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.5);
  doc.roundedRect(pageWidth - margin - 60, y + 8, 55, 30, 2, 2, 'S');
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text('Signature et cachet', pageWidth - margin - 32, y + 24, { align: 'center' });

  // Page numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(
      `Page ${i} / ${totalPages}`,
      pageWidth / 2,
      pageHeight - 10,
      { align: 'center' }
    );
  }

  return doc.output('blob');
}

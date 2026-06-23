import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from '@/components/ui/accordion';
import { useAuth } from '@/contexts/AuthContext';
import {
  BookOpen, Download, FileText, ChevronRight, ChevronDown,
  User, Shield,
  AlertTriangle, Info,
  BarChart3, Search, Layers, Zap, TrendingDown, Activity,
  Building2, Lock, Cpu, Package, Scale, ArrowRight, CheckCircle,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

// ─── PDF helpers ──────────────────────────────────────────────────────────────
const C_TEAL   = [0, 166, 160]   as [number,number,number];
const C_DARK   = [26, 82, 118]   as [number,number,number];
const C_LIGHT  = [241, 250, 254] as [number,number,number];
const C_BORDER = [214, 234, 248] as [number,number,number];
const C_TEXT   = [44, 62, 80]    as [number,number,number];
const C_MUTED  = [127, 140, 141] as [number,number,number];
const C_WHITE  = [255, 255, 255] as [number,number,number];

function addHeader(doc: jsPDF, title: string, subtitle: string) {
  doc.setFillColor(...C_DARK); doc.rect(0,0,210,36,'F');
  doc.setFillColor(...C_TEAL); doc.rect(0,33,210,3,'F');
  doc.setFontSize(22); doc.setTextColor(...C_WHITE); doc.setFont('helvetica','bold');
  doc.text('Risk',14,18); doc.setTextColor(...C_TEAL); doc.text('ora',32,18);
  doc.setFontSize(8); doc.setTextColor(...C_BORDER); doc.setFont('helvetica','normal');
  doc.text('TPRM PLATFORM',14,24);
  doc.setFontSize(13); doc.setTextColor(...C_WHITE); doc.setFont('helvetica','bold');
  doc.text(title,105,15,{align:'center'});
  doc.setFontSize(9); doc.setFont('helvetica','normal'); doc.setTextColor(...C_BORDER);
  doc.text(subtitle,105,22,{align:'center'});
}
function addFooter(doc: jsPDF, pageNum: number, total: number) {
  const y=290; doc.setFillColor(...C_LIGHT); doc.rect(0,y-4,210,14,'F');
  doc.setDrawColor(...C_TEAL); doc.setLineWidth(0.4); doc.line(14,y-4,196,y-4);
  doc.setFontSize(8); doc.setTextColor(...C_MUTED); doc.setFont('helvetica','normal');
  doc.text('Riskora — User Guide',14,y+3);
  doc.text(`Page ${pageNum} / ${total}`,196,y+3,{align:'right'});
}
function sectionTitle(doc: jsPDF, text: string, y: number): number {
  doc.setFillColor(...C_LIGHT); doc.roundedRect(12,y,186,9,2,2,'F');
  doc.setFontSize(11); doc.setFont('helvetica','bold'); doc.setTextColor(...C_DARK);
  doc.text(text,16,y+6.5); return y+14;
}
function stepRow(doc: jsPDF, num: number, text: string, y: number): number {
  doc.setFillColor(...C_TEAL); doc.circle(18,y+2.5,2.8,'F');
  doc.setFontSize(8); doc.setFont('helvetica','bold'); doc.setTextColor(...C_WHITE);
  doc.text(String(num),18,y+4,{align:'center'});
  doc.setFont('helvetica','normal'); doc.setTextColor(...C_TEXT); doc.setFontSize(9.5);
  const lines = doc.splitTextToSize(text,162); doc.text(lines,25,y+4);
  return y+lines.length*5.5+3;
}
function noteBox(doc: jsPDF, text: string, y: number): number {
  const lines = doc.splitTextToSize(`ℹ  ${text}`,178);
  const h = lines.length*5+6;
  doc.setFillColor(232,246,253); doc.setDrawColor(...C_TEAL); doc.setLineWidth(0.4);
  doc.roundedRect(12,y,186,h,2,2,'FD');
  doc.setFontSize(8.5); doc.setFont('helvetica','italic'); doc.setTextColor(21,101,150);
  doc.text(lines,16,y+5); return y+h+4;
}

function generateClientGuidePdf() {
  const doc = new jsPDF({unit:'mm',format:'a4'});
  const date = new Date().toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'});
  doc.setFillColor(...C_DARK); doc.rect(0,0,210,297,'F');
  doc.setFillColor(...C_TEAL); doc.rect(0,220,210,6,'F');
  doc.setFont('helvetica','bold'); doc.setFontSize(36);
  doc.setTextColor(...C_WHITE); doc.text('Risk',105,100,{align:'center'});
  doc.setTextColor(...C_TEAL); doc.text('ora',105,118,{align:'center'});
  doc.setFontSize(11); doc.setFont('helvetica','normal'); doc.setTextColor(...C_BORDER);
  doc.text('THIRD-PARTY RISK MANAGEMENT',105,130,{align:'center'});
  doc.setFontSize(20); doc.setFont('helvetica','bold'); doc.setTextColor(...C_WHITE);
  doc.text('User Guide',105,160,{align:'center'});
  doc.setFontSize(14); doc.setFont('helvetica','normal'); doc.setTextColor(...C_TEAL);
  doc.text('Client Portal',105,172,{align:'center'});
  doc.setFontSize(9); doc.setTextColor(...C_MUTED);
  doc.text(date,105,240,{align:'center'});
  doc.text('Confidential — Internal use',105,248,{align:'center'});

  doc.addPage(); addHeader(doc,'Client Portal Guide','How to access and use your portal');
  let y=46;
  y=sectionTitle(doc,'1. Accessing the platform',y);
  y=stepRow(doc,1,"Open your browser and enter the address provided by your consultant.",y);
  y=stepRow(doc,2,"Click \"Log in\" and enter your e-mail and password.",y);
  y=stepRow(doc,3,"Click \"Log in\" to access your portal.",y);
  y=noteBox(doc,"If you forget your password, contact your consultant.",y+2);
  y+=4;
  y=sectionTitle(doc,'2. Client dashboard',y);
  y=stepRow(doc,1,"After logging in, your dashboard displays a summary view.",y);
  y=stepRow(doc,2,"Key indicators (suppliers, ongoing assessments) are summarized at the top.",y);
  y=noteBox(doc,"The dashboard updates automatically.",y+2);
  addFooter(doc,2,4);

  doc.addPage(); addHeader(doc,'Client Portal Guide','Viewing your suppliers');
  y=46;
  y=sectionTitle(doc,'3. Viewing your suppliers',y);
  y=stepRow(doc,1,"In the left-hand menu, click \"My Suppliers\".",y);
  y=stepRow(doc,2,"Each supplier displays its name, sector, and risk level.",y);
  y=stepRow(doc,3,"Click a supplier to access its detailed record.",y);
  y+=4;
  y=sectionTitle(doc,'4. Risk levels',y);
  autoTable(doc,{
    startY:y, margin:{left:14,right:14},
    head:[['Level','Color','Meaning']],
    body:[['Low','🟢 Green','Negligible risk'],['Medium','🟡 Yellow','Standard monitoring'],['High','🟠 Orange','Action plan recommended'],['Very High','🔴 Red','Immediate action required']],
    headStyles:{fillColor:C_DARK,textColor:C_WHITE,fontSize:9,fontStyle:'bold'},
    bodyStyles:{fontSize:9,textColor:C_TEXT},
    alternateRowStyles:{fillColor:C_LIGHT},
  });
  y=(doc as any).lastAutoTable.finalY+6;
  y=noteBox(doc,"The score is calculated automatically from several TPRM criteria.",y+2);
  addFooter(doc,3,4);

  doc.addPage(); addHeader(doc,'Client Portal Guide','Profile and frequently asked questions');
  y=46;
  y=sectionTitle(doc,'5. Managing your profile',y);
  y=stepRow(doc,1,"Click your avatar at the bottom of the menu to access your settings.",y);
  y=stepRow(doc,2,"Update your name, e-mail, and password from this screen.",y);
  addFooter(doc,4,4);

  doc.save(`Client-Guide-Riskora-${new Date().toISOString().slice(0,10)}.pdf`);
}

function generateConsultantGuidePdf() {
  const doc = new jsPDF({unit:'mm',format:'a4'});
  const date = new Date().toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'});
  doc.setFillColor(...C_DARK); doc.rect(0,0,210,297,'F');
  doc.setFillColor(...C_TEAL); doc.rect(0,220,210,6,'F');
  doc.setFont('helvetica','bold'); doc.setFontSize(36);
  doc.setTextColor(...C_WHITE); doc.text('Risk',105,100,{align:'center'});
  doc.setTextColor(...C_TEAL); doc.text('ora',105,118,{align:'center'});
  doc.setFontSize(20); doc.setFont('helvetica','bold'); doc.setTextColor(...C_WHITE);
  doc.text('Consultant Guide',105,160,{align:'center'});
  doc.setFontSize(9); doc.setTextColor(...C_MUTED); doc.text(date,105,240,{align:'center'});

  doc.addPage(); addHeader(doc,'Consultant Guide','Navigation and management');
  let y=46;
  y=sectionTitle(doc,'1. General navigation',y);
  y=stepRow(doc,1,"The side menu gives access to all sections: Dashboard, Clients, Suppliers, History.",y);
  y=stepRow(doc,2,"Your profile is accessible at the bottom of the side menu.",y);
  y+=4;
  y=sectionTitle(doc,'2. Managing clients',y);
  y=stepRow(doc,1,"Go to \"My Clients\" to view your portfolio.",y);
  y=stepRow(doc,2,"Click \"+ New Client\" to create a client record.",y);
  y=noteBox(doc,"Deleting a client is irreversible.",y+2);
  addFooter(doc,2,5);

  doc.addPage(); addHeader(doc,'Consultant Guide','TPRM Assessment');
  y=46;
  y=sectionTitle(doc,'3. Assessment process',y);
  autoTable(doc,{
    startY:y, margin:{left:14,right:14},
    head:[['#','Step','Description']],
    body:[['1','Service type','Categorize the service'],['2','Questionnaire','Assess maturity'],['3','Criticality','5 exposure dimensions'],['4','Score','Automatic calculation'],['5','Validation','Final approval']],
    headStyles:{fillColor:C_DARK,textColor:C_WHITE,fontSize:9,fontStyle:'bold'},
    bodyStyles:{fontSize:9,textColor:C_TEXT},
    alternateRowStyles:{fillColor:C_LIGHT},
    columnStyles:{0:{cellWidth:10,halign:'center'},1:{cellWidth:40,fontStyle:'bold'}},
  });
  addFooter(doc,3,5);

  doc.save(`Consultant-Guide-Riskora-${new Date().toISOString().slice(0,10)}.pdf`);
}

// ─── Algorithm visual components ──────────────────────────────────────────────
const PCT_WIDTH: Record<number,string> = {
  10:'w-[10%]',15:'w-[15%]',20:'w-[20%]',25:'w-[25%]',30:'w-[30%]',
  35:'w-[35%]',40:'w-[40%]',45:'w-[45%]',50:'w-[50%]',60:'w-[60%]',
  70:'w-[70%]',80:'w-[80%]',100:'w-full',
};
function WeightBar({pct,color='bg-primary'}:{pct:number;color?:string}) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color} ${PCT_WIDTH[pct]??'w-0'}`}/>
      </div>
      <span className="text-xs font-bold w-8 text-right">{pct}%</span>
    </div>
  );
}
function Formula({children}:{children:React.ReactNode}) {
  return <div className="bg-slate-950 rounded-xl px-5 py-4 font-mono text-sm leading-7 overflow-x-auto">{children}</div>;
}
function FVar({c,children}:{c:string;children:React.ReactNode}) {
  const cls:Record<string,string>={blue:'text-sky-400',orange:'text-orange-400',green:'text-emerald-400',red:'text-red-400',yellow:'text-yellow-300',white:'text-slate-100',gray:'text-slate-400',purple:'text-purple-400'};
  return <span className={cls[c]??'text-slate-100'}>{children}</span>;
}
const LEVEL_STYLES:Record<string,{bg:string;text:string;border:string;label:string}>={
  critical:{bg:'bg-red-50',text:'text-red-700',border:'border-red-200',label:'Critical'},
  high:{bg:'bg-orange-50',text:'text-orange-700',border:'border-orange-200',label:'High'},
  medium:{bg:'bg-amber-50',text:'text-amber-700',border:'border-amber-200',label:'Medium'},
  low:{bg:'bg-green-50',text:'text-green-700',border:'border-green-200',label:'Low'},
};
function LevelChip({level}:{level:string}) {
  const s=LEVEL_STYLES[level]??LEVEL_STYLES.medium;
  return <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${s.bg} ${s.text} ${s.border}`}>{s.label}</span>;
}

// ─── Documentation article components ─────────────────────────────────────────
function DocH2({id,children}:{id:string;children:React.ReactNode}) {
  return <h2 id={id} className="text-xl font-bold mt-8 mb-2 scroll-mt-20 text-foreground">{children}</h2>;
}
function DocP({children}:{children:React.ReactNode}) {
  return <p className="text-sm text-muted-foreground leading-relaxed mb-3">{children}</p>;
}
function DocStep({num,children}:{num:number;children:React.ReactNode}) {
  return (
    <div className="flex items-start gap-3 mb-2.5">
      <span className="flex-shrink-0 h-5 w-5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center mt-0.5">{num}</span>
      <p className="text-sm text-muted-foreground leading-relaxed">{children}</p>
    </div>
  );
}
function DocNote({children}:{children:React.ReactNode}) {
  return (
    <div className="flex items-start gap-2 rounded-md bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 px-3 py-2 my-3">
      <Info className="h-3.5 w-3.5 text-blue-500 shrink-0 mt-0.5"/>
      <p className="text-xs text-blue-700 dark:text-blue-300 leading-relaxed">{children}</p>
    </div>
  );
}

// ─── Navigation data ──────────────────────────────────────────────────────────
const DOC_GROUPS = [
  { id:'intro', label:'Introduction', items:[
    {id:'overview',label:"Overview"},
    {id:'quickstart',label:'Quick Start'},
  ]},
  { id:'consultant', label:'Consultant Guide', items:[
    {id:'c-dashboard',label:'Dashboard'},
    {id:'c-clients',label:'Managing Clients'},
    {id:'c-suppliers',label:'Managing Suppliers'},
    {id:'c-evaluation',label:'TPRM Assessment'},
    {id:'c-questionnaire',label:'Supplier Questionnaire'},
    {id:'c-history',label:'History & Exports'},
    {id:'c-profile',label:'Profile & Settings'},
  ]},
  { id:'client', label:'Client Guide', items:[
    {id:'cl-login',label:'Login'},
    {id:'cl-dashboard',label:'Dashboard'},
    {id:'cl-suppliers',label:'My Suppliers'},
    {id:'cl-levels',label:'Risk Levels'},
  ]},
  { id:'faq', label:'FAQ', items:[
    {id:'faq-general',label:'General Questions'},
  ]},
];

const DOC_TOC: Record<string,{id:string;label:string}[]> = {
  'overview':        [{id:'what',label:"What is TPRM?"},{id:'features',label:'Key Features'},{id:'roles',label:'User Roles'}],
  'quickstart':      [{id:'qs-login',label:'Login'},{id:'qs-first',label:'First Steps'}],
  'c-dashboard':     [{id:'kpi',label:'Key Indicators'},{id:'charts',label:'Charts'},{id:'recent',label:'Recent Assessments'}],
  'c-clients':       [{id:'list',label:'Client List'},{id:'create',label:'Create a Client'},{id:'edit',label:'Edit / Delete'}],
  'c-suppliers':     [{id:'view',label:'View Suppliers'},{id:'add',label:'Add a Supplier'},{id:'intel',label:'Intelligence'}],
  'c-evaluation':    [{id:'steps',label:'The 5 Steps'},{id:'it',label:'IT Supplier'},{id:'nonit',label:'Non-IT Supplier'}],
  'c-questionnaire': [{id:'send',label:'Send the Link'},{id:'track',label:'Response Tracking'}],
  'c-history':       [{id:'filter',label:'Filters & Search'},{id:'export',label:'CSV Export'}],
  'c-profile':       [{id:'info',label:'Information'},{id:'smtp',label:'SMTP Settings'}],
  'cl-login':        [{id:'access',label:'Accessing the Platform'}],
  'cl-dashboard':    [{id:'overview2',label:"Overview"}],
  'cl-suppliers':    [{id:'browse',label:'Browsing Suppliers'}],
  'cl-levels':       [{id:'scale',label:'Risk Scale'}],
  'faq-general':     [{id:'faq1',label:'Login Issues'},{id:'faq2',label:'Missing Data'},{id:'faq3',label:'Exports & Reports'}],
};

// ─── Documentation content per section ────────────────────────────────────────
function DocContentOverview() {
  return <>
    <DocH2 id="what">What is TPRM?</DocH2>
    <DocP>Riskora is a <strong>Third-Party Risk Management (TPRM)</strong> platform designed to assess, monitor, and manage the risks associated with your suppliers and external providers.</DocP>
    <DocH2 id="features">Key Features</DocH2>
    <div className="grid grid-cols-2 gap-3 mb-4">
      {[['Guided Assessment','5-step process for each supplier'],['Composite Score','Automatic calculation across 4 risk pillars'],['Supplier Intelligence','Public data and sanctions screening'],['PDF Reports','Executive exports for your clients'],['Shared Questionnaire','Secure link sent directly to the supplier'],['Complete History','Full traceability of all assessments'],].map(([t,d])=>(
        <div key={t} className="rounded-lg border p-3 bg-muted/30">
          <p className="font-semibold text-sm">{t}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{d}</p>
        </div>
      ))}
    </div>
    <DocH2 id="roles">User Roles</DocH2>
    {[['Consultant','Full access: client management, suppliers, assessments, reports.'],['Client','Read-only access to their portfolio of assessed suppliers.'],['Admin','Platform management, users, tickets, announcements.']].map(([r,d])=>(
      <div key={r} className="flex items-start gap-2 mb-2">
        <Badge variant="outline" className="shrink-0 mt-0.5">{r}</Badge>
        <p className="text-sm text-muted-foreground">{d}</p>
      </div>
    ))}
  </>;
}
function DocContentQuickstart() {
  return <>
    <DocH2 id="qs-login">Login</DocH2>
    <DocStep num={1}>Open your browser and go to the platform's address.</DocStep>
    <DocStep num={2}>Enter your e-mail address and password.</DocStep>
    <DocStep num={3}>Click <strong>Log in</strong>. If you have enabled MFA, enter the 6-digit code.</DocStep>
    <DocNote>If you forget your password, contact your administrator.</DocNote>
    <DocH2 id="qs-first">First Steps</DocH2>
    <DocStep num={1}>From the dashboard, review your key indicators.</DocStep>
    <DocStep num={2}>Go to <strong>My Clients</strong> to create your first client record.</DocStep>
    <DocStep num={3}>Add a supplier from the client record and start a TPRM assessment.</DocStep>
  </>;
}
function DocContentCDashboard() {
  return <>
    <DocH2 id="kpi">Key Indicators</DocH2>
    <DocP>The dashboard displays 4 real-time KPIs: number of clients, suppliers, pending assessments, and approved assessments.</DocP>
    <DocH2 id="charts">Charts</DocH2>
    <DocStep num={1}>The line chart displays assessment activity over the last 12 months.</DocStep>
    <DocStep num={2}>The pie chart shows the breakdown of statuses (In Progress, Approved, Rejected, Escalated).</DocStep>
    <DocH2 id="recent">Recent Assessments</DocH2>
    <DocP>This section lists the last 5 assessments with direct access to the supplier record. Click the eye icon to view details.</DocP>
  </>;
}
function DocContentCClients() {
  return <>
    <DocH2 id="list">Client List</DocH2>
    <DocStep num={1}>Go to <strong>My Clients</strong> in the menu to view your full portfolio.</DocStep>
    <DocStep num={2}>Each client displays its name, industry, country, and number of associated suppliers.</DocStep>
    <DocH2 id="create">Create a Client</DocH2>
    <DocStep num={1}>Click <strong>+ New Client</strong>.</DocStep>
    <DocStep num={2}>Fill in the information: name, sector, country, main contact.</DocStep>
    <DocStep num={3}>Confirm. The client record is created and ready to receive suppliers.</DocStep>
    <DocH2 id="edit">Edit / Delete</DocH2>
    <DocStep num={1}>From the client record, click the edit icon to modify the information.</DocStep>
    <DocNote>Deleting a client also deletes all its suppliers and assessments. This action is irreversible.</DocNote>
  </>;
}
function DocContentCSuppliers() {
  return <>
    <DocH2 id="view">View Suppliers</DocH2>
    <DocStep num={1}>Go to <strong>Suppliers</strong> to view your entire portfolio.</DocStep>
    <DocStep num={2}>Filter by status, type (IT / Non-IT), or use the search bar.</DocStep>
    <DocH2 id="add">Add a Supplier</DocH2>
    <DocStep num={1}>From a client's record, click <strong>Add a Supplier</strong>.</DocStep>
    <DocStep num={2}>Fill in: name, sector, IT / Non-IT type, size, country.</DocStep>
    <DocStep num={3}>The IT or Non-IT type determines the applicable questionnaire and assessment criteria.</DocStep>
    <DocH2 id="intel">Supplier Intelligence</DocH2>
    <DocP>As soon as it is added, the platform automatically gathers public data (news, sanctions lists, sector reputation).</DocP>
    <DocNote>Intelligence is visible in the "Intelligence" tab of the supplier record.</DocNote>
  </>;
}
function DocContentCEvaluation() {
  return <>
    <DocH2 id="steps">The 5 Steps</DocH2>
    {[['1','Service Type','Categorize the service provided (Cloud SaaS, hosting, logistics, etc.).'],['2','Documents / Questionnaire','Collect supporting documents or assess maturity via the questionnaire.'],['3','Criticality','Analyze 5 dimensions: business impact, data, systems, dependency, compliance.'],['4','Risk Score','The composite score is calculated automatically (0–100).'],['5','Validation','Write your notes, then approve or reject. A PDF report can be generated.']].map(([n,t,d])=>(
      <div key={n} className="flex items-start gap-3 mb-3 p-3 rounded-lg bg-muted/30 border">
        <span className="flex-shrink-0 h-6 w-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">{n}</span>
        <div><p className="text-sm font-semibold">{t}</p><p className="text-xs text-muted-foreground mt-0.5">{d}</p></div>
      </div>
    ))}
    <DocH2 id="it">IT Supplier</DocH2>
    <DocP>The questionnaire covers: access control, encryption, incident management, business continuity, regulatory compliance (GDPR, ISO 27001…).</DocP>
    <DocH2 id="nonit">Non-IT Supplier</DocH2>
    <DocP>The assessment includes: document collection (insurance, certifications), operational assessment (quality, lead times, supply chain continuity).</DocP>
    <DocNote>Progress is saved automatically. You can pause and resume at any time.</DocNote>
  </>;
}
function DocContentCQuestionnaire() {
  return <>
    <DocH2 id="send">Send the Link to the Supplier</DocH2>
    <DocStep num={1}>At the "Questionnaire" step, click <strong>Send to Supplier</strong>.</DocStep>
    <DocStep num={2}>Enter the e-mail address of the contact at the supplier and send.</DocStep>
    <DocStep num={3}>The supplier receives a secure link. They access the form without creating an account.</DocStep>
    <DocStep num={4}>The link is valid for 14 days. Their responses are imported automatically.</DocStep>
    <DocH2 id="track">Response Tracking</DocH2>
    <DocP>The questionnaire status (Pending, Submitted) is visible from the supplier record. A badge indicates progress.</DocP>
    <DocNote>Make sure your SMTP settings are configured in your profile before sending questionnaires.</DocNote>
  </>;
}
function DocContentCHistory() {
  return <>
    <DocH2 id="filter">Filters & Search</DocH2>
    <DocStep num={1}>Go to <strong>History</strong> in the menu.</DocStep>
    <DocStep num={2}>Filter by status, risk level, or enter a name in the search bar.</DocStep>
    <DocStep num={3}>Click the eye icon to review the full details of an assessment.</DocStep>
    <DocH2 id="export">CSV Export</DocH2>
    <DocStep num={1}>Apply your filters to refine the list.</DocStep>
    <DocStep num={2}>Click <strong>Export CSV</strong> to download the filtered list.</DocStep>
    <DocStep num={3}>For an executive PDF report, go to the supplier record and click <strong>Download Report</strong>.</DocStep>
  </>;
}
function DocContentCProfile() {
  return <>
    <DocH2 id="info">Personal Information</DocH2>
    <DocStep num={1}>Click your avatar or e-mail at the bottom of the side menu.</DocStep>
    <DocStep num={2}>Update your name, e-mail address, and password.</DocStep>
    <DocStep num={3}>Click <strong>Save</strong> to apply the changes.</DocStep>
    <DocH2 id="smtp">SMTP Settings</DocH2>
    <DocP>To be able to send questionnaires by e-mail, configure your SMTP settings in the Notifications tab.</DocP>
    {[['SMTP Host','e.g.: smtp.gmail.com'],['Port','587 (TLS) or 465 (SSL)'],['Username','Your e-mail address'],['Password','App password (Gmail) or SMTP password']].map(([f,d])=>(
      <div key={f} className="flex justify-between items-center text-sm border-b py-2">
        <span className="font-medium">{f}</span>
        <span className="text-muted-foreground text-xs">{d}</span>
      </div>
    ))}
  </>;
}
function DocContentClLogin() {
  return <>
    <DocH2 id="access">Accessing the Platform</DocH2>
    <DocStep num={1}>Open your browser (Chrome, Firefox, Edge) and go to the address provided by your consultant.</DocStep>
    <DocStep num={2}>Enter your e-mail address and password.</DocStep>
    <DocStep num={3}>Click <strong>Log in</strong> to access your personal portal.</DocStep>
    <DocNote>If you forget your password, contact your consultant. They can reset your access.</DocNote>
  </>;
}
function DocContentClDashboard() {
  return <>
    <DocH2 id="overview2">Overview</DocH2>
    <DocStep num={1}>After logging in, your dashboard displays a summary view of your assessed suppliers.</DocStep>
    <DocStep num={2}>Key indicators (number of suppliers, risk levels) are summarized at the top of the page.</DocStep>
    <DocStep num={3}>Charts illustrate the breakdown of risks by level.</DocStep>
    <DocNote>The dashboard updates automatically each time you log in.</DocNote>
  </>;
}
function DocContentClSuppliers() {
  return <>
    <DocH2 id="browse">Browsing Suppliers</DocH2>
    <DocStep num={1}>In the left-hand menu, click <strong>My Suppliers</strong>.</DocStep>
    <DocStep num={2}>Use the search bar to quickly find a supplier.</DocStep>
    <DocStep num={3}>Click a supplier to access its record and the results of its TPRM assessment.</DocStep>
  </>;
}
function DocContentClLevels() {
  return <>
    <DocH2 id="scale">Risk Scale</DocH2>
    <DocP>Each supplier is assigned a risk level calculated automatically:</DocP>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
      {[{level:'low',score:'≥ 80',desc:'Well-managed supplier, negligible risk.'},{level:'medium',score:'60–79',desc:"Some points of attention, standard monitoring."},{level:'high',score:'40–59',desc:'Significant risks, action plan recommended.'},{level:'critical',score:'< 40',desc:'Critical risks, immediate action required.'}].map((r)=>{
        const s=LEVEL_STYLES[r.level];
        return (
          <div key={r.level} className={`flex items-start gap-2.5 rounded-md border p-3 ${s.bg} ${s.border}`}>
            <LevelChip level={r.level}/>
            <div>
              <p className="text-xs font-semibold">{r.score} / 100</p>
              <p className="text-xs mt-0.5 text-muted-foreground">{r.desc}</p>
            </div>
          </div>
        );
      })}
    </div>
  </>;
}
function DocContentFaq() {
  const faqs=[
    {q:"I don't see some of the suppliers.",a:"Data is filtered according to your account. Check your connection or contact your consultant."},
    {q:"A supplier's assessment is \"In Progress\".",a:"It is being processed. Results will be visible once final validation is complete."},
    {q:"Can I resume an interrupted assessment?",a:"Yes. Progress is saved. Go back to the supplier record and click \"Resume\"."},
    {q:"How do I export data as a PDF?",a:"From the supplier record, use \"Download Report\". From the history, use \"Export CSV\"."},
    {q:"How do I configure e-mail sending?",a:"Go to your profile › Notifications tab. Fill in your SMTP settings."},
    {q:"What is supplier intelligence?",a:"An automatic summary based on public data: news, sanctions, sector reputation."},
    {q:"I can't log in.",a:"Check your e-mail and password. If the problem persists, contact your consultant."},
  ];
  return <>
    <DocH2 id="faq1">General Questions</DocH2>
    <Accordion type="single" collapsible className="space-y-2">
      {faqs.map((f,i)=>(
        <AccordionItem key={i} value={`faq-${i}`} className="border rounded-lg px-4">
          <AccordionTrigger className="text-sm font-medium py-3">{f.q}</AccordionTrigger>
          <AccordionContent className="text-sm text-muted-foreground pb-3">{f.a}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  </>;
}

const DOC_CONTENT_MAP: Record<string,React.FC> = {
  'overview':DocContentOverview,'quickstart':DocContentQuickstart,
  'c-dashboard':DocContentCDashboard,'c-clients':DocContentCClients,
  'c-suppliers':DocContentCSuppliers,'c-evaluation':DocContentCEvaluation,
  'c-questionnaire':DocContentCQuestionnaire,'c-history':DocContentCHistory,
  'c-profile':DocContentCProfile,
  'cl-login':DocContentClLogin,'cl-dashboard':DocContentClDashboard,
  'cl-suppliers':DocContentClSuppliers,'cl-levels':DocContentClLevels,
  'faq-general':DocContentFaq,
};

// ─── Algorithm section data for cards ─────────────────────────────────────────
const ALGO_CARDS = [
  {id:'architecture',icon:Layers,      title:'Overall Architecture',   desc:"Overview of the composite score (4 pillars)"},
  {id:'pillars',     icon:Activity,    title:'The 4 Pillars',          desc:'Maturity, Criticality, Documents, Sanctions'},
  {id:'criticality', icon:AlertTriangle,title:'Criticality Score',    desc:"5 risk exposure dimensions"},
  {id:'intelligence',icon:Zap,         title:"Intelligence Mechanisms",desc:'Adaptive weights, cross-amplification'},
  {id:'levels',      icon:BarChart3,   title:'Risk Levels',      desc:'Score thresholds and required actions'},
  {id:'residual',    icon:TrendingDown,title:'Residual Risk',        desc:'Post-remediation calculation'},
  {id:'dl-client',   icon:FileText,    title:'Client Guide PDF',       desc:'Download the client user guide',action:'client'},
  {id:'dl-consultant',icon:Download,   title:'Consultant Guide PDF',   desc:'Download the full consultant guide',action:'consultant'},
];

// ─── Methodology FAQ data ──────────────────────────────────────────────────────────
const METHODE_FAQS = [
  {q:'How is the composite score calculated?',a:"The composite score is the weighted sum of 4 pillars: Questionnaire Maturity (35%), Criticality Exposure (30%), Document Compliance (15%), Sanctions & Intelligence (20%). The weights automatically adapt based on the supplier type (IT or Non-IT)."},
  {q:'Why are the IT and Non-IT scores different?',a:"IT suppliers carry greater cyber risk (data access, systems), so the Questionnaire Maturity pillar is weighted at 40% vs. 30% for Non-IT. Conversely, Operational Dependency is more critical for Non-IT (25% vs. 15%)."},
  {q:"What is cross-amplification?",a:"A supplier accumulating several high-risk dimensions (score ≥ 70) receives a progressive multiplier. E.g.: 2 high dimensions → ×1.07, 3 → ×1.14, 4 → ×1.21. This penalizes multi-risk profiles."},
  {q:'How does the soft-cap function work?',a:"Without a soft cap, very different scores would all converge toward 100. Below 70, progression is linear. Beyond that, it becomes asymptotic (70 + 30 × (1 − e^(−(x−70)/30))), limiting outlier scores."},
  {q:"What happens if sanctions screening is not performed?",a:"The absence of screening applies an unfavorable neutral score of 40/100 (not 0). This prevents a supplier from getting a good score simply by leaving fields blank. A critical match forces the composite score to ≤ 10/100."},
  {q:'How is residual risk calculated?',a:"Starting from the inherent score, the residual gain accounts for resolved remediation actions (weighted ×2 if critical) via a √ curve for diminishing returns. Maximum gain: +30 pts."},
];

// ─── Algorithm sections content ───────────────────────────────────────────────
const ALGO_SECTIONS = [
  { id:'architecture', label:'Overall Architecture' },
  { id:'pillars',      label:'The 4 Pillars' },
  { id:'criticality',  label:'Criticality Score' },
  { id:'intelligence', label:"Intelligence Mechanisms" },
  { id:'levels',       label:'Risk Levels' },
  { id:'residual',     label:'Residual Risk' },
];

function AlgoContent() {
  return (
    <div className="space-y-14">
      {/* Architecture */}
      <section id="architecture" className="scroll-mt-6 space-y-5">
        <div className="flex items-start gap-3 pb-1 border-b">
          <div className="p-2 rounded-lg bg-muted shrink-0"><Layers className="h-4 w-4"/></div>
          <div><h2 className="text-lg font-bold">Overall Architecture</h2><p className="text-sm text-muted-foreground mt-0.5">The 4 pillars that feed into the composite score</p></div>
        </div>
        <div className="rounded-2xl border bg-muted/20 p-6">
          <div className="flex flex-col md:flex-row items-stretch gap-4">
            <div className="flex flex-col gap-3 flex-1">
              {[{icon:FileText,label:'Questionnaire Maturity',pct:35,color:'border-blue-400 bg-blue-50 text-blue-700'},{icon:AlertTriangle,label:'Criticality Exposure',pct:30,color:'border-orange-400 bg-orange-50 text-orange-700'},{icon:FileText,label:'Document Compliance',pct:15,color:'border-green-400 bg-green-50 text-green-700'},{icon:Search,label:'Sanctions & Intelligence',pct:20,color:'border-purple-400 bg-purple-50 text-purple-700'}].map(({icon:Icon,label,pct,color})=>(
                <div key={label} className={`flex items-center gap-3 rounded-lg border-l-4 px-4 py-2.5 ${color}`}>
                  <Icon className="h-4 w-4 shrink-0"/><span className="text-sm font-medium flex-1">{label}</span><span className="text-sm font-bold">{pct}%</span>
                </div>
              ))}
            </div>
            <div className="hidden md:flex flex-col items-center justify-center px-2">
              {[0,1,2,3].map(i=>(
                <div key={i} className="flex items-center"><div className="w-8 h-px bg-border"/><ChevronRight className="h-4 w-4 text-muted-foreground -ml-1"/></div>
              ))}
            </div>
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-primary bg-primary/5 px-8 py-6 min-w-[160px]">
              <BarChart3 className="h-8 w-8 text-primary mb-2"/>
              <div className="text-2xl font-bold text-primary">0 – 100</div>
              <div className="text-xs font-semibold mt-1">Composite Score</div>
              <div className="mt-3 flex flex-wrap gap-1 justify-center">
                <LevelChip level="low"/><LevelChip level="medium"/><LevelChip level="high"/><LevelChip level="critical"/>
              </div>
            </div>
          </div>
          <div className="mt-5">
            <Formula>
              <FVar c="blue">Score<sub>questionnaire</sub></FVar> × W₁ + <FVar c="orange">Score<sub>criticality</sub></FVar> × W₂ + <FVar c="green">Score<sub>documents</sub></FVar> × W₃ + <FVar c="purple">Score<sub>sanctions</sub></FVar> × W₄ <FVar c="gray">  // W₁+W₂+W₃+W₄ = 100%</FVar>
            </Formula>
          </div>
        </div>
        <div className="rounded-xl border overflow-hidden">
          <div className="grid grid-cols-4 bg-muted/60 px-4 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
            <span>Pillar</span><span className="text-center">Default</span><span className="text-center text-blue-600">IT</span><span className="text-center text-amber-600">Non-IT</span>
          </div>
          {[{label:'Questionnaire Maturity',d:35,it:40,n:30},{label:'Criticality Exposure',d:30,it:25,n:30},{label:'Document Compliance',d:15,it:15,n:20},{label:'Sanctions & Intelligence',d:20,it:20,n:20}].map((row,i)=>(
            <div key={row.label} className={`grid grid-cols-4 px-4 py-2.5 text-sm items-center ${i%2===0?'':'bg-muted/20'}`}>
              <span className="font-medium">{row.label}</span>
              <span className="text-center text-muted-foreground">{row.d}%</span>
              <span className="text-center text-blue-600 font-semibold">{row.it}%</span>
              <span className="text-center text-amber-600 font-semibold">{row.n}%</span>
            </div>
          ))}
        </div>
      </section>

      {/* Pillars */}
      <section id="pillars" className="scroll-mt-6 space-y-5">
        <div className="flex items-start gap-3 pb-1 border-b">
          <div className="p-2 rounded-lg bg-muted shrink-0"><Activity className="h-4 w-4"/></div>
          <div><h2 className="text-lg font-bold">The 4 Pillars of the Composite Score</h2><p className="text-sm text-muted-foreground mt-0.5">Each pillar measures an independent facet of risk</p></div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {num:1,icon:FileText,title:'Questionnaire Maturity',desc:"Assesses declared controls. Each question is weighted (1–5). A partial response rate results in a progressive penalty.",formula:'score = (Σ responses × weight_q) / max_possible × completeness_penalty',w:{d:35,it:40,ni:30},accent:'border-l-blue-500'},
            {num:2,icon:AlertTriangle,title:"Criticality Exposure",desc:"Measures exposure derived from the criticality score across 5 dimensions. Raw score inverted: very critical → low exposure score.",formula:'exposure = 100 − raw_criticality_score',w:{d:30,it:25,ni:30},accent:'border-l-orange-500'},
            {num:3,icon:FileText,title:'Document Compliance',desc:"Checks contractual documents. Mandatory documents = 80% of the score. Bonus of up to +10 pts for verification.",formula:'score = (mandatory_docs × 80%) + (optional_docs × 20%) + verification_bonus',w:{d:15,it:15,ni:20},accent:'border-l-green-500'},
            {num:4,icon:Search,title:'Sanctions & Intelligence',desc:"Incorporates sanctions screening (OFAC, EU, UN…). Critical match → score ≤ 10/100. No screening performed → unfavorable neutral score of 40/100.",formula:'score = screening_result  |  if critical_match → final_score ≤ 10',w:{d:20,it:20,ni:20},accent:'border-l-purple-500'},
          ].map(({num,icon:Icon,title,desc,formula,w,accent})=>(
            <div key={num} className={`rounded-xl border-l-4 ${accent} bg-muted/20 p-5 space-y-3`}>
              <div className="flex items-start gap-3">
                <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-sm shrink-0">{num}</div>
                <div><div className="flex items-center gap-2"><Icon className="h-4 w-4 text-muted-foreground"/><h3 className="font-semibold text-sm">{title}</h3></div>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{desc}</p></div>
              </div>
              <div className="bg-background rounded-lg px-3 py-2 font-mono text-xs text-muted-foreground">{formula}</div>
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Weight by sector</p>
                {([['Default',w.d],['IT',w.it],['Non-IT',w.ni]] as [string,number][]).map(([label,val])=>(
                  <div key={label} className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground w-12">{label}</span>
                    <WeightBar pct={val}/>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Criticality */}
      <section id="criticality" className="scroll-mt-6 space-y-5">
        <div className="flex items-start gap-3 pb-1 border-b">
          <div className="p-2 rounded-lg bg-muted shrink-0 text-orange-600"><AlertTriangle className="h-4 w-4"/></div>
          <div><h2 className="text-lg font-bold">Criticality Score — 5 Dimensions</h2><p className="text-sm text-muted-foreground mt-0.5">Calculated before feeding into the Exposure pillar.</p></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {[
            {icon:Building2,title:'Business Impact',colorClass:'bg-red-100 text-red-700',itW:20,dW:25,niW:30,criteria:[['Essential to continuity','+30 pts'],["Disruption impact",'up to 30 pts'],['Financial impact','up to 25 pts'],['Revenue dependency','up to 15 pts']]},
            {icon:Lock,title:'Data Access',colorClass:'bg-blue-100 text-blue-700',itW:30,dW:25,niW:15,criteria:[['Health/financial/personal data','up to 33 pts'],['IP / trade secrets','up to 26 pts'],['Cross-border transfer','up to 20 pts']]},
            {icon:Cpu,title:'Systems Access',colorClass:'bg-yellow-100 text-yellow-800',itW:20,dW:15,niW:10,criteria:[['LAN / VPN network access','up to 50 pts'],['Database, ERP, API integration','up to 25 pts'],['Admin + production access','up to 25 pts']]},
            {icon:Package,title:'Operational Dependency',colorClass:'bg-orange-100 text-orange-700',itW:15,dW:20,niW:25,criteria:[['Sole supplier','+30 pts'],['Replacement lead time','up to 25 pts'],['Contractual complexity','up to 20 pts']]},
            {icon:Scale,title:'Regulatory Compliance',colorClass:'bg-green-100 text-green-800',itW:15,dW:15,niW:20,criteria:[['GDPR, PCI-DSS, HIPAA, SOX','up to 40 pts'],['Missing certifications','up to 20 pts'],['No audit rights','+15 pts']]},
          ].map(({icon:Icon,title,colorClass,itW,dW,niW,criteria})=>(
            <div key={title} className="rounded-xl border bg-background p-4 space-y-3">
              <div className="flex items-center gap-2">
                <div className={`p-1.5 rounded-lg ${colorClass}`}><Icon className="h-3.5 w-3.5"/></div>
                <h4 className="font-semibold text-sm">{title}</h4>
              </div>
              <div className="space-y-1">
                {([['IT',itW],['Default',dW],['Non-IT',niW]] as [string,number][]).map(([l,v])=>(
                  <div key={l} className="flex items-center gap-1.5">
                    <span className="text-[10px] text-muted-foreground w-10">{l}</span>
                    <WeightBar pct={v}/>
                  </div>
                ))}
              </div>
              <div className="border-t pt-2 space-y-1">
                {criteria.map(([label,max])=>(
                  <div key={label} className="flex justify-between gap-2 text-xs">
                    <span className="text-muted-foreground">{label}</span>
                    <span className="font-medium text-right shrink-0">{max}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <div className="rounded-xl border bg-muted/20 p-4 space-y-3 flex flex-col justify-between">
            <div>
              <h4 className="font-semibold text-sm mb-2 flex items-center gap-2"><BarChart3 className="h-4 w-4 text-primary"/>Aggregation Formula</h4>
              <Formula>
                <FVar c="blue">S</FVar> = Σ (dim<sub>i</sub> × w<sub>i</sub>)<br/>
                <FVar c="orange">n</FVar> = dims with score ≥ 70<br/>
                <FVar c="green">amp</FVar> = 1 + max(0, <FVar c="orange">n</FVar>−1) × 0.07<br/>
                <FVar c="yellow">criticality</FVar> = min(100, <FVar c="blue">S</FVar> × <FVar c="green">amp</FVar>)
              </Formula>
            </div>
            <p className="text-xs text-muted-foreground">Cross-amplification penalizes multi-risk profiles.</p>
          </div>
        </div>
      </section>

      {/* Intelligence */}
      <section id="intelligence" className="scroll-mt-6 space-y-5">
        <div className="flex items-start gap-3 pb-1 border-b">
          <div className="p-2 rounded-lg bg-muted shrink-0 text-yellow-600"><Zap className="h-4 w-4"/></div>
          <div><h2 className="text-lg font-bold">Intelligence Mechanisms</h2><p className="text-sm text-muted-foreground mt-0.5">What sets the algorithm apart from a simple weighted sum</p></div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border p-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg shrink-0 bg-blue-100 text-blue-700"><Layers className="h-4 w-4"/></div>
              <div><h3 className="font-semibold">Adaptive Weights by Sector</h3><p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">Weights automatically recalibrate based on the declared sector (IT / Non-IT).</p></div>
            </div>
          </div>
          <div className="rounded-xl border p-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg shrink-0 bg-orange-100 text-orange-700"><TrendingDown className="h-4 w-4"/></div>
              <div><h3 className="font-semibold">Cross-Amplification</h3><p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">Progressive multiplier for profiles accumulating several high-risk dimensions.</p></div>
            </div>
            <Formula><FVar c="orange">multiplier</FVar> = 1 + max(0, nb_high_dims − 1) × 0.07</Formula>
          </div>
          <div className="rounded-xl border p-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg shrink-0 bg-purple-100 text-purple-700"><Shield className="h-4 w-4"/></div>
              <div><h3 className="font-semibold">Soft-Cap Function</h3><p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">Linear progression below 70, then asymptotic toward 100 beyond that. Prevents score compression.</p></div>
            </div>
            <Formula>
              <FVar c="green">if</FVar> raw ≤ 70 → softCap = raw<br/>
              <FVar c="green">else</FVar> → 70 + 30 × (1 − e<sup>−(raw−70)/30</sup>)
            </Formula>
          </div>
          <div className="rounded-xl border p-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg shrink-0 bg-green-100 text-green-700"><CheckCircle className="h-4 w-4"/></div>
              <div><h3 className="font-semibold">Confidence Score</h3><p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">Indicates whether the data collected is sufficient to interpret the composite score.</p></div>
            </div>
            <div className="space-y-1.5">
              {[['Questionnaire completed',40],['Criticality assessment done',25],['Documents verified',20],['Sanctions screening',15]].map(([l,v])=>(
                <div key={l} className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{l}</span>
                  <span className="font-bold text-primary">+{v} pts</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Levels */}
      <section id="levels" className="scroll-mt-6 space-y-5">
        <div className="flex items-start gap-3 pb-1 border-b">
          <div className="p-2 rounded-lg bg-muted shrink-0"><BarChart3 className="h-4 w-4"/></div>
          <div><h2 className="text-lg font-bold">Risk Levels</h2><p className="text-sm text-muted-foreground mt-0.5">Two scoring scales — criticality measures danger, composite measures maturity</p></div>
        </div>
        <div className="space-y-3">
          {[
            {level:'critical',composite:'< 40',criticality:'≥ 75',frequency:'Monthly',approval:'Senior Management',actions:['Immediate audit','Exit plan to be developed','Monthly KPI monitoring']},
            {level:'high',composite:'40–59',criticality:'50–74',frequency:'Quarterly',approval:'Risk Management',actions:['In-depth assessment / 6 months','Mitigation plan within 30 days']},
            {level:'medium',composite:'60–79',criticality:'25–49',frequency:'Semi-annual',approval:'Manager',actions:['Annual assessment recommended','Mitigation plan within 90 days']},
            {level:'low',composite:'≥ 80',criticality:'< 25',frequency:'Annual',approval:'Project Team',actions:['Annual monitoring sufficient']},
          ].map((row)=>{
            const s=LEVEL_STYLES[row.level];
            return (
              <div key={row.level} className={`rounded-xl border p-4 ${s.bg} ${s.border}`}>
                <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                  <LevelChip level={row.level}/>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 text-sm">
                    <div><p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-0.5">Composite Score</p><p className={`font-bold ${s.text}`}>{row.composite}</p></div>
                    <div><p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-0.5">Review</p><p className="font-semibold">{row.frequency}</p></div>
                    <div className="col-span-2">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">Actions</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                        {row.actions.map(a=>(
                          <div key={a} className="flex items-start gap-1.5 text-xs">
                            <ArrowRight className={`h-3 w-3 mt-0.5 shrink-0 ${s.text}`}/><span>{a}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Residual */}
      <section id="residual" className="scroll-mt-6 space-y-5">
        <div className="flex items-start gap-3 pb-1 border-b">
          <div className="p-2 rounded-lg bg-muted shrink-0"><TrendingDown className="h-4 w-4"/></div>
          <div><h2 className="text-lg font-bold">Residual Risk & Reassessment</h2><p className="text-sm text-muted-foreground mt-0.5">How remediation actions improve the risk position</p></div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed">The <strong>residual risk</strong> is calculated from the initial composite score, taking into account resolved remediation actions. Critical and high actions carry double weight.</p>
            <Formula>
              <FVar c="blue">rate</FVar> = (critical×2 + others) / (total_critical×2 + total_others)<br/>
              <FVar c="orange">gain</FVar> = min(30, 30 × √<FVar c="blue">rate</FVar>)<br/>
              <FVar c="green">residual_score</FVar> = min(100, inherent_score + <FVar c="orange">gain</FVar>)<br/>
              <FVar c="gray">// max gain: +30 pts · √ curve = diminishing returns</FVar>
            </Formula>
          </div>
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Reassessment Triggers</h3>
            {[['🔄','Assessment expiration','Based on the frequency defined by the risk level'],['📋','Scope change','New service, added access, supplier merger'],['⚠️','Security incident','Breach, sanctions alert, observed failure'],['📄','Contract renewal','Every major renewal triggers an assessment']].map(([icon,trigger,desc])=>(
              <div key={trigger} className="flex items-start gap-3 p-3 rounded-lg bg-muted/30 border">
                <span className="text-xl shrink-0 leading-none mt-0.5">{icon}</span>
                <div><p className="text-sm font-medium">{trigger}</p><p className="text-xs text-muted-foreground mt-0.5">{desc}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function Documentation() {
  const { role } = useAuth();
  const location = useLocation();
  const isMethodeRoute = location.pathname === '/methode';

  const [activeTab, setActiveTab] = useState<'documentation'|'methode'>(
    isMethodeRoute ? 'methode' : 'documentation'
  );
  const [activeDoc, setActiveDoc] = useState('overview');
  const [expandedGroups, setExpandedGroups] = useState<string[]>(['intro','consultant']);
  const algoContentRef = useRef<HTMLDivElement>(null);
  const [activeAlgo, setActiveAlgo] = useState('architecture');

  // Scrollspy for algorithm TOC
  useEffect(() => {
    if (activeTab !== 'methode') return;
    const handler = () => {
      const offset = 120;
      for (const s of [...ALGO_SECTIONS].reverse()) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= offset) {
          setActiveAlgo(s.id);
          return;
        }
      }
      setActiveAlgo(ALGO_SECTIONS[0].id);
    };
    window.addEventListener('scroll', handler, {passive:true});
    return () => window.removeEventListener('scroll', handler);
  }, [activeTab]);

  const scrollToAlgo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'});
  };

  const toggleGroup = (gid: string) =>
    setExpandedGroups(prev => prev.includes(gid) ? prev.filter(x=>x!==gid) : [...prev,gid]);

  const currentGroup = DOC_GROUPS.find(g=>g.items.some(i=>i.id===activeDoc));
  const currentItem = DOC_GROUPS.flatMap(g=>g.items).find(i=>i.id===activeDoc);
  const DocContentComponent = DOC_CONTENT_MAP[activeDoc] ?? DocContentOverview;
  const currentToc = DOC_TOC[activeDoc] ?? [];

  const handleAlgoCard = (card: typeof ALGO_CARDS[0]) => {
    if (card.action === 'client') { generateClientGuidePdf(); return; }
    if (card.action === 'consultant') { generateConsultantGuidePdf(); return; }
    scrollToAlgo(card.id);
  };

  return (
    <MainLayout>
      {/* ── Tab switcher ────────────────────────────────────────────────────── */}
      <div className="sticky top-0 z-20 bg-background border-b">
        <div className="max-w-6xl mx-auto px-4 md:px-6 flex items-center gap-1 h-12">
          <button
            type="button"
            onClick={() => setActiveTab('documentation')}
            className={`flex items-center gap-2 px-4 h-full text-sm font-medium border-b-2 transition-colors ${activeTab==='documentation'?'border-primary text-primary':'border-transparent text-muted-foreground hover:text-foreground'}`}
          >
            <BookOpen className="h-4 w-4"/>Documentation
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('methode')}
            className={`flex items-center gap-2 px-4 h-full text-sm font-medium border-b-2 transition-colors ${activeTab==='methode'?'border-primary text-primary':'border-transparent text-muted-foreground hover:text-foreground'}`}
          >
            <BarChart3 className="h-4 w-4"/>Assessment Methodology
          </button>
          {activeTab==='documentation' && (
            <div className="ml-auto flex gap-2">
              {role!=='client' && (
                <Button variant="outline" size="sm" className="gap-1.5 h-8" onClick={generateConsultantGuidePdf}>
                  <Download className="h-3.5 w-3.5"/>Consultant Guide
                </Button>
              )}
              <Button size="sm" className="gap-1.5 h-8" onClick={generateClientGuidePdf}>
                <FileText className="h-3.5 w-3.5"/>Client Guide
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* ── Documentation tab: 3-column Documentify layout ─────────────────── */}
      {activeTab === 'documentation' && (
        <div className="max-w-6xl mx-auto flex h-[calc(100vh-7rem)]">

          {/* Left nav sidebar */}
          <aside className="w-60 shrink-0 border-r overflow-y-auto py-6 px-3 bg-background">
            {DOC_GROUPS.map(group => {
              const isExpanded = expandedGroups.includes(group.id);
              return (
                <div key={group.id} className="mb-1">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="w-full flex items-center justify-between px-2 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors rounded"
                  >
                    {group.label}
                    <ChevronDown className={`h-3 w-3 transition-transform ${isExpanded?'rotate-0':'-rotate-90'}`}/>
                  </button>
                  {isExpanded && (
                    <div className="ml-2 border-l pl-2 mt-0.5 space-y-0.5">
                      {group.items.map(item=>(
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => { setActiveDoc(item.id); if(!expandedGroups.includes(group.id)) toggleGroup(group.id); }}
                          className={`w-full text-left text-sm px-2 py-1.5 rounded transition-colors ${activeDoc===item.id?'bg-primary/10 text-primary font-medium':'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </aside>

          {/* Main content */}
          <main className="flex-1 overflow-y-auto">
            <div className="max-w-2xl mx-auto px-8 py-6">
              {/* Breadcrumb */}
              <nav className="flex items-center gap-1 text-xs text-muted-foreground mb-6">
                <span>Documentation</span>
                {currentGroup && <><ChevronRight className="h-3 w-3"/><span>{currentGroup.label}</span></>}
                {currentItem && <><ChevronRight className="h-3 w-3"/><span className="text-foreground font-medium">{currentItem.label}</span></>}
              </nav>
              <DocContentComponent/>
            </div>
          </main>

          {/* Right TOC */}
          {currentToc.length > 0 && (
            <aside className="hidden xl:block w-52 shrink-0 border-l overflow-y-auto py-6 px-4 bg-background">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-3">On this page</p>
              <nav className="space-y-1">
                {currentToc.map(item=>(
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className="block text-xs text-muted-foreground hover:text-foreground transition-colors py-1 px-2 rounded hover:bg-muted/50"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </aside>
          )}
        </div>
      )}

      {/* ── Methodology tab: Support-page layout ────────────────────────────── */}
      {activeTab === 'methode' && (
        <div>
          {/* Hero */}
          <div className="gradient-hero relative overflow-hidden py-14 px-6">
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              <div className="absolute -top-20 -right-20 h-80 w-80 rounded-full bg-white/5 blur-3xl"/>
              <div className="absolute -bottom-20 -left-20 h-80 w-80 rounded-full bg-white/5 blur-3xl"/>
            </div>
            <div className="relative max-w-2xl mx-auto text-center space-y-4">
              <h1 className="text-3xl font-black text-white leading-tight">Assessment Methodology</h1>
              <p className="text-base text-white/70 leading-relaxed">
                Understand how Riskora calculates the risk score for each supplier —
                architecture, formulas, and intelligence mechanisms.
              </p>
              <div className="relative max-w-sm mx-auto">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/50"/>
                <input
                  placeholder="Search the methodology…"
                  className="w-full bg-white/10 border border-white/20 text-white placeholder:text-white/50 rounded-xl pl-9 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-white/30"
                />
              </div>
            </div>
          </div>

          <div className="max-w-6xl mx-auto px-4 md:px-6 py-10 space-y-12">

            {/* Quick-find cards */}
            <div>
              <h2 className="text-lg font-bold mb-4">Key Sections</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {ALGO_CARDS.map(card=>(
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleAlgoCard(card)}
                    className="group flex flex-col items-center gap-2 rounded-xl border p-4 text-center bg-background hover:border-primary hover:bg-primary/5 transition-all"
                  >
                    <div className="p-2.5 rounded-lg bg-muted group-hover:bg-primary/10 transition-colors">
                      <card.icon className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors"/>
                    </div>
                    <p className="text-sm font-semibold leading-tight">{card.title}</p>
                    <p className="text-xs text-muted-foreground leading-snug">{card.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Main content: TOC + algorithm sections */}
            <div className="flex gap-8 items-start">
              {/* Sticky TOC */}
              <aside className="hidden xl:block w-44 shrink-0 sticky top-16 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-3 px-2">Contents</p>
                {ALGO_SECTIONS.map(s=>(
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => scrollToAlgo(s.id)}
                    className={`w-full text-left text-xs px-2 py-1.5 rounded transition-colors ${activeAlgo===s.id?'bg-primary/10 text-primary font-semibold':'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
                  >
                    {s.label}
                  </button>
                ))}
              </aside>

              {/* Algorithm content */}
              <div ref={algoContentRef} className="flex-1 min-w-0">
                <AlgoContent/>
              </div>
            </div>

            {/* General FAQs */}
            <div>
              <h2 className="text-lg font-bold mb-4">Frequently Asked Questions</h2>
              <Accordion type="single" collapsible className="space-y-2">
                {METHODE_FAQS.map((f,i)=>(
                  <AccordionItem key={i} value={`mfaq-${i}`} className="border rounded-xl px-4">
                    <AccordionTrigger className="text-sm font-medium py-4 text-left">{f.q}</AccordionTrigger>
                    <AccordionContent className="text-sm text-muted-foreground pb-4 leading-relaxed">{f.a}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  );
}

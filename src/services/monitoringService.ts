import { supabase } from 'integrations/supabase/client';

export type MonitoringStatus = 'overdue' | 'due_soon' | 'ok';
export type AdverseMediaSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export interface MonitoringEntry {
  supplier_id:               string;
  supplier_name:             string;
  client_id:                 string;
  client_name:               string;
  monitoring_frequency:      string;
  next_assessment_date:      string;
  last_score:                number | null;
  criticality_level:         string | null;
  risk_score_threshold:      number;
  last_assessed_at:          string | null;
  monitoring_status:         MonitoringStatus;
  open_adverse_media_count:  number;
  open_actions_count:        number;
}

export interface AdverseMediaEvent {
  id:            string;
  supplier_id:   string;
  source_url:    string | null;
  source_name:   string | null;
  headline:      string;
  content:       string | null;
  severity:      AdverseMediaSeverity;
  category:      string | null;
  published_at:  string | null;
  detected_at:   string;
  resolved:      boolean;
  false_positive: boolean;
}

export interface SchedulerLogEntry {
  id:                 string;
  run_at:             string;
  run_type:           string;
  suppliers_checked:  number;
  notifications_sent: number;
  errors:             string[];
  duration_ms:        number | null;
}

// ── Monitoring dashboard ─────────────────────────────────────

export async function getMonitoringDashboard(consultantId: string): Promise<MonitoringEntry[]> {
  const { data, error } = await supabase
    .from('v_monitoring_dashboard')
    .select('*')
    .eq('consultant_id', consultantId)
    .order('monitoring_status', { ascending: true })
    .order('next_assessment_date', { ascending: true });

  if (error) throw error;
  return (data ?? []) as MonitoringEntry[];
}

// ── Adverse media ────────────────────────────────────────────

export async function getAdverseMedia(
  supplierId: string,
  options: { includeResolved?: boolean; includeFalsePositives?: boolean } = {},
): Promise<AdverseMediaEvent[]> {
  let query = supabase
    .from('adverse_media')
    .select('*')
    .eq('supplier_id', supplierId)
    .order('detected_at', { ascending: false });

  if (!options.includeResolved)      query = query.eq('resolved', false);
  if (!options.includeFalsePositives) query = query.eq('false_positive', false);

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as AdverseMediaEvent[];
}

export async function resolveAdverseMediaEvent(
  eventId: string,
  resolvedBy: string,
): Promise<void> {
  const { error } = await supabase
    .from('adverse_media')
    .update({ resolved: true, resolved_at: new Date().toISOString(), resolved_by: resolvedBy })
    .eq('id', eventId);
  if (error) throw error;
}

export async function markAdverseMediaFalsePositive(eventId: string): Promise<void> {
  const { error } = await supabase
    .from('adverse_media')
    .update({ false_positive: true })
    .eq('id', eventId);
  if (error) throw error;
}

export async function createManualAdverseMediaEvent(event: {
  supplier_id:  string;
  headline:     string;
  content?:     string;
  source_url?:  string;
  source_name?: string;
  severity:     AdverseMediaSeverity;
  category?:    string;
  published_at?: string;
  created_by:   string;
}): Promise<void> {
  const { error } = await supabase.from('adverse_media').insert({
    ...event,
    source_name: event.source_name ?? 'Manual',
  });
  if (error) throw error;
}

// ── Monitoring configuration ─────────────────────────────────

export async function updateMonitoringConfig(
  assessmentId: string,
  config: {
    monitoring_frequency?: 'monthly' | 'quarterly' | 'semi-annually' | 'annually';
    risk_score_threshold?: number;
  },
): Promise<void> {
  const { error } = await supabase
    .from('supplier_assessments')
    .update(config)
    .eq('id', assessmentId);
  if (error) throw error;
}

// ── Manual scheduler trigger ─────────────────────────────────

export async function triggerMonitoringScheduler(): Promise<{ ok: boolean; suppliers_due: number }> {
  const { data, error } = await supabase.functions.invoke('monitoring-scheduler', {
    body: {},
  });
  if (error) throw error;
  return data;
}

export async function triggerAdverseMediaIngest(supplierId?: string): Promise<{ ok: boolean; new_events: number }> {
  const { data, error } = await supabase.functions.invoke('ingest-adverse-media', {
    body: supplierId ? { supplier_id: supplierId } : {},
  });
  if (error) throw error;
  return data;
}

// ── Scheduler logs (admin) ───────────────────────────────────

export async function getSchedulerLogs(limit = 20): Promise<SchedulerLogEntry[]> {
  const { data, error } = await supabase
    .from('monitoring_scheduler_log')
    .select('*')
    .order('run_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as SchedulerLogEntry[];
}

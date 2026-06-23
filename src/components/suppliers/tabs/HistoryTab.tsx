import React from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { RemediationPanel } from '@/components/suppliers/RemediationPanel';
import { FileText, Send, Loader2, Play, Eye, AlertCircle } from 'lucide-react';

interface Props {
  supplierId:            string;
  canManageEvaluation:   boolean;
  questionnaires:        any[];
  supplierEmail:         string;
  onEmailChange:         (v: string) => void;
  sendingQuestionnaire:  boolean;
  onSendQuestionnaire:   () => void;
  userSettings:          any | null;
  onViewRecord:          (record: any) => void;
}

export function HistoryTab({
  supplierId,
  canManageEvaluation,
  questionnaires,
  supplierEmail,
  onEmailChange,
  sendingQuestionnaire,
  onSendQuestionnaire,
  userSettings,
  onViewRecord,
}: Props) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Questionnaires */}
      <Card className="shadow-sm border-slate-200 overflow-hidden h-full">
        <CardHeader className="bg-slate-50/30 border-b pb-6">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                Supplier Audits
              </CardTitle>
              <CardDescription className="text-slate-500">Self-assessments and submitted documents</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6 space-y-6">
          {canManageEvaluation && (
            <div className="p-5 rounded-2xl border border-primary/20 bg-primary/5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-xl">
                  <Send className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-black text-slate-900 leading-none">Start a self-assessment</p>
                  <p className="text-[10px] text-slate-500 mt-1 uppercase tracking-tight font-bold">A secure link will be sent by email</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Input
                  type="email"
                  placeholder="email@supplier.com"
                  value={supplierEmail}
                  onChange={(e) => onEmailChange(e.target.value)}
                  className="bg-white border-slate-200 h-10 text-sm rounded-xl shadow-inner"
                />
                <Button
                  className="gap-2 h-10 rounded-xl px-4"
                  onClick={onSendQuestionnaire}
                  disabled={sendingQuestionnaire || !supplierEmail.trim() || !userSettings}
                >
                  {sendingQuestionnaire ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  {sendingQuestionnaire ? 'Sending...' : 'Go'}
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <h5 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4">Send tracking</h5>
            {questionnaires.length === 0 ? (
              <div className="text-center py-12 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                <p className="text-xs text-slate-400 font-bold">NO HISTORY YET</p>
              </div>
            ) : (
              <div className="space-y-2">
                {questionnaires.map((q) => (
                  <div key={q.id} className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 bg-white hover:bg-slate-50 transition-all group">
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-xl bg-slate-100 flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-colors">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-xs font-black text-slate-900 uppercase tracking-tighter leading-none">{q.template_name || 'Standard audit'}</p>
                        <p className="text-[10px] text-slate-500 font-bold mt-1 uppercase tracking-widest">{new Date(q.created_at).toLocaleDateString()}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={q.status === 'completed' ? 'default' : 'secondary'} className="text-[9px] font-black rounded-lg">
                        {q.status === 'completed' ? 'SUBMITTED' : 'PENDING'}
                      </Badge>
                      {q.status === 'completed' && (
                        <Button variant="ghost" size="icon" onClick={() => onViewRecord(q)} className="h-8 w-8 rounded-full">
                          <Eye size={14} />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Remediation panel */}
      <div className="space-y-6">
        <Card className="shadow-sm border-slate-200 h-full">
          <CardHeader className="bg-slate-50/30 border-b">
            <CardTitle className="text-lg font-black flex items-center gap-2 uppercase tracking-tighter">
              <AlertCircle className="h-5 w-5 text-primary" />
              Remediation Plan
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <RemediationPanel supplierId={supplierId} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

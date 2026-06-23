import React from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { EvaluationAnswersViewer } from '@/components/suppliers/EvaluationAnswersViewer';
import { Clock, Shield, Download, Eye } from 'lucide-react';
import { generateEvaluationDetailedPdf } from '@/utils/pdfGenerator';

interface Props {
  supplierId:           string;
  tprmEvaluations:      any[];
  selectedEvaluationId: string | null;
  onSelectEvaluation:   (id: string) => void;
  onOpenSummary:        () => void;
}

export function EvaluationTab({ supplierId, tprmEvaluations, selectedEvaluationId, onSelectEvaluation, onOpenSummary }: Props) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
      {/* History sidebar */}
      <div className="lg:col-span-1 space-y-4">
        <Card className="shadow-sm border-slate-200 overflow-hidden sticky top-6">
          <CardHeader className="pb-4 border-b bg-slate-50/50">
            <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              Audit History
            </CardTitle>
          </CardHeader>
          <CardContent className="p-2">
            <ScrollArea className="h-[500px] pr-4">
              <div className="space-y-2 p-1">
                {tprmEvaluations.length === 0 ? (
                  <div className="text-center py-8 text-slate-400">
                    <p className="text-xs italic">No audit found</p>
                  </div>
                ) : (
                  tprmEvaluations.map((evalItem) => (
                    <button
                      key={evalItem.id}
                      onClick={() => onSelectEvaluation(evalItem.id)}
                      className={`w-full text-left p-3 rounded-xl transition-all border ${
                        selectedEvaluationId === evalItem.id
                          ? 'bg-primary/5 border-primary/30 ring-1 ring-primary/20'
                          : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <Badge className={`text-[9px] px-1.5 h-4 font-bold border-none ${
                          evalItem.status === 'approved' ? 'bg-green-500 text-white' :
                          evalItem.status === 'rejected' ? 'bg-red-500 text-white' :
                          'bg-blue-500 text-white'
                        }`}>
                          {evalItem.status === 'approved' ? 'APPROVED' :
                           evalItem.status === 'rejected' ? 'REJECTED' : 'IN PROGRESS'}
                        </Badge>
                        <span className="text-[9px] font-bold text-slate-400">
                          {new Date(evalItem.updated_at).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-xs font-black text-slate-900 truncate">
                        {evalItem.evaluation_data?.serviceSelection?.serviceType || 'Standard audit'}
                      </p>
                      {evalItem.overall_score && (
                        <div className="flex items-center gap-1.5 mt-2">
                          <div className="h-1 flex-1 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                evalItem.overall_score > 70 ? 'bg-green-500' :
                                evalItem.overall_score > 40 ? 'bg-yellow-500' : 'bg-red-500'
                              }`}
                              style={{ width: `${evalItem.overall_score}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-black text-slate-600">{evalItem.overall_score}%</span>
                        </div>
                      )}
                    </button>
                  ))
                )}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>

      {/* Details content */}
      <div className="lg:col-span-3">
        <Card className="shadow-sm border-slate-200 overflow-hidden">
          <CardHeader className="pb-6 border-b bg-slate-50/30">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-xl font-black text-slate-900 flex items-center gap-3">
                  <Shield className="h-7 w-7 text-primary" />
                  TPRM Audit File
                </CardTitle>
                <CardDescription className="text-slate-500">
                  {selectedEvaluationId && tprmEvaluations.find(e => e.id === selectedEvaluationId)
                    ? `Viewing the audit from ${new Date(tprmEvaluations.find(e => e.id === selectedEvaluationId).updated_at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}`
                    : "Granular analysis of audit controls, answers, and justifications"}
                </CardDescription>
              </div>
              <div className="flex gap-2">
                {selectedEvaluationId && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const ev = tprmEvaluations.find(e => e.id === selectedEvaluationId);
                      if (ev) generateEvaluationDetailedPdf(ev.evaluation_data);
                    }}
                    className="gap-2 bg-white shadow-sm border-slate-200"
                  >
                    <Download className="h-4 w-4" />
                    PDF
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onOpenSummary}
                  className="gap-2 bg-white shadow-sm border-slate-200"
                >
                  <Eye className="h-4 w-4" />
                  Summary View
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-8">
            {selectedEvaluationId ? (
              <EvaluationAnswersViewer supplierId={supplierId} evaluationId={selectedEvaluationId} />
            ) : (
              <div className="py-24 text-center text-slate-400">
                <Shield className="h-16 w-16 mx-auto mb-4 opacity-10" />
                <p>Select an evaluation to display detailed results.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

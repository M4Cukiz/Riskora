import { useState } from 'react';
import { AlertTriangle, CheckCircle, Shield, XCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from '@/components/ui/table';
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useScreeningHistory, useMarkAsFalsePositive } from '@/hooks/useSanctionsScreening';
import type { ScreeningResult, SanctionsMatch } from '@/types/sanctions';

interface SanctionsScreeningResultsProps {
  entityId: string;
  entityType: 'supplier' | 'client';
  entityName: string;
}

export function SanctionsScreeningResults({ 
  entityId, 
  entityType, 
  entityName 
}: SanctionsScreeningResultsProps) {
  const { data: screeningHistory, isLoading } = useScreeningHistory(entityId, entityType);
  const markFalsePositive = useMarkAsFalsePositive();
  const [selectedMatch, setSelectedMatch] = useState<SanctionsMatch | null>(null);
  const [falsePositiveNotes, setFalsePositiveNotes] = useState('');

  if (isLoading) {
    return <div className="text-center py-8">Loading screening results...</div>;
  }

  if (!screeningHistory || screeningHistory.length === 0) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>No Screening Performed</AlertTitle>
        <AlertDescription>
          This entity has not been screened against sanctions watchlists. 
          Screening is required before onboarding.
        </AlertDescription>
      </Alert>
    );
  }

  const latestScreening = screeningHistory[0];
  const getRiskLevelColor = (level: string) => {
    switch (level) {
      case 'critical': return 'bg-red-500';
      case 'high': return 'bg-orange-500';
      case 'medium': return 'bg-yellow-500';
      case 'low': return 'bg-blue-500';
      default: return 'bg-green-500';
    }
  };

  const getRiskLevelIcon = (level: string) => {
    switch (level) {
      case 'critical':
      case 'high':
        return <XCircle className="h-5 w-5 text-red-500" />;
      case 'medium':
        return <AlertTriangle className="h-5 w-5 text-yellow-500" />;
      default:
        return <CheckCircle className="h-5 w-5 text-green-500" />;
    }
  };

  const handleMarkFalsePositive = (screeningId: string) => {
    markFalsePositive.mutate({ 
      screeningId, 
      notes: falsePositiveNotes 
    });
    setFalsePositiveNotes('');
  };

  return (
    <div className="space-y-6">
      {/* Latest Screening Status */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              <CardTitle>Sanctions Screening Status</CardTitle>
            </div>
            <Badge className={getRiskLevelColor(latestScreening.risk_level)}>
              {latestScreening.risk_level.toUpperCase()}
            </Badge>
          </div>
          <CardDescription>
            Last screened: {new Date(latestScreening.screening_date).toLocaleDateString()}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-4">
            {getRiskLevelIcon(latestScreening.risk_level)}
            <div className="flex-1">
              {latestScreening.match_found ? (
                <>
                  <p className="font-semibold text-lg">
                    {latestScreening.matches.length} potential match(es) found
                  </p>
                  {latestScreening.false_positive && (
                    <Badge variant="outline" className="mt-2">
                      Marked as False Positive
                    </Badge>
                  )}
                  {!latestScreening.reviewed && (
                    <Alert variant="destructive" className="mt-4">
                      <AlertTriangle className="h-4 w-4" />
                      <AlertTitle>Review Required</AlertTitle>
                      <AlertDescription>
                        This screening match has not been reviewed by compliance team.
                      </AlertDescription>
                    </Alert>
                  )}
                </>
              ) : (
                <p className="font-semibold text-lg text-green-600">
                  ✓ No sanctions matches found - Entity cleared
                </p>
              )}
            </div>
          </div>

          {latestScreening.matches && latestScreening.matches.length > 0 && (
            <div className="mt-6">
              <h4 className="font-semibold mb-3">Match Details</h4>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Program</TableHead>
                    <TableHead>Country</TableHead>
                    <TableHead>Similarity</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {latestScreening.matches.map((match: SanctionsMatch, idx: number) => (
                    <TableRow key={idx}>
                      <TableCell className="font-medium">{match.name}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{match.source}</Badge>
                      </TableCell>
                      <TableCell className="text-sm">
                        {match.program || 'N/A'}
                      </TableCell>
                      <TableCell>{match.country || 'N/A'}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {Math.round(match.similarity_score * 100)}%
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedMatch(match)}
                        >
                          Details
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {!latestScreening.false_positive && !latestScreening.reviewed && (
                <div className="mt-4 p-4 border rounded-lg">
                  <h4 className="font-semibold mb-2">Mark as False Positive</h4>
                  <Textarea
                    placeholder="Enter notes explaining why this is a false positive..."
                    value={falsePositiveNotes}
                    onChange={(e) => setFalsePositiveNotes(e.target.value)}
                    className="mb-2"
                  />
                  <Button
                    onClick={() => handleMarkFalsePositive(latestScreening.id)}
                    disabled={!falsePositiveNotes.trim()}
                  >
                    Mark as False Positive
                  </Button>
                </div>
              )}
            </div>
          )}

          {latestScreening.notes && (
            <div className="mt-4 p-4 bg-muted rounded-lg">
              <p className="text-sm font-semibold mb-1">Review Notes:</p>
              <p className="text-sm">{latestScreening.notes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Screening History */}
      {screeningHistory.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Screening History</CardTitle>
            <CardDescription>
              {screeningHistory.length} previous screening(s)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {screeningHistory.slice(1).map((screening) => (
                <div 
                  key={screening.id} 
                  className="flex items-center justify-between p-3 border rounded-lg"
                >
                  <div>
                    <p className="font-medium">
                      {new Date(screening.screening_date).toLocaleDateString()}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {screening.match_found 
                        ? `${screening.matches.length} match(es) found` 
                        : 'No matches'}
                    </p>
                  </div>
                  <Badge className={getRiskLevelColor(screening.risk_level)}>
                    {screening.risk_level}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Match Details Dialog */}
      <Dialog open={!!selectedMatch} onOpenChange={() => setSelectedMatch(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sanctions Match Details</DialogTitle>
            <DialogDescription>
              Detailed information about the sanctions match
            </DialogDescription>
          </DialogHeader>
          {selectedMatch && (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold">Name:</p>
                <p className="text-sm">{selectedMatch.name}</p>
              </div>
              <div>
                <p className="text-sm font-semibold">Source:</p>
                <Badge>{selectedMatch.source}</Badge>
              </div>
              <div>
                <p className="text-sm font-semibold">Program/Regime:</p>
                <p className="text-sm">{selectedMatch.program || 'Not specified'}</p>
              </div>
              <div>
                <p className="text-sm font-semibold">Country:</p>
                <p className="text-sm">{selectedMatch.country || 'Not specified'}</p>
              </div>
              <div>
                <p className="text-sm font-semibold">Entity Type:</p>
                <p className="text-sm">{selectedMatch.entity_type || 'Not specified'}</p>
              </div>
              <div>
                <p className="text-sm font-semibold">Similarity Score:</p>
                <p className="text-sm">{Math.round(selectedMatch.similarity_score * 100)}%</p>
              </div>
              <div>
                <p className="text-sm font-semibold">Risk Level:</p>
                <Badge className={getRiskLevelColor(selectedMatch.risk_level)}>
                  {selectedMatch.risk_level.toUpperCase()}
                </Badge>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

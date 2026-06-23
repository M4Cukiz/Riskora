import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CrawlResult } from '@/types/database';
import { calculateDataSufficiency } from '@/services/intelligenceAgent';
import { gatherCompanyIntelligence } from '@/services/researchApiService';
import {
  Globe,
  Linkedin,
  Newspaper,
  Shield,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  RefreshCw,
  ExternalLink
} from 'lucide-react';

interface IntelligenceAgentProps {
  supplierName: string;
  website?: string;
  linkedinUrl?: string;
  onComplete: (results: CrawlResult[], isSufficient: boolean, missingAreas: string[]) => void;
  onUpdateSupplierInfo?: (info: { website?: string; linkedinUrl?: string }) => void;
}

const sourceIcons: Record<string, React.ReactNode> = {
  website: <Globe className="h-4 w-4" />,
  linkedin: <Linkedin className="h-4 w-4" />,
  news: <Newspaper className="h-4 w-4" />,
  threat_intel: <Shield className="h-4 w-4" />,
  manual: <Search className="h-4 w-4" />,
};

const sourceLabels: Record<string, string> = {
  website: 'Website',
  linkedin: 'LinkedIn',
  news: 'News',
  threat_intel: 'Threat Intel',
  questionnaire: 'Questionnaire',
  manual: 'Manual',
};

export function IntelligenceAgent({
  supplierName,
  website,
  linkedinUrl,
  onComplete,
  onUpdateSupplierInfo
}: IntelligenceAgentProps) {
  const [progress, setProgress] = useState(0);
  const [currentStage, setCurrentStage] = useState('Initializing...');
  const [results, setResults] = useState<CrawlResult[]>([]);
  const [isComplete, setIsComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discoveredInfo, setDiscoveredInfo] = useState<{ website?: string; linkedinUrl?: string }>({});

  const runCrawl = React.useCallback(async () => {
    setError(null);
    setProgress(0);
    setResults([]);
    setIsComplete(false);
    setCurrentStage('Initializing...');

    try {
      const intelligence = await gatherCompanyIntelligence(
        supplierName,
        website,
        linkedinUrl,
        (stage, progressValue) => {
          setCurrentStage(stage);
          setProgress(progressValue);
        }
      );

      setResults(intelligence.crawlResults);

      const newInfo = {
        website: intelligence.companyInfo.website,
        linkedinUrl: intelligence.companyInfo.linkedinUrl,
      };
      setDiscoveredInfo(newInfo);

      if (onUpdateSupplierInfo && (newInfo.website || newInfo.linkedinUrl)) {
        onUpdateSupplierInfo(newInfo);
      }

      setIsComplete(true);

      const sufficiency = calculateDataSufficiency(intelligence.crawlResults);
      setTimeout(() => {
        onComplete(intelligence.crawlResults, sufficiency.isSufficient, sufficiency.missingAreas);
      }, 800);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error during collection';
      setError(message);
      setCurrentStage('Error');
    }
  }, [supplierName, website, linkedinUrl, onComplete, onUpdateSupplierInfo]);

  useEffect(() => {
    runCrawl();
  }, [runCrawl]);

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Search className="h-5 w-5 text-primary" />
          OSINT Research Agent
        </CardTitle>
        <CardDescription>
          Real-time collection of public data on {supplierName} (Wikipedia, HIBP, company registries, website)
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Error state */}
        {error && (
          <div className="space-y-3">
            <div className="flex items-start gap-3 p-4 rounded-lg bg-destructive/10 text-destructive">
              <AlertCircle className="h-5 w-5 mt-0.5 shrink-0" />
              <div className="flex-1 space-y-1">
                <p className="text-sm font-medium">Collection failed</p>
                <p className="text-xs opacity-80">{error}</p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={runCrawl} className="gap-2">
              <RefreshCw className="h-4 w-4" />
              Retry
            </Button>
          </div>
        )}

        {/* Progress section */}
        {!error && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{currentStage}</span>
              <span className="text-sm font-medium">{Math.round(progress)}%</span>
            </div>
            <Progress value={progress} className="h-2" />
          </div>
        )}

        {/* Sources being searched */}
        {!error && (
        <div className="flex flex-wrap gap-2">
          {['website', 'linkedin', 'news', 'threat_intel'].map((source, index) => {
            const isActive = progress > (index * 25);
            const isDone = progress > ((index + 1) * 25);
            
            return (
              <Badge
                key={source}
                variant={isDone ? 'default' : isActive ? 'secondary' : 'outline'}
                className="gap-1.5"
              >
                {isDone ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : isActive ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : null}
                {sourceLabels[source]}
              </Badge>
            );
          })}
        </div>
        )}

        {/* Results preview */}
        {results.length > 0 && (
          <div className="space-y-3 pt-4 border-t">
            <h4 className="text-sm font-medium flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              Data collected ({results.length} items)
            </h4>
            
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {results.map((result, index) => (
                <div 
                  key={index}
                  className="flex items-start gap-3 p-3 rounded-lg bg-muted/50"
                >
                  <div className="p-2 rounded-md bg-background">
                    {sourceIcons[result.source] || <Globe className="h-4 w-4" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-medium">{result.title}</span>
                      <Badge variant="outline" className="text-xs">
                        {Math.round((result.confidenceScore || 0) * 100)}%
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {result.content}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Discovered Info */}
        {isComplete && (discoveredInfo.website || discoveredInfo.linkedinUrl) && (
          <div className="space-y-3 pt-4 border-t">
            <h4 className="text-sm font-medium flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              Automatically discovered information
            </h4>
            <div className="grid gap-2">
              {discoveredInfo.website && (
                <a 
                  href={discoveredInfo.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 p-2 rounded-md bg-muted/50 hover:bg-muted transition-colors"
                >
                  <Globe className="h-4 w-4 text-primary" />
                  <span className="text-sm flex-1 truncate">{discoveredInfo.website}</span>
                  <ExternalLink className="h-3 w-3 text-muted-foreground" />
                </a>
              )}
              {discoveredInfo.linkedinUrl && (
                <a 
                  href={discoveredInfo.linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 p-2 rounded-md bg-muted/50 hover:bg-muted transition-colors"
                >
                  <Linkedin className="h-4 w-4 text-[#0077B5]" />
                  <span className="text-sm flex-1 truncate">{discoveredInfo.linkedinUrl}</span>
                  <ExternalLink className="h-3 w-3 text-muted-foreground" />
                </a>
              )}
            </div>
          </div>
        )}

        {/* Completion message */}
        {isComplete && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-green-500/10 text-green-700 dark:text-green-400">
            <CheckCircle2 className="h-5 w-5" />
            <span className="text-sm font-medium">
              Research complete - Analysis in progress...
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

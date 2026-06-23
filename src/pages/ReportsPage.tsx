import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RiskHeatmap } from '@/components/reports/RiskHeatmap';
import { PortfolioAggregation } from '@/components/reports/PortfolioAggregation';
import { CompliancePosture } from '@/components/reports/CompliancePosture';
import { ScheduledReports } from '@/components/reports/ScheduledReports';
import { RemediationAnalytics } from '@/components/reports/RemediationAnalytics';
import { Flame, BarChart3, ShieldCheck, Clock, ClipboardCheck } from 'lucide-react';

export default function ReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') ?? 'heatmap';

  return (
    <MainLayout>
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reports &amp; Analytics</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Visualize risk exposure, regulatory compliance, and configure automatic sending.
          </p>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={tab => setSearchParams({ tab })}
          className="space-y-4"
        >
          <TabsList className="flex-wrap h-auto gap-1">
            <TabsTrigger value="heatmap" className="gap-1.5">
              <Flame className="h-4 w-4" />
              Risk heatmap
            </TabsTrigger>
            <TabsTrigger value="portfolio" className="gap-1.5">
              <BarChart3 className="h-4 w-4" />
              Portfolio aggregation
            </TabsTrigger>
            <TabsTrigger value="compliance" className="gap-1.5">
              <ShieldCheck className="h-4 w-4" />
              Compliance posture
            </TabsTrigger>
            <TabsTrigger value="remediation" className="gap-1.5">
              <ClipboardCheck className="h-4 w-4" />
              Remediation
            </TabsTrigger>
            <TabsTrigger value="scheduled" className="gap-1.5">
              <Clock className="h-4 w-4" />
              Scheduled reports
            </TabsTrigger>
          </TabsList>

          <TabsContent value="heatmap">
            <RiskHeatmap />
          </TabsContent>

          <TabsContent value="portfolio">
            <PortfolioAggregation />
          </TabsContent>

          <TabsContent value="compliance">
            <CompliancePosture />
          </TabsContent>

          <TabsContent value="remediation">
            <RemediationAnalytics />
          </TabsContent>

          <TabsContent value="scheduled">
            <ScheduledReports />
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}

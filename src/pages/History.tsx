import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAssessments } from '@/hooks/useAssessments';
import { Search, Filter, Download, Eye, Loader2, FileText, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';

const levelBadges = {
  very_high: { label: 'Very high', className: 'bg-risk-very-high text-white hover:bg-risk-very-high' },
  high: { label: 'High', className: 'bg-risk-high text-white hover:bg-risk-high' },
  medium: { label: 'Medium', className: 'bg-risk-medium text-white hover:bg-risk-medium' },
  low: { label: 'Low', className: 'bg-risk-low text-white hover:bg-risk-low' },
};

const statusBadges: Record<string, { label: string; className: string }> = {
  in_progress: { label: 'In progress', className: 'bg-blue-100 text-blue-700' },
  completed: { label: 'Completed', className: 'bg-muted text-muted-foreground' },
  pending_questionnaire: { label: 'Pending', className: 'bg-risk-medium/20 text-risk-medium' },
  approved: { label: 'Approved', className: 'bg-risk-low/20 text-risk-low' },
  rejected: { label: 'Rejected', className: 'bg-destructive/20 text-destructive' },
  escalated: { label: 'Escalated', className: 'bg-risk-high/20 text-risk-high' },
};

export default function History() {
  const navigate = useNavigate();
  const { assessments, isLoading, error } = useAssessments();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [levelFilter, setLevelFilter] = useState<string>('all');

  // Filter assessments based on search and filters
  const filteredAssessments = useMemo(() => {
    return assessments.filter((assessment) => {
      const supplier = assessment.supplier as any;
      const supplierName = supplier?.name || '';
      const clientName = supplier?.client?.name || '';
      
      // Search filter
      const matchesSearch = 
        supplierName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        clientName.toLowerCase().includes(searchQuery.toLowerCase());
      
      // Status filter
      const matchesStatus = statusFilter === 'all' || assessment.status === statusFilter;
      
      // Level filter
      const matchesLevel = levelFilter === 'all' || assessment.criticality_level === levelFilter;
      
      return matchesSearch && matchesStatus && matchesLevel;
    });
  }, [assessments, searchQuery, statusFilter, levelFilter]);

  // Export to CSV
  const handleExport = () => {
    const headers = ['Supplier', 'Client', 'Type', 'Risk level', 'Score', 'Status', 'Date'];
    const rows = filteredAssessments.map((assessment) => {
      const supplier = assessment.supplier as any;
      return [
        supplier?.name || 'N/A',
        supplier?.client?.name || 'N/A',
        supplier?.is_it_supplier ? 'IT' : 'Non-IT',
        assessment.criticality_level || 'N/A',
        assessment.overall_score?.toString() || 'N/A',
        statusBadges[assessment.status]?.label || assessment.status,
        assessment.created_at ? format(new Date(assessment.created_at), 'MM/dd/yyyy') : 'N/A',
      ];
    });
    
    const csvContent = [headers, ...rows]
      .map(row => row.map(cell => `"${cell}"`).join(','))
      .join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `assessment-history-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    link.click();
  };

  if (error) {
    return (
      <MainLayout>
        <div className="p-6 flex flex-col items-center justify-center min-h-[400px]">
          <AlertCircle className="h-12 w-12 text-destructive mb-4" />
          <h2 className="text-xl font-semibold mb-2">Loading error</h2>
          <p className="text-muted-foreground">Unable to load the assessment history.</p>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">History</h1>
            <p className="text-muted-foreground">
              View all your past assessments ({assessments.length} assessments)
            </p>
          </div>
          <Button variant="outline" className="gap-2" onClick={handleExport} disabled={filteredAssessments.length === 0}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search for a supplier or client..."
                  className="pl-10"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="in_progress">In progress</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="escalated">Escalated</SelectItem>
                </SelectContent>
              </Select>
              <Select value={levelFilter} onValueChange={setLevelFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Risk level" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All levels</SelectItem>
                  <SelectItem value="very_high">Very high</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Assessments ({filteredAssessments.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <span className="ml-2 text-muted-foreground">Loading assessments...</span>
              </div>
            ) : filteredAssessments.length === 0 ? (
              <div className="text-center py-12">
                <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">No assessment found</h3>
                <p className="text-muted-foreground mb-4">
                  {assessments.length === 0
                    ? "You haven't carried out a supplier assessment yet."
                    : "No assessment matches your search criteria."}
                </p>
                {assessments.length === 0 && (
                  <Button onClick={() => navigate('/clients')}>
                    Start an assessment
                  </Button>
                )}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Risk level</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAssessments.map((assessment) => {
                    const supplier = assessment.supplier as any;
                    const supplierName = supplier?.name || 'N/A';
                    const clientName = supplier?.client?.name || 'N/A';
                    const isIT = supplier?.is_it_supplier;
                    const criticalityLevel = assessment.criticality_level as keyof typeof levelBadges | null;
                    const status = assessment.status as string;
                    
                    return (
                      <TableRow key={assessment.id}>
                        <TableCell className="font-medium">{supplierName}</TableCell>
                        <TableCell className="text-muted-foreground">{clientName}</TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {isIT === true ? 'IT' : isIT === false ? 'Non-IT' : 'N/A'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {assessment.overall_score !== null && assessment.overall_score !== undefined ? (
                            <span className="font-semibold">{Math.round(assessment.overall_score)}/100</span>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {criticalityLevel && levelBadges[criticalityLevel] ? (
                            <Badge className={levelBadges[criticalityLevel].className}>
                              {levelBadges[criticalityLevel].label}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge 
                            variant="outline" 
                            className={statusBadges[status]?.className || ''}
                          >
                            {statusBadges[status]?.label || status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {assessment.created_at
                            ? format(new Date(assessment.created_at), 'dd MMM yyyy')
                            : 'N/A'}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={() => navigate(`/evaluate/${supplier?.id}`)}
                            disabled={!supplier?.id}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}

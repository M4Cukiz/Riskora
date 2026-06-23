import React from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { AdminLogsTab } from '@/components/admin/AdminLogsTab';

export default function ConsultantLogs() {
  return (
    <MainLayout>
      <div className="space-y-6 p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Activity Log</h1>
          <p className="text-muted-foreground text-sm mt-1">
            History of your actions on the Riskora platform.
          </p>
        </div>
        <AdminLogsTab />
      </div>
    </MainLayout>
  );
}

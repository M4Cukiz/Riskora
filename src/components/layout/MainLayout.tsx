import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from './Sidebar';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Moon, Sun, Search } from 'lucide-react';
import { useTheme } from 'next-themes';
import { AnnouncementBanner } from './AnnouncementBanner';
import { NotificationsDropdown } from '@/components/layout/NotificationsDropdown';
import { CommandPalette } from '@/components/CommandPalette';

const pathLabels: Record<string, string> = {
  dashboard: 'Dashboard',
  clients: 'Clients',
  suppliers: 'Suppliers',
  evaluate: 'Assessment',
  history: 'History',
  profile: 'Profile',
  support: 'Support',
  documentation: 'Documentation',
  logs: "Activity Log",
  reports: 'Reports & Analytics',
  'risk-register': 'Risk Register',
  monitoring: 'Continuous Monitoring',
  admin: 'Administration',
};

const adminSectionLabels: Record<string, string> = {
  requests: 'Client Requests',
  users: 'Users',
  clients: 'Clients',
  suppliers: 'Suppliers',
  assessments: 'Assessments',
  tickets: 'Tickets',
  logs: "Activity Log",
  announcements: 'Announcements',
  settings: 'Settings',
  portfolio: 'Global Portfolio',
  deduplication: 'Deduplication',
  webhookkeys: 'Webhook Keys',
};

function usePageSection() {
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);
  const first = segments[0];
  const second = segments[1];
  if (first === 'admin' && second && adminSectionLabels[second]) {
    return adminSectionLabels[second];
  }
  return pathLabels[first] ?? 'Riskora';
}

interface MainLayoutProps {
  children: React.ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  const { theme, setTheme } = useTheme();
  const pageSection = usePageSection();
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setPaletteOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />
        <main className="flex-1 flex flex-col pl-4 md:pl-6 lg:pl-8 min-w-0">
          <header className="h-14 border-b border-border/60 flex items-center justify-between px-4 bg-background/95 backdrop-blur-sm sticky top-0 z-10 shadow-[0_1px_3px_0_hsl(0_0%_0%/0.04)]">
            <div className="flex items-center gap-2.5">
              <SidebarTrigger className="-ml-1 h-8 w-8" />
              <Separator orientation="vertical" className="h-4 opacity-50" />
              <span className="text-sm font-semibold text-foreground/75 tracking-wide hidden sm:block select-none">
                {pageSection}
              </span>
            </div>
            <div className="flex items-center gap-0.5">
              <Button
                variant="ghost"
                size="sm"
                className="hidden md:flex items-center gap-2 h-8 px-3 text-muted-foreground hover:text-foreground"
                onClick={() => setPaletteOpen(true)}
                aria-label="Global Search"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="text-xs">Search</span>
                <kbd className="ml-1 text-[10px] font-mono bg-muted border border-border rounded px-1">Ctrl K</kbd>
              </Button>
              <NotificationsDropdown />
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 relative"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                aria-label="Toggle Theme"
              >
                <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
              </Button>
            </div>
          </header>
          <AnnouncementBanner />
          <div className="flex-1 overflow-auto scrollbar-thin">
            {children}
          </div>
        </main>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </SidebarProvider>
  );
}

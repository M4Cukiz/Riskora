import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  useSidebar,
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import {
  Home,
  History,
  Settings,
  LogOut,
  Building2,
  Users,
  LayoutDashboard,
  Truck,
  ClipboardCheck,
  HelpCircle,
  Activity,
  Megaphone,
  FileBarChart,
  ShieldAlert,
  Radio,
  Copy,
  Globe,
  KeyRound,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { useClients } from '@/hooks/useClients';
import { usePendingRequestsCount } from '@/hooks/usePendingRequestsCount';
import { useOverdueRemediationsCount } from '@/hooks/useRemediation';
import { cn } from '@/lib/utils';

export function AppSidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { signOut, user, role } = useAuth();
  const { state } = useSidebar();
  const { clients } = useClients();
  const collapsed = state === 'collapsed';
  const pendingRequestsCount = usePendingRequestsCount();
  const overdueRemediations = useOverdueRemediationsCount();

  const adminItems = [
    { icon: LayoutDashboard, label: "Overview", path: '/admin' },
    { icon: Building2, label: 'Client Requests', path: '/admin/requests' },
    { icon: Users, label: 'Users', path: '/admin/users' },
    { icon: Building2, label: 'Clients', path: '/admin/clients' },
    { icon: Truck, label: 'Suppliers', path: '/admin/suppliers' },
    { icon: ClipboardCheck, label: 'Assessments', path: '/admin/assessments' },
    { icon: HelpCircle, label: 'Tickets', path: '/admin/tickets' },
    { icon: Activity, label: "Activity Log", path: '/admin/logs' },
    { icon: Globe, label: 'Global Portfolio', path: '/admin/portfolio' },
    { icon: Copy, label: 'Deduplication', path: '/admin/deduplication' },
    { icon: KeyRound, label: 'Webhook Keys', path: '/admin/webhookkeys' },
    { icon: Megaphone, label: 'Announcements', path: '/admin/announcements' },
    { icon: Settings, label: 'Settings', path: '/admin/settings' },
  ];

  const consultantItems = [
    { icon: Home, label: 'Dashboard', path: '/dashboard' },
    { icon: Building2, label: 'My Clients', path: '/clients' },
    { icon: Truck, label: 'Suppliers', path: '/suppliers' },
    { icon: Radio, label: 'Continuous Monitoring', path: '/monitoring' },
    { icon: History, label: 'History', path: '/history' },
    { icon: Activity, label: "Activity Log", path: '/logs' },
    { icon: FileBarChart, label: 'Reports', path: '/reports' },
    { icon: ShieldAlert, label: 'Risk Register', path: '/risk-register' },
    { icon: ClipboardCheck, label: 'Remediation Plan', path: '/remediations' },
    { icon: HelpCircle, label: 'Support', path: '/support' },
  ];

  const clientItems = [
    { icon: Home, label: 'Dashboard', path: '/dashboard' },
    { icon: Truck, label: 'My Suppliers', path: '/suppliers' },
    { icon: Radio, label: 'Continuous Monitoring', path: '/monitoring' },
    { icon: FileBarChart, label: 'My Reports', path: '/my-reports' },
  ];

  const isAdminPath = (path: string) => {
    if (path === '/admin') return location.pathname === '/admin';
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };

  const userInitial = user?.email?.[0]?.toUpperCase() ?? 'U';
  const roleLabel = role === 'admin' ? 'Admin' : role === 'client' ? 'Client' : 'Consultant';

  return (
    <Sidebar className={cn(collapsed ? 'w-16' : 'w-64')} collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border px-4 py-3">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="Riskora"
            className="h-8 w-8 object-contain shrink-0"
          />
          {!collapsed && (
            <div className="flex flex-col leading-tight">
              <span className="font-semibold text-sm tracking-tight">
                <span className="text-[#1a5276]">Risk</span>
                <span className="text-[#48c9b0]">ora</span>
              </span>
              <span className="text-[10px] text-muted-foreground tracking-widest uppercase">
                TPRM
              </span>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent>
        {role === 'admin' && (
          <SidebarGroup>
            <SidebarGroupLabel>Administration</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {adminItems.map((item) => {
                  const isRequests = item.path === '/admin/requests';
                  const showBadge = isRequests && pendingRequestsCount > 0;
                  return (
                    <SidebarMenuItem key={item.path}>
                      <SidebarMenuButton
                        onClick={() => navigate(item.path)}
                        isActive={isAdminPath(item.path)}
                        tooltip={item.label}
                      >
                        <item.icon className="h-4 w-4 shrink-0" />
                        {!collapsed && (
                          <span className="flex-1 flex items-center justify-between gap-2">
                            {item.label}
                            {showBadge && (
                              <Badge className="h-5 min-w-5 px-1.5 text-[10px] font-bold bg-red-500 text-white border-0 rounded-full">
                                {pendingRequestsCount}
                              </Badge>
                            )}
                          </span>
                        )}
                        {collapsed && showBadge && (
                          <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-red-500" />
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {role === 'consultant' && (
          <SidebarGroup>
            <SidebarGroupLabel>Navigation</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {consultantItems.map((item) => {
                  const isRemediations = item.path === '/remediations';
                  const showBadge = isRemediations && overdueRemediations > 0;
                  return (
                    <SidebarMenuItem key={item.path}>
                      <SidebarMenuButton
                        onClick={() => navigate(item.path)}
                        isActive={
                          location.pathname === item.path ||
                          location.pathname.startsWith(item.path + '/')
                        }
                        tooltip={item.label}
                      >
                        <item.icon className="h-4 w-4 shrink-0" />
                        {!collapsed && (
                          <span className="flex-1 flex items-center justify-between gap-2">
                            {item.label}
                            {showBadge && (
                              <Badge className="h-5 min-w-5 px-1.5 text-[10px] font-bold bg-orange-500 text-white border-0 rounded-full">
                                {overdueRemediations}
                              </Badge>
                            )}
                          </span>
                        )}
                        {collapsed && showBadge && (
                          <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-orange-500" />
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {role === 'client' && (
          <SidebarGroup>
            <SidebarGroupLabel>My Space</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {clientItems.map((item) => (
                  <SidebarMenuItem key={item.path}>
                    <SidebarMenuButton
                      onClick={() => navigate(item.path)}
                      isActive={
                        location.pathname === item.path ||
                        location.pathname.startsWith(item.path + '/')
                      }
                      tooltip={item.label}
                    >
                      <item.icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span>{item.label}</span>}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {role === 'consultant' && !collapsed && clients.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel>Recent Clients</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {clients.slice(0, 4).map((client) => (
                  <SidebarMenuItem key={client.id}>
                    <SidebarMenuButton
                      onClick={() => navigate(`/clients/${client.id}`)}
                      isActive={location.pathname === `/clients/${client.id}`}
                    >
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="truncate flex-1 text-sm">{client.name}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      {/* Footer — click avatar/name area to go to profile */}
      <SidebarFooter className="border-t border-sidebar-border p-3">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={() => navigate('/profile')}
              title="My Profile"
              className="h-8 w-8 rounded-full bg-primary/15 flex items-center justify-center text-xs font-bold text-primary hover:bg-primary/25 transition-colors select-none"
            >
              {userInitial}
            </button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
              onClick={signOut}
              title="Sign Out"
              type="button"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          user && (
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => navigate('/profile')}
                title="My Profile"
                className="h-8 w-8 rounded-full bg-primary/15 flex items-center justify-center text-xs font-bold text-primary shrink-0 hover:bg-primary/25 transition-colors select-none"
              >
                {userInitial}
              </button>
              <button
                onClick={() => navigate('/profile')}
                className="flex-1 min-w-0 text-left"
              >
                <p className="text-xs font-medium truncate leading-tight text-foreground">
                  {user.email}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{roleLabel}</p>
              </button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                onClick={signOut}
                title="Sign Out"
              >
                <LogOut className="h-3.5 w-3.5" />
              </Button>
            </div>
          )
        )}
      </SidebarFooter>
    </Sidebar>
  );
}

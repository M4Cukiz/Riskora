import React from 'react';
import {
    LayoutDashboard,
    Users,
    Building2,
    Truck,
    ClipboardCheck,
    Settings,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type AdminTab = 'overview' | 'users' | 'clients' | 'suppliers' | 'assessments' | 'settings';

interface AdminTabNavProps {
    activeTab: AdminTab;
    onTabChange: (tab: AdminTab) => void;
}

const navItems: { id: AdminTab; label: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'clients', label: 'Clients', icon: Building2 },
    { id: 'suppliers', label: 'Suppliers', icon: Truck },
    { id: 'assessments', label: 'Assessments', icon: ClipboardCheck },
    { id: 'settings', label: 'Settings', icon: Settings },
];

export function AdminTabNav({ activeTab, onTabChange }: AdminTabNavProps) {
    return (
        <div className="flex flex-wrap gap-1 border-b border-border pb-1 mb-6">
            {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                    <button
                        key={item.id}
                        onClick={() => onTabChange(item.id)}
                        className={cn(
                            'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200',
                            isActive
                                ? 'bg-primary text-primary-foreground shadow-sm'
                                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                        )}
                    >
                        <Icon className="h-4 w-4" />
                        <span className="hidden sm:inline">{item.label}</span>
                    </button>
                );
            })}
        </div>
    );
}

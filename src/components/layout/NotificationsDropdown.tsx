import React from 'react';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useNotifications } from '@/hooks/useNotifications';

function timeAgo(dateString: string) {
  const diffMs = Date.now() - new Date(dateString).getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 60) return `${diffMins} min ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours} h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} d ago`;
}

export function NotificationsDropdown() {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative group hover:bg-slate-100 rounded-full h-10 w-10">
          <Bell className="h-5 w-5 text-slate-500 group-hover:text-slate-700 transition-colors" />
          {unreadCount > 0 && (
            <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white animate-pulse" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 shadow-xl rounded-xl border-slate-200 p-0 overflow-hidden">
        <DropdownMenuLabel className="flex items-center justify-between p-4 bg-slate-50 border-b border-slate-100">
          <span className="font-bold text-slate-900 border-none shrink-0 w-auto">Notifications</span>
          {unreadCount > 0 && (
             <Button variant="ghost" size="sm" onClick={markAllAsRead} className="h-auto p-0 text-xs text-primary hover:text-primary font-medium bg-transparent hover:bg-transparent -mr-2">
              Mark all read
            </Button>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="m-0 bg-slate-100" />
        <div className="max-h-[350px] overflow-y-auto w-full p-0">
          {notifications.length === 0 ? (
            <div className="py-12 text-center flex flex-col items-center">
              <div className="h-12 w-12 rounded-full bg-slate-100 flex justify-center items-center mb-3">
                <Bell className="h-5 w-5 text-slate-400" />
              </div>
              <p className="text-sm font-medium text-slate-900">All caught up</p>
              <p className="text-xs text-muted-foreground mt-1">No new notifications.</p>
            </div>
          ) : (
            notifications.map((notification) => (
              <DropdownMenuItem 
                key={notification.id} 
                className={`flex flex-col items-start gap-1 p-4 cursor-default border-b border-slate-50 last:border-0 rounded-none w-full ${!notification.is_read ? 'bg-blue-50/40 hover:bg-blue-50/60' : 'hover:bg-slate-50'}`}
                onClick={(e) => {
                  e.preventDefault();
                  if (!notification.is_read) markAsRead(notification.id);
                }}
              >
                <div className="flex items-start justify-between w-full">
                  <span className={`text-sm tracking-tight ${!notification.is_read ? 'text-slate-900 font-semibold' : 'text-slate-700 font-medium'}`}>
                    {notification.title}
                  </span>
                  {!notification.is_read && <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0 mt-1" />}
                </div>
                <p className={`text-sm leading-snug mt-1 ${!notification.is_read ? 'text-slate-600' : 'text-slate-500'} line-clamp-2`}>
                  {notification.message}
                </p>
                <span className="text-[11px] font-medium text-slate-400 mt-2">
                  {timeAgo(notification.created_at)}
                </span>
              </DropdownMenuItem>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

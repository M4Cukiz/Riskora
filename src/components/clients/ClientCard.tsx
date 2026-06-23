import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Client } from '@/types/database';
import { MapPin, Users, MoreVertical, ChevronRight, Briefcase } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface ClientCardProps {
  client: Client;
  supplierCount?: number;
  onSelect: (client: Client) => void;
  onEdit?: (client: Client) => void;
  onDelete?: (client: Client) => void;
}

const sizeLabels: Record<string, string> = {
  startup: 'Startup',
  pme: 'SME',
  eti: 'Mid-sized company',
  grande_entreprise: 'Large enterprise',
};

const scenarioLabels: Record<string, { label: string; color: string }> = {
  full_managed: { label: 'Managed', color: 'bg-primary/10 text-primary border-primary/20' },
  assisted: { label: 'Assisted', color: 'bg-secondary text-secondary-foreground border-border' },
};

export function ClientCard({
  client,
  supplierCount = 0,
  onSelect,
  onEdit,
  onDelete,
}: ClientCardProps) {
  const scenario = client.service_scenario
    ? scenarioLabels[client.service_scenario] ?? scenarioLabels.assisted
    : null;

  return (
    <Card
      className="group relative overflow-hidden border border-border/60 hover:border-primary/30 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 cursor-pointer bg-card"
      onClick={() => onSelect(client)}
    >
      <CardContent className="p-5 space-y-4">
        {/* Header row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            {/* Avatar with initial */}
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center shrink-0 border border-primary/10">
              <span className="text-base font-bold text-primary">
                {client.name.charAt(0).toUpperCase()}
              </span>
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-sm truncate leading-tight group-hover:text-primary transition-colors">
                {client.name}
              </p>
              {client.industry && (
                <p className="text-[11px] text-muted-foreground truncate mt-0.5 flex items-center gap-1">
                  <Briefcase className="h-2.5 w-2.5 shrink-0" />
                  {client.industry}
                </p>
              )}
            </div>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity hover:bg-muted"
              >
                <MoreVertical className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit?.(client);
                }}
              >
                Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete?.(client);
                }}
              >
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Badges */}
        <div className="flex flex-wrap gap-1.5">
          {client.size && (
            <Badge variant="secondary" className="text-[10px] gap-1 px-2 py-0.5 font-medium">
              <Users className="h-2.5 w-2.5" />
              {sizeLabels[client.size]}
            </Badge>
          )}
          <Badge variant="outline" className="text-[10px] gap-1 px-2 py-0.5 font-medium">
            <MapPin className="h-2.5 w-2.5" />
            {client.country}
          </Badge>
          {scenario && (
            <Badge
              variant="outline"
              className={`text-[10px] px-2 py-0.5 font-medium border ${scenario.color}`}
            >
              {scenario.label}
            </Badge>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-3 border-t border-border/50">
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">{supplierCount}</span>{' '}
            supplier{supplierCount !== 1 ? 's' : ''}
          </p>
          <span className="flex items-center gap-1 text-xs text-primary opacity-0 group-hover:opacity-100 transition-opacity font-medium">
            View details
            <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

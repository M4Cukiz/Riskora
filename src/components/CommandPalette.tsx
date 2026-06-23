import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from 'integrations/supabase/client';
import { Search, Building2, Truck, ClipboardCheck, X, ArrowRight } from 'lucide-react';

interface SearchResult {
  id: string;
  label: string;
  sublabel?: string;
  href: string;
  type: 'client' | 'supplier' | 'assessment';
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

const TYPE_META = {
  client:     { icon: Building2,    color: 'text-blue-500',    bg: 'bg-blue-500/10',    label: 'Client' },
  supplier:   { icon: Truck,        color: 'text-emerald-500', bg: 'bg-emerald-500/10', label: 'Supplier' },
  assessment: { icon: ClipboardCheck, color: 'text-violet-500', bg: 'bg-violet-500/10', label: 'Assessment' },
};

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Focus input when opened
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery('');
      setResults([]);
      setSelected(0);
    }
  }, [open]);

  const search = useCallback(async (q: string) => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const pattern = `%${q}%`;

      const [clientsRes, suppliersRes, assessmentsRes] = await Promise.all([
        supabase
          .from('clients')
          .select('id, name, contact_email')
          .ilike('name', pattern)
          .limit(5),
        supabase
          .from('suppliers')
          .select('id, name, contact_email, client_id')
          .ilike('name', pattern)
          .limit(5),
        supabase
          .from('tprm_evaluations')
          .select('id, supplier_id, status, overall_score, created_at')
          .or(`status.ilike.${pattern}`)
          .limit(5),
      ]);

      const clientResults: SearchResult[] = (clientsRes.data ?? []).map(c => ({
        id: c.id,
        label: c.name,
        sublabel: c.contact_email ?? undefined,
        href: `/clients/${c.id}`,
        type: 'client',
      }));

      const supplierResults: SearchResult[] = (suppliersRes.data ?? []).map(s => ({
        id: s.id,
        label: s.name,
        sublabel: s.contact_email ?? undefined,
        href: `/suppliers/${s.id}`,
        type: 'supplier',
      }));

      const assessmentResults: SearchResult[] = (assessmentsRes.data ?? []).map(e => ({
        id: e.id,
        label: `Assessment — ${e.status}`,
        sublabel: e.overall_score != null ? `Score: ${Math.round(e.overall_score)}` : undefined,
        href: `/evaluate/${e.supplier_id}`,
        type: 'assessment',
      }));

      setResults([...clientResults, ...supplierResults, ...assessmentResults]);
      setSelected(0);
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounced search on query change
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(query), 200);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, search]);

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { onClose(); return; }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelected(s => Math.min(s + 1, results.length - 1));
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelected(s => Math.max(s - 1, 0));
    }
    if (e.key === 'Enter' && results[selected]) {
      navigate(results[selected].href);
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] px-4"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />

      {/* Panel */}
      <div
        className="relative w-full max-w-lg bg-background border border-border rounded-xl shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search clients, suppliers, assessments…"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {loading && (
            <span className="h-4 w-4 rounded-full border-2 border-primary border-t-transparent animate-spin shrink-0" />
          )}
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        {results.length > 0 && (
          <ul className="max-h-72 overflow-y-auto py-1">
            {results.map((r, i) => {
              const meta = TYPE_META[r.type];
              const Icon = meta.icon;
              return (
                <li key={r.id}>
                  <button
                    className={[
                      'w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors',
                      i === selected ? 'bg-muted' : 'hover:bg-muted/50',
                    ].join(' ')}
                    onClick={() => { navigate(r.href); onClose(); }}
                    onMouseEnter={() => setSelected(i)}
                  >
                    <span className={`inline-flex h-7 w-7 items-center justify-center rounded-md shrink-0 ${meta.bg}`}>
                      <Icon className={`h-4 w-4 ${meta.color}`} />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium truncate">{r.label}</span>
                      {r.sublabel && (
                        <span className="block text-xs text-muted-foreground truncate">{r.sublabel}</span>
                      )}
                    </span>
                    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${meta.bg} ${meta.color}`}>
                      {meta.label}
                    </span>
                    {i === selected && <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {/* Empty state */}
        {!loading && query.trim().length >= 2 && results.length === 0 && (
          <div className="py-10 text-center text-sm text-muted-foreground">
            No results for "{query}"
          </div>
        )}

        {/* Hint bar */}
        <div className="flex items-center gap-4 px-4 py-2 border-t border-border text-[10px] text-muted-foreground bg-muted/30">
          <span><kbd className="font-mono bg-muted border border-border rounded px-1">↑↓</kbd> Navigate</span>
          <span><kbd className="font-mono bg-muted border border-border rounded px-1">↵</kbd> Open</span>
          <span><kbd className="font-mono bg-muted border border-border rounded px-1">Esc</kbd> Close</span>
        </div>
      </div>
    </div>
  );
}

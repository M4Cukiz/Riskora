import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { supabase } from 'integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Search, Shield, ChevronLeft, LayoutDashboard, UserCircle2 } from 'lucide-react';
import { SEO } from '@/components/SEO';

export default function RequestTracking() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') || '';

  const [token, setToken] = useState(initialToken);
  const [loading, setLoading] = useState(false);
  const [requestData, setRequestData] = useState<any>(null);
  const [error, setError] = useState('');

  const checkStatus = async (tokenToUse: string) => {
    const trimmedToken = tokenToUse.trim();
    if (!trimmedToken) return;

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidPattern.test(trimmedToken)) {
      setError('Invalid token format. Check your tracking number.');
      setRequestData(null);
      return;
    }

    setLoading(true);
    setError('');
    setRequestData(null);

    try {
      const { data, error: dbError } = await supabase.rpc('get_client_request_tracking', {
        p_tracking_token: trimmedToken, // passed as text; function casts to uuid internally
      });

      if (dbError) throw dbError;

      const request = Array.isArray(data) ? data[0] : data;
      if (!request) {
        setError('No request found with this tracking number.');
      } else {
        setRequestData(request);
      }
    } catch (err: any) {
      console.error(err);
      setError('Error during search. Please try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialToken) {
      checkStatus(initialToken);
    }
  }, [initialToken]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    checkStatus(token);
  };

  const getStatusDisplay = (status: string) => {
    switch (status) {
      case 'pending': return { label: 'Received, pending processing', color: 'bg-yellow-100 text-yellow-800 border-yellow-200' };
      case 'under_review': return { label: 'Under review', color: 'bg-blue-100 text-blue-800 border-blue-200' };
      case 'approved': return { label: 'Approved', color: 'bg-green-100 text-green-800 border-green-200' };
      case 'rejected': return { label: 'Rejected', color: 'bg-red-100 text-red-800 border-red-200' };
      default: return { label: 'Unknown', color: 'bg-slate-100 text-slate-800 border-slate-200' };
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <SEO title="Request Tracking" description="Track the status of your Riskora access request in real time using your tracking number." url="https://riskora.dna-trust.com/tracking" noIndex={true} />
      <header className="bg-white border-b border-slate-200 py-4 px-6 sticky top-0 z-10 backdrop-blur-sm bg-white/80">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <Link to="/presentation" className="flex items-center gap-2">
            <Shield className="h-8 w-8 text-primary" />
            <span className="text-2xl font-bold text-slate-900 tracking-tight">Riskora</span>
          </Link>
          <Link to="/auth">
            <Button variant="ghost" size="sm">Log in</Button>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-none shadow-xl rounded-xl overflow-hidden">
          <div className="h-2 bg-primary w-full" />
          <CardHeader>
            <CardTitle className="text-2xl">Request Tracking</CardTitle>
            <CardDescription>
              Enter your tracking number (UUID token) to check the progress of your registration.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="flex gap-2">
              <Input
                placeholder="Ex: 123e4567-e89b-12d3..."
                value={token}
                onChange={e => setToken(e.target.value)}
                className="font-mono text-sm"
              />
              <Button type="submit" disabled={loading || !token.trim()}>
                <Search className="h-4 w-4" />
              </Button>
            </form>

            <div className="mt-8 min-h-[150px]">
              {loading && <div className="text-center text-muted-foreground">Searching...</div>}

              {error && <div className="p-4 bg-red-50 text-red-600 rounded-md text-sm border border-red-100">{error}</div>}

              {requestData && (
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="p-4 rounded-lg border bg-white shadow-sm space-y-3">
                    <div>
                      <h3 className="text-sm text-muted-foreground">Organization</h3>
                      <p className="font-medium text-lg">{requestData.organization_name}</p>
                    </div>

                    <div>
                      <h3 className="text-sm text-muted-foreground mb-1">Current status</h3>
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusDisplay(requestData.status).color}`}>
                        {getStatusDisplay(requestData.status).label}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-4 pt-2 border-t mt-2">
                      <div>
                        <h3 className="text-xs text-muted-foreground">Request date</h3>
                        <p className="text-sm">{new Date(requestData.created_at).toLocaleDateString('en-US')}</p>
                      </div>
                      <div>
                        <h3 className="text-xs text-muted-foreground">Plan</h3>
                        <p className="text-sm capitalize">{requestData.selected_tier || 'Not defined'}</p>
                      </div>
                    </div>
                  </div>

                  {requestData.status === 'approved' && (
                    <div className="p-4 bg-green-50 border border-green-200 rounded-lg text-green-800 text-sm flex flex-col gap-3 items-center text-center">
                      <p>Your account has been created successfully! A login link has been sent to the email address provided.</p>
                      {requestData.consultant_name && (
                        <p className="flex items-center gap-2 text-green-700 font-medium">
                          <UserCircle2 className="h-4 w-4" />
                          Your consultant: {requestData.consultant_name}
                        </p>
                      )}
                      <Link to="/auth">
                        <Button size="sm" className="w-fit" variant="secondary"><LayoutDashboard className="h-4 w-4 mr-2" /> Go to login</Button>
                      </Link>
                    </div>
                  )}

                  {requestData.status === 'rejected' && (
                    <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-800 text-sm flex flex-col gap-3 items-center text-center">
                      <p>Your request was not approved. If you believe this is an error, please feel free to contact us.</p>
                      <Link to="/support">
                        <Button size="sm" className="w-fit" variant="secondary">Contact support</Button>
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-8 pt-4 border-t flex justify-center">
              <Link to="/portal">
                <Button variant="ghost" size="sm" className="text-muted-foreground">
                  <ChevronLeft className="h-4 w-4 mr-1" /> Back to portal
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

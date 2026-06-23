import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/layout/Sidebar';
import {
    HelpCircle,
    Send,
    MessageSquare,
    Mail,
    Phone,
    Clock,
    CheckCircle2,
    Loader2,
    AlertTriangle,
    Bug,
    Lightbulb,
    ShieldQuestion,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from 'integrations/supabase/client';
import { ActivityLog } from '@/services/activityLogger';
import { SEO } from '@/components/SEO';

const faqItems = [
    {
        question: "How do I add a new supplier?",
        answer: "Go to a client's page, then click the \"Add Supplier\" button. Fill in the required information and the intelligence agent will automatically collect the available data."
    },
    {
        question: "How does the criticality calculation work?",
        answer: "The criticality score is calculated automatically based on questionnaire responses, data collected by the intelligence agent, and the weightings configured for each assessment domain."
    },
    {
        question: "How do I export an assessment report?",
        answer: "Once the assessment is complete, go to the supplier's page and click \"Generate PDF Report\". The report will include all assessment results, scores, and recommendations."
    },
    {
        question: "I can't log in, what should I do?",
        answer: "Check that you're using the correct email address. If the problem persists, contact your administrator to verify that your account is active and a role has been assigned to you."
    },
    {
        question: "How do I change my password?",
        answer: "Go to your Profile page from the sidebar menu. You'll find the option to change your password and personal information there."
    },
];

const categoryOptions = [
    { value: 'bug', label: 'Bug / Error', icon: Bug },
    { value: 'feature', label: 'Feature Suggestion', icon: Lightbulb },
    { value: 'access', label: 'Access Issue', icon: ShieldQuestion },
    { value: 'question', label: 'General Question', icon: HelpCircle },
    { value: 'other', label: 'Other', icon: MessageSquare },
];

const priorityOptions = [
    { value: 'low', label: 'Low', color: 'bg-green-100 text-green-800' },
    { value: 'medium', label: 'Medium', color: 'bg-yellow-100 text-yellow-800' },
    { value: 'high', label: 'High', color: 'bg-orange-100 text-orange-800' },
    { value: 'critical', label: 'Critical', color: 'bg-red-100 text-red-800' },
];

export default function Support() {
    const { user } = useAuth();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const [subject, setSubject] = useState('');
    const [category, setCategory] = useState('');
    const [priority, setPriority] = useState('medium');
    const [description, setDescription] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);

        try {
            const { error } = await supabase
                .from('support_tickets')
                .insert({
                    user_id: user?.id ?? null,
                    user_email: user?.email ?? null,
                    subject,
                    category,
                    priority,
                    description,
                    status: 'open',
                });

            if (error) throw error;

            setSubmitted(true);
            toast.success('Ticket sent successfully', {
                description: 'Our team will respond as soon as possible.',
            });
            ActivityLog.ticketCreated(subject, subject);
        } catch (err: any) {
            console.error('Error submitting ticket:', err);
            toast.error('Error sending ticket', {
                description: err.message || 'Please try again.',
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const resetForm = () => {
        setSubject('');
        setCategory('');
        setPriority('medium');
        setDescription('');
        setSubmitted(false);
    };

    const content = (
        <div className="flex-1 overflow-auto">
            <div className="max-w-6xl mx-auto p-6 space-y-8">
                {/* Header */}
                <div>
                    <h1 className="text-3xl font-bold flex items-center gap-3">
                        <HelpCircle className="h-8 w-8 text-primary" />
                        Support & Help
                    </h1>
                    <p className="text-muted-foreground mt-2">
                        Need help? Check our FAQ or send us a support ticket.
                    </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* Left column - Ticket form */}
                    <div className="lg:col-span-2 space-y-6">
                        <Card className="shadow-lg">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Send className="h-5 w-5 text-primary" />
                                    Send a Ticket
                                </CardTitle>
                                <CardDescription>
                                    Describe your issue and our team will get back to you quickly.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                {submitted ? (
                                    <div className="text-center py-10 space-y-4">
                                        <div className="mx-auto w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
                                            <CheckCircle2 className="h-8 w-8 text-green-600" />
                                        </div>
                                        <h3 className="text-xl font-semibold">Ticket sent!</h3>
                                        <p className="text-muted-foreground max-w-md mx-auto">
                                            Your request has been recorded. Our support team will
                                            contact you at <strong>{user?.email}</strong> as soon as
                                            possible.
                                        </p>
                                        <Button onClick={resetForm} variant="outline" className="mt-4">
                                            Send Another Ticket
                                        </Button>
                                    </div>
                                ) : (
                                    <form onSubmit={handleSubmit} className="space-y-5">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label htmlFor="category">Category</Label>
                                                <Select value={category} onValueChange={setCategory} required>
                                                    <SelectTrigger id="category">
                                                        <SelectValue placeholder="Select a category" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {categoryOptions.map((opt) => (
                                                            <SelectItem key={opt.value} value={opt.value}>
                                                                <div className="flex items-center gap-2">
                                                                    <opt.icon className="h-4 w-4" />
                                                                    {opt.label}
                                                                </div>
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="priority">Priority</Label>
                                                <Select value={priority} onValueChange={setPriority}>
                                                    <SelectTrigger id="priority">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {priorityOptions.map((opt) => (
                                                            <SelectItem key={opt.value} value={opt.value}>
                                                                <div className="flex items-center gap-2">
                                                                    <Badge variant="secondary" className={opt.color}>
                                                                        {opt.label}
                                                                    </Badge>
                                                                </div>
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="subject">Subject</Label>
                                            <Input
                                                id="subject"
                                                value={subject}
                                                onChange={(e) => setSubject(e.target.value)}
                                                placeholder="Summarize your issue in one sentence..."
                                                required
                                            />
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="description">Description</Label>
                                            <Textarea
                                                id="description"
                                                value={description}
                                                onChange={(e) => setDescription(e.target.value)}
                                                placeholder="Describe your issue in detail. Include steps to reproduce the issue if applicable..."
                                                rows={6}
                                                required
                                            />
                                        </div>

                                        <div className="flex items-center justify-between pt-2">
                                            <p className="text-xs text-muted-foreground">
                                                Logged in as {user?.email}
                                            </p>
                                            <Button type="submit" disabled={isSubmitting || !category}>
                                                {isSubmitting ? (
                                                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                                ) : (
                                                    <Send className="h-4 w-4 mr-2" />
                                                )}
                                                Send Ticket
                                            </Button>
                                        </div>
                                    </form>
                                )}
                            </CardContent>
                        </Card>

                        {/* FAQ Section */}
                        <Card className="shadow-lg">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <MessageSquare className="h-5 w-5 text-primary" />
                                    Frequently Asked Questions
                                </CardTitle>
                                <CardDescription>
                                    Find answers to the most common questions.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <Accordion type="single" collapsible className="w-full">
                                    {faqItems.map((item, index) => (
                                        <AccordionItem key={index} value={`faq-${index}`}>
                                            <AccordionTrigger className="text-left">
                                                {item.question}
                                            </AccordionTrigger>
                                            <AccordionContent className="text-muted-foreground">
                                                {item.answer}
                                            </AccordionContent>
                                        </AccordionItem>
                                    ))}
                                </Accordion>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Right column - Contact info */}
                    <div className="space-y-6">
                        <Card className="shadow-lg">
                            <CardHeader>
                                <CardTitle className="text-lg">Contact Us</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex items-start gap-3">
                                    <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                                        <Mail className="h-4 w-4 text-primary" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium">Email</p>
                                        <p className="text-sm text-muted-foreground">support@riskora.com</p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                                        <Phone className="h-4 w-4 text-primary" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium">Phone</p>
                                        <p className="text-sm text-muted-foreground">+33 1 23 45 67 89</p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                                        <Clock className="h-4 w-4 text-primary" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium">Hours</p>
                                        <p className="text-sm text-muted-foreground">Mon - Fri: 9am - 6pm</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="shadow-lg border-amber-200 bg-amber-50/50">
                            <CardContent className="pt-6">
                                <div className="flex items-start gap-3">
                                    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                                    <div>
                                        <p className="text-sm font-medium text-amber-900">Urgent issue?</p>
                                        <p className="text-sm text-amber-700 mt-1">
                                            For critical issues affecting production, select the
                                            "Critical" priority in the form for expedited handling.
                                        </p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </div>
    );

    // If user is logged in, show with sidebar layout
    if (user) {
        return (
            <SidebarProvider>
                <div className="min-h-screen flex w-full bg-background">
                    <AppSidebar />
                    {content}
                </div>
            </SidebarProvider>
        );
    }

    // If not logged in (accessed from login page), show without sidebar
    return (
        <div className="min-h-screen bg-background">
            <SEO
                title="Support & Help"
                description="Need help with Riskora? Check our FAQ, contact our team, or access support resources."
                url="https://riskora.dna-trust.com/support"
            />
            <header className="border-b px-6 py-4">
                <div className="max-w-6xl mx-auto flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <img src="/logo.png" alt="Riskora" className="h-8 w-8 object-contain" />
                        <span className="font-bold text-lg">
                            <span className="text-[#1a5276]">Risk</span>
                            <span className="text-[#48c9b0]">ora</span>
                        </span>
                    </div>
                    <Button variant="outline" asChild>
                        <a href="/auth">Sign In</a>
                    </Button>
                </div>
            </header>
            {content}
        </div>
    );
}

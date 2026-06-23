import type { AppRole } from '@/types/database';

export interface UserRow {
    user_id: string;
    email: string | null;
    full_name: string | null;
    role: AppRole | null;
    created_at: string;
    is_active: boolean;
}

export interface AdminStats {
    totalUsers: number;
    totalAdmins: number;
    totalConsultants: number;
    totalNoRole: number;
    totalClients: number;
    totalSuppliers: number;
    totalAssessments: number;
    totalPendingRequests: number;
}

export interface ClientRequest {
    id: string;
    organization_name: string;
    contact_name: string;
    contact_email: string;
    service_type: string;
    estimated_suppliers: number | null;
    additional_notes: string | null;
    selected_tier?: string | null;
    requested_evaluations?: number | null;
    status: 'pending' | 'under_review' | 'approved' | 'rejected';
    rejection_reason?: string | null;
    created_at: string;
    updated_at: string;
}

export interface RecentClient {
    id: string;
    name: string;
    industry: string | null;
    country: string | null;
    consultant_id: string;
    contact_name: string | null;
    contact_email: string | null;
    size: string | null;
    service_scenario?: 'full_managed' | 'assisted' | null;
    max_evaluations?: number | null;
    created_at: string;
}

export interface RecentSupplier {
    id: string;
    name: string;
    country: string | null;
    status: string | null;
    client_id: string;
    client_name?: string;
    industry: string | null;
    is_it_supplier: boolean | null;
    contact_name: string | null;
    contact_email: string | null;
    website: string | null;
    created_at: string;
}

export interface AssessmentRow {
    id: string;
    supplier_id: string;
    supplier_name?: string;
    assessment_type: string;
    status: string;
    overall_score: number | null;
    criticality_level: string | null;
    created_at: string;
    updated_at: string;
}

export interface SupportTicketRow {
    id: string;
    user_id: string | null;
    user_email: string | null;
    subject: string;
    category: string;
    priority: string;
    description: string;
    status: string;
    admin_response: string | null;
    created_at: string;
    updated_at: string;
}

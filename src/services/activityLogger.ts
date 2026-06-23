import { supabase } from 'integrations/supabase/client';
import type { Json } from 'integrations/supabase/types';

export type ActionCategory =
    | 'auth'
    | 'client'
    | 'supplier'
    | 'assessment'
    | 'user'
    | 'support'
    | 'settings'
    | 'system';

export interface LogPayload {
    action: string;           // dot-separated: '<category>.<verb>'  e.g. 'supplier.created'
    entityType?: string;      // 'supplier' | 'client' | 'user' | 'assessment' | …
    entityId?: string;
    entityName?: string;
    details?: Record<string, unknown>;
}

/**
 * Log an activity to the `activity_logs` table.
 * This is intentionally fire-and-forget – errors are swallowed so they never
 * interrupt the main user flow.
 */
export async function logActivity(payload: LogPayload): Promise<void> {
    try {
        const {
            data: { user },
        } = await supabase.auth.getUser();

        await supabase.from('activity_logs').insert({
            user_id: user?.id ?? null,
            user_email: user?.email ?? null,
            action: payload.action,
            entity_type: payload.entityType ?? null,
            entity_id: payload.entityId ?? null,
            entity_name: payload.entityName ?? null,
            details: (payload.details ?? {}) as unknown as Json,
        });
    } catch {
        // Never throw – logging must not break the primary flow
    }
}

// ─── Convenience helpers ────────────────────────────────────────────────────

export const ActivityLog = {
    // Auth
    signedIn: () => logActivity({ action: 'auth.signed_in', entityType: 'auth' }),
    signedOut: () => logActivity({ action: 'auth.signed_out', entityType: 'auth' }),

    // Clients
    clientCreated: (id: string, name: string) =>
        logActivity({ action: 'client.created', entityType: 'client', entityId: id, entityName: name }),
    clientUpdated: (id: string, name: string) =>
        logActivity({ action: 'client.updated', entityType: 'client', entityId: id, entityName: name }),
    clientDeleted: (id: string, name: string) =>
        logActivity({ action: 'client.deleted', entityType: 'client', entityId: id, entityName: name }),

    // Suppliers
    supplierCreated: (id: string, name: string) =>
        logActivity({ action: 'supplier.created', entityType: 'supplier', entityId: id, entityName: name }),
    supplierUpdated: (id: string, name: string) =>
        logActivity({ action: 'supplier.updated', entityType: 'supplier', entityId: id, entityName: name }),
    supplierDeleted: (id: string, name: string) =>
        logActivity({ action: 'supplier.deleted', entityType: 'supplier', entityId: id, entityName: name }),
    supplierStatusChanged: (id: string, name: string, oldStatus: string, newStatus: string) =>
        logActivity({ action: 'supplier.status_changed', entityType: 'supplier', entityId: id, entityName: name, details: { oldStatus, newStatus } }),

    // Assessments
    assessmentStarted: (id: string, supplierName: string) =>
        logActivity({ action: 'assessment.started', entityType: 'assessment', entityId: id, entityName: supplierName }),
    assessmentCompleted: (id: string, supplierName: string, score?: number) =>
        logActivity({ action: 'assessment.completed', entityType: 'assessment', entityId: id, entityName: supplierName, details: { score } }),

    // Users (admin actions)
    userCreated: (id: string, email: string, role: string) =>
        logActivity({ action: 'user.created', entityType: 'user', entityId: id, entityName: email, details: { role } }),
    userRoleChanged: (id: string, email: string, oldRole: string, newRole: string) =>
        logActivity({ action: 'user.role_changed', entityType: 'user', entityId: id, entityName: email, details: { oldRole, newRole } }),
    userDeleted: (id: string, email: string) =>
        logActivity({ action: 'user.deleted', entityType: 'user', entityId: id, entityName: email }),

    // Client requests
    requestApproved: (id: string, orgName: string, consultantId: string) =>
        logActivity({ action: 'client.request_approved', entityType: 'client_request', entityId: id, entityName: orgName, details: { consultantId } }),
    requestRejected: (id: string, orgName: string, reason?: string) =>
        logActivity({ action: 'client.request_rejected', entityType: 'client_request', entityId: id, entityName: orgName, details: { reason } }),
    requestUnderReview: (id: string, orgName: string) =>
        logActivity({ action: 'client.request_under_review', entityType: 'client_request', entityId: id, entityName: orgName }),

    // Support tickets
    ticketCreated: (id: string, subject: string) =>
        logActivity({ action: 'support.ticket_created', entityType: 'support', entityId: id, entityName: subject }),
    ticketReplied: (id: string, subject: string) =>
        logActivity({ action: 'support.ticket_replied', entityType: 'support', entityId: id, entityName: subject }),
    ticketStatusChanged: (id: string, subject: string, status: string) =>
        logActivity({ action: 'support.ticket_status_changed', entityType: 'support', entityId: id, entityName: subject, details: { status } }),

    // Questionnaire
    questionnaireSent: (supplierId: string, supplierName: string) =>
        logActivity({ action: 'questionnaire.sent', entityType: 'supplier', entityId: supplierId, entityName: supplierName }),
    questionnaireSubmitted: (supplierId: string, supplierName: string) =>
        logActivity({ action: 'questionnaire.submitted', entityType: 'supplier', entityId: supplierId, entityName: supplierName }),
};

import { supabase } from 'integrations/supabase/client';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function invokeResendEmail(payload: {
  to: string[];
  subject: string;
  html: string;
  attachments?: Array<{ filename: string; content: string }>;
  replyTo?: string;
  fromName?: string;
}) {
  // Refresh session manually since autoRefreshToken is disabled on the client.
  // Without this, an expired JWT causes a 401 at the Supabase gateway before the function runs.
  const { data: sessionData } = await supabase.auth.getSession();
  if (sessionData.session) {
    const now = Math.floor(Date.now() / 1000);
    if (!sessionData.session.expires_at || sessionData.session.expires_at < now + 60) {
      await supabase.auth.refreshSession();
    }
  }

  const { data, error } = await supabase.functions.invoke('resend-email', {
    body: payload,
  });

  if (error) {
    // Extract the actual error body from Resend/edge function for debugging
    if ('context' in error && error.context instanceof Response) {
      try {
        const body = await (error.context as Response).json();
        console.error('❌ resend-email function error body:', body);
      } catch {}
    }
    throw error;
  }

  return data;
}

function brandedEmailWrapper(bodyContent: string): string {
  const logoUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/logo.png`;
  const siteUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const year = new Date().getFullYear();

  return `
    <div style="background-color: #f4f6f8; padding: 0; margin: 0; width: 100%; font-family: 'Segoe UI', Arial, sans-serif;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #f4f6f8;">
        <tr>
          <td align="center" style="padding: 32px 16px;">
            <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%;">
              
              <!-- Header -->
              <tr>
                <td align="center" style="padding: 24px 32px; background: linear-gradient(135deg, #1e3a5f 0%, #2563eb 100%); border-radius: 12px 12px 0 0;">
                  <img src="${logoUrl}" alt="Riskora" width="64" height="64" style="display: block; margin: 0 auto 12px; border-radius: 8px;" />
                  <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #ffffff; letter-spacing: 0.5px;">Riskora</h1>
                  <p style="margin: 4px 0 0; font-size: 12px; color: #93c5fd; text-transform: uppercase; letter-spacing: 1.5px;">TPRM Solution</p>
                </td>
              </tr>

              <!-- Body -->
              <tr>
                <td style="background-color: #ffffff; padding: 32px; border-left: 1px solid #e5e7eb; border-right: 1px solid #e5e7eb;">
                  ${bodyContent}
                </td>
              </tr>

              <!-- Footer -->
              <tr>
                <td style="background-color: #f8fafc; padding: 24px 32px; border-radius: 0 0 12px 12px; border: 1px solid #e5e7eb; border-top: none;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                    <tr>
                      <td align="center">
                        <p style="margin: 0 0 8px; font-size: 13px; color: #64748b;">
                          <a href="${siteUrl}" style="color: #2563eb; text-decoration: none; font-weight: 600;">www.riskora.com</a>
                        </p>
                        <p style="margin: 0 0 12px; font-size: 12px; color: #94a3b8;">
                          Votre plateforme de gestion des risques tiers (TPRM)
                        </p>
                        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 12px 0;" />
                        <p style="margin: 0; font-size: 11px; color: #94a3b8; line-height: 1.5;">
                          Ceci est un message automatique envoyé par Riskora.<br />
                          &copy; ${year} Riskora — Tous droits réservés.
                        </p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

            </table>
          </td>
        </tr>
      </table>
    </div>
  `;
}

export async function sendQuestionnaireEmail(options: {
  supplierId: string;
  to?: string;
  subject?: string;
  html?: string;
  pdfBlob?: Blob;
  filename?: string;
  supplierSector?: string;
  supplierScenario?: string;
  serviceType?: string | null;
  /** Consultant's display name — used in From/Reply-To */
  consultantName?: string;
  /** Consultant's email — set as Reply-To so supplier replies reach them directly */
  consultantEmail?: string;
  smtpSettings?: {
    smtp_host: string;
    smtp_port: number;
    smtp_username?: string;
    smtp_password?: string;
    smtp_from_email?: string;
    smtp_secure: boolean;
  };
}) {
  const { supplierId, to, subject, html, pdfBlob, filename, supplierSector, supplierScenario, serviceType, consultantName, consultantEmail, smtpSettings } = options;

  // Ensure we have recipient email
  let recipient = to;
  if (!recipient) {
    const { data, error } = await supabase
      .from('suppliers')
      .select('contact_email')
      .eq('id', supplierId)
      .single();

    if (error || !data?.contact_email) {
      throw new Error('Supplier email not found');
    }

    recipient = data.contact_email;
  }

  // Generate unique token
  const token = crypto.randomUUID();

  // Create questionnaire response record
  const { error: insertError } = await supabase
    .from('questionnaire_responses')
    .insert({
      supplier_id: supplierId,
      questionnaire_type: 'onboarding',
      status: 'pending',
      token,
      responses: {},
      supplier_sector: supplierSector || null,
      supplier_scenario: supplierScenario || null,
      service_type: serviceType || null,
      expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() // 30 days
    });

  if (insertError) {
    throw new Error(`Failed to create questionnaire record: ${insertError.message}`);
  }

  // Generate questionnaire URL
  const baseUrl = window.location.origin;
  const questionnaireUrl = `${baseUrl}/questionnaire/${token}`;

  // Convert PDF blob to base64
  let pdfBase64 = '';
  if (pdfBlob) {
    const arrayBuffer = await pdfBlob.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(arrayBuffer);
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, Array.from(chunk) as any);
    }
    pdfBase64 = btoa(binary);
  }

  const signatureName = consultantName || 'L\'équipe Riskora';
  const defaultHtml = brandedEmailWrapper(`
      <p style="font-size: 15px; color: #334155;">Bonjour,</p>
      <p style="font-size: 15px; color: #334155;">Vous êtes invité à compléter le questionnaire <strong>TPRM</strong> pour votre entreprise.</p>
      <p style="font-size: 15px; color: #334155;">Vous pouvez répondre en ligne via le bouton ci-dessous :</p>
      <p style="margin: 24px 0; text-align: center;">
        <a href="${questionnaireUrl}"
           style="background-color: #2563eb; color: #ffffff; padding: 14px 28px;
                  text-decoration: none; border-radius: 8px; display: inline-block; font-weight: 600; font-size: 15px;">
          Accéder au questionnaire
        </a>
      </p>
      <p style="color: #64748b; font-size: 13px;">
        Ou copiez ce lien dans votre navigateur :<br />
        <a href="${questionnaireUrl}" style="color: #2563eb; word-break: break-all;">${questionnaireUrl}</a>
      </p>
      <div style="background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 12px 16px; margin-top: 20px;">
        <p style="margin: 0; font-size: 13px; color: #92400e;">⏱️ Ce lien expirera dans <strong>30 jours</strong>.</p>
      </div>
      <p style="margin-top: 24px; font-size: 14px; color: #64748b;">Cordialement,<br />${escapeHtml(signatureName)}</p>
  `);

  const finalHtml = html || defaultHtml;
  const finalSubject = subject || 'Questionnaire TPRM - Réponse requise';

  // ── Path A: consultant has configured their own SMTP → send from their address ──
  const hasSmtp = smtpSettings?.smtp_username && smtpSettings?.smtp_password;
  if (hasSmtp) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session) {
        const now = Math.floor(Date.now() / 1000);
        if (!sessionData.session.expires_at || sessionData.session.expires_at < now + 60) {
          await supabase.auth.refreshSession();
        }
      }
      const smtpPayload: any = {
        to: recipient,
        subject: finalSubject,
        html: finalHtml,
        smtpSettings,
      };
      if (pdfBase64) {
        smtpPayload.pdfBase64 = pdfBase64;
        smtpPayload.filename = filename || 'questionnaire.pdf';
      }
      const { data, error } = await supabase.functions.invoke('send-questionnaire-email', { body: smtpPayload });
      if (error) throw error;
      return { success: true, method: 'smtp', questionnaireUrl, token, ...data };
    } catch (err) {
      console.warn('⚠️ SMTP edge function failed, falling back to Gmail:', err);
    }
  }

  // ── Path B: platform Gmail with Reply-To pointing to the consultant ──
  const gmailPayload: any = {
    to: [recipient],
    subject: finalSubject,
    html: finalHtml,
    ...(consultantEmail ? { replyTo: consultantEmail } : {}),
    ...(consultantName  ? { fromName: consultantName }  : {}),
  };
  if (pdfBase64) {
    gmailPayload.attachments = [{ filename: filename || 'questionnaire.pdf', content: pdfBase64 }];
  }

  try {
    const result = await invokeResendEmail(gmailPayload);
    return { success: true, method: 'resend', questionnaireUrl, token, ...result };
  } catch (err) {
    console.error("❌ Échec d'envoi de l'email questionnaire:", err);
    return {
      success: false,
      method: 'failed',
      questionnaireUrl,
      token,
      message: "L'email n'a pas pu être envoyé (Edge Function inaccessible). Le lien du questionnaire a été généré et peut être partagé manuellement.",
    };
  }
}

export async function sendWelcomeEmail(options: {
  to: string;
  clientName: string;
  tempPassword?: string;
}) {
  const { to, clientName, tempPassword } = options;
  const safeClientName = escapeHtml(clientName);
  const safeTo = escapeHtml(to);
  const safeTempPassword = tempPassword ? escapeHtml(tempPassword) : undefined;
  const loginUrl = `${window.location.origin}/auth`;

  const html = brandedEmailWrapper(`
      <h2 style="margin: 0 0 16px; font-size: 20px; color: #16a34a;">✅ Bienvenue sur Riskora</h2>
      <p style="font-size: 15px; color: #334155;">Bonjour <strong>${safeClientName}</strong>,</p>
      <p style="font-size: 15px; color: #334155;">Votre demande d'inscription a été <strong>approuvée avec succès</strong> ! Vous pouvez dès à présent accéder à votre portail client pour évaluer et gérer vos fournisseurs.</p>
      
      <div style="background-color: #f0f9ff; border: 1px solid #bae6fd; padding: 20px; border-radius: 10px; margin: 24px 0;">
        <p style="margin: 0 0 10px; font-size: 14px; font-weight: 700; color: #0c4a6e;">🔐 Vos identifiants de connexion :</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="width: 100%;">
          <tr>
            <td style="padding: 6px 0; font-size: 14px; color: #64748b; width: 140px;">Email :</td>
            <td style="padding: 6px 0; font-size: 14px; color: #0f172a; font-weight: 600;">${safeTo}</td>
          </tr>
          ${safeTempPassword ? `
          <tr>
            <td style="padding: 6px 0; font-size: 14px; color: #64748b;">Mot de passe :</td>
            <td style="padding: 6px 0; font-size: 14px; color: #0f172a; font-weight: 600; font-family: monospace; background: #e0f2fe; padding: 4px 8px; border-radius: 4px;">${safeTempPassword}</td>
          </tr>
          ` : ''}
        </table>
      </div>

      <p style="margin: 28px 0; text-align: center;">
        <a href="${loginUrl}" 
           style="background-color: #2563eb; color: #ffffff; padding: 14px 28px; 
                  text-decoration: none; border-radius: 8px; display: inline-block; font-weight: 600; font-size: 15px;">
          Se connecter à mon espace
        </a>
      </p>

      <div style="background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 12px 16px;">
        <p style="margin: 0; font-size: 13px; color: #92400e;">🔑 Il vous sera demandé de configurer un <strong>nouveau mot de passe</strong> lors de votre première connexion.</p>
      </div>

      <p style="margin-top: 24px; font-size: 14px; color: #64748b;">Cordialement,<br />L'équipe Riskora</p>
  `);

  const payload = {
    to: [to],
    subject: 'Bienvenue sur Riskora - Vos accès',
    html,
  };

  await invokeResendEmail(payload);
  return { success: true, method: 'resend' };
}

export async function sendRejectionEmail(options: {
  to: string;
  clientName: string;
  organizationName: string;
  reason?: string;
}) {
  const { to, clientName, organizationName, reason } = options;
  const safeClientName = escapeHtml(clientName);
  const safeOrganizationName = escapeHtml(organizationName);
  const safeReason = reason ? escapeHtml(reason) : undefined;
  const supportUrl = `${window.location.origin}/support`;

  const html = brandedEmailWrapper(`
      <h2 style="margin: 0 0 16px; font-size: 20px; color: #dc2626;">Mise à jour de votre demande</h2>
      <p style="font-size: 15px; color: #334155;">Bonjour <strong>${safeClientName}</strong>,</p>
      <p style="font-size: 15px; color: #334155;">Nous avons bien examiné votre demande pour l'organisation <strong>${safeOrganizationName}</strong>.</p>
      <p style="font-size: 15px; color: #334155;">Après analyse, nous ne sommes malheureusement pas en mesure de donner suite à votre demande pour le moment.</p>
      ${safeReason ? `
      <div style="background-color: #fef2f2; border: 1px solid #fecaca; padding: 16px; border-radius: 10px; margin: 24px 0; border-left: 4px solid #dc2626;">
        <p style="margin: 0; font-size: 14px; color: #991b1b;"><strong>Motif :</strong> ${safeReason}</p>
      </div>
      ` : ''}
      <p style="font-size: 15px; color: #334155;">Si vous pensez qu'il s'agit d'une erreur ou si vous souhaitez obtenir plus d'informations, n'hésitez pas à nous contacter :</p>
      <p style="margin: 28px 0; text-align: center;">
        <a href="${supportUrl}" 
           style="background-color: #475569; color: #ffffff; padding: 14px 28px; 
                  text-decoration: none; border-radius: 8px; display: inline-block; font-weight: 600; font-size: 15px;">
          Contacter le support
        </a>
      </p>
      <p style="margin-top: 24px; font-size: 14px; color: #64748b;">Cordialement,<br />L'équipe Riskora</p>
  `);

  const payload = {
    to: [to],
    subject: 'Mise à jour de votre demande — Riskora',
    html,
  };

  await invokeResendEmail(payload);
  return { success: true, method: 'resend' };
}

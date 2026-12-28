import crypto from 'crypto';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';

interface NetlifyEvent {
  httpMethod?: string;
  headers?: Record<string, string | undefined>;
  body?: string | null;
}

type EmailProviderKind = 'resend' | 'smtp' | 'none';

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8' };
const OWNER_EMAILS = new Set(['broucesarfidele@gmail.com', 'favorcompanies@gmail.com']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const X509_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

function jsonResponse(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  };
}

function loadFirebaseConfig(): { projectId: string; databaseId: string } {
  const envProject = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const envDb = (process.env.FIREBASE_DATABASE_ID || '').trim();
  if (envProject) {
    return { projectId: envProject, databaseId: envDb || '(default)' };
  }
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    return {
      projectId: String(raw.projectId || '').trim(),
      databaseId: String(raw.firestoreDatabaseId || '(default)').trim(),
    };
  } catch {
    return { projectId: '', databaseId: '(default)' };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeCtaUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URL
  }
  return '';
}

function buildBrandedEmailHtml(params: {
  recipientName: string;
  subject: string;
  headline: string;
  message: string;
  ctaLabel: string;
  ctaUrl: string;
}): { html: string; text: string } {
  const safeName = escapeHtml(params.recipientName || 'Client');
  const safeHeadline = escapeHtml(params.headline || params.subject);
  const paragraphs = params.message
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 14px;color:#2E3631;font-size:14px;line-height:1.6;">${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`
    )
    .join('');

  const safeCtaUrl = sanitizeCtaUrl(params.ctaUrl);
  const safeCtaLabel = escapeHtml(params.ctaLabel || 'Accéder à AGRI-D MARKET');
  const ctaBlock = safeCtaUrl
    ? `<div style="margin:22px 0 8px;">
         <a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;background:#1F4A3A;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;padding:11px 20px;border-radius:6px;">${safeCtaLabel}</a>
       </div>`
    : '';

  const html = `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(params.subject)}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background:#F6F7F5;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E5E2;border-radius:10px;overflow:hidden;">
      <div style="background:#1F4A3A;padding:18px 24px;">
        <p style="margin:0;color:#FFFFFF;font-size:16px;font-weight:700;letter-spacing:0.04em;">AGRI-D MARKET</p>
        <p style="margin:4px 0 0;color:#D8E4DD;font-size:11px;">Marché vivrier de première nécessité · Négociation WhatsApp centralisée</p>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 12px;color:#525C55;font-size:13px;">Bonjour ${safeName},</p>
        <h1 style="margin:0 0 14px;color:#141916;font-size:18px;line-height:1.35;">${safeHeadline}</h1>
        ${paragraphs}
        ${ctaBlock}
      </div>
      <div style="border-top:1px solid #E2E5E2;background:#FAFBF9;padding:14px 24px;color:#6E7871;font-size:11px;line-height:1.5;">
        Service client AGRI-D MARKET · WhatsApp : +225 01 40 39 38 56 / +225 05 84 65 29 68 · favorcompanies@gmail.com
      </div>
    </div>
  </body>
</html>`;

  const textParts = [
    `Bonjour ${params.recipientName || 'Client'},`,
    '',
    params.headline || params.subject,
    '',
    params.message,
  ];
  if (safeCtaUrl) {
    textParts.push('', `${params.ctaLabel || 'Accéder à AGRI-D MARKET'} : ${safeCtaUrl}`);
  }
  textParts.push(
    '',
    '---',
    'AGRI-D MARKET · +225 01 40 39 38 56 / +225 05 84 65 29 68 · favorcompanies@gmail.com'
  );

  return { html, text: textParts.join('\n') };
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  return Buffer.from(pad ? normalized + '='.repeat(4 - pad) : normalized, 'base64');
}

async function getGoogleCerts(): Promise<Record<string, string>> {
  if (cachedCerts && cachedCerts.expiresAt > Date.now()) {
    return cachedCerts.certs;
  }
  const res = await fetch(X509_CERTS_URL);
  if (!res.ok) {
    throw new Error('Impossible de charger les clés publiques de vérification.');
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/);
  const ttlSec = match ? Math.min(3600 * 6, Math.max(60, Number(match[1]))) : 3600;
  cachedCerts = { certs, expiresAt: Date.now() + ttlSec * 1000 };
  return certs;
}

interface VerifiedClaims {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(token: string, projectId: string): Promise<VerifiedClaims> {
  if (!projectId) {
    throw new Error('Configuration Firebase absente côté serveur.');
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Jeton de session invalide.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Algorithme de jeton non autorisé.');
  }
  const certs = await getGoogleCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Clé de signature inconnue.');
  }
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  if (!verifier.verify(cert, decodeBase64Url(signatureB64))) {
    throw new Error('Signature de session invalide.');
  }
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId || payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Jeton émis pour un autre projet.');
  }
  if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Session expirée. Reconnectez-vous.');
  }
  if (typeof payload.iat === 'number' && payload.iat > nowSec + 60) {
    throw new Error('Horodatage de jeton invalide.');
  }
  return {
    uid: payload.sub,
    email: String(payload.email || '').trim().toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
  };
}

interface FirestoreValue {
  stringValue?: string;
  booleanValue?: boolean;
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

async function authorizeEmailSender(
  token: string,
  claims: VerifiedClaims,
  projectId: string,
  databaseId: string
): Promise<boolean> {
  if (claims.emailVerified && OWNER_EMAILS.has(claims.email)) return true;
  if (!projectId || !databaseId) return false;
  const url =
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}` +
    `/databases/${encodeURIComponent(databaseId)}` +
    `/documents/users/${encodeURIComponent(claims.uid)}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return false;
  const docJson = (await res.json()) as { fields?: Record<string, FirestoreValue> };
  const f = docJson.fields || {};
  return (
    f.role?.stringValue === 'admin' &&
    f.isActive?.booleanValue !== false &&
    (f.isOwner?.booleanValue === true || f.permissions?.mapValue?.fields?.emails?.booleanValue === true)
  );
}

export async function handler(event: NetlifyEvent) {
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { error: 'Méthode non autorisée.' });
  }

  const headers = event.headers || {};
  const authHeader = headers.authorization || headers.Authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse(401, { error: 'Authentification requise.' });
  }
  const token = authHeader.slice(7).trim();
  const { projectId, databaseId } = loadFirebaseConfig();

  try {
    const claims = await verifyFirebaseIdToken(token, projectId);
    const allowed = await authorizeEmailSender(token, claims, projectId, databaseId);
    if (!allowed) {
      return jsonResponse(403, { error: 'Permission insuffisante pour envoyer des e-mails.' });
    }
  } catch (err) {
    return jsonResponse(401, {
      error: err instanceof Error ? err.message : 'Session invalide.',
    });
  }

  let parsedBody: Record<string, unknown> = {};
  try {
    parsedBody = event.body ? (JSON.parse(event.body) as Record<string, unknown>) : {};
  } catch {
    return jsonResponse(400, { error: 'Corps de requête invalide.' });
  }

  const rawRecipients = Array.isArray(parsedBody.recipients) ? parsedBody.recipients : [];
  const recipients = rawRecipients
    .slice(0, 50)
    .map((r) => {
      const rec = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
      return {
        email: String(rec.email || '').trim().toLowerCase(),
        name: String(rec.name || '').trim().slice(0, 120),
      };
    })
    .filter((r) => EMAIL_REGEX.test(r.email));

  const subject = String(parsedBody.subject || '').trim().slice(0, 200);
  const headline = String(parsedBody.headline || '').trim().slice(0, 160);
  const message = String(parsedBody.message || '').trim().slice(0, 5000);
  const ctaLabel = String(parsedBody.ctaLabel || 'Accéder à AGRI-D MARKET').trim().slice(0, 80);

  if (recipients.length === 0 || !subject || !message) {
    return jsonResponse(400, { error: 'Destinataire, objet et message requis.' });
  }

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const rawFrom = (process.env.EMAIL_FROM || smtpUser || '').trim();

  const provider: EmailProviderKind = resendKey
    ? 'resend'
    : smtpHost && smtpUser && smtpPass
      ? 'smtp'
      : 'none';

  if (provider === 'none') {
    return jsonResponse(200, {
      configured: false,
      provider: 'none',
      sent: 0,
      simulated: recipients.length,
      errors: 0,
      results: recipients.map((r) => ({
        email: r.email,
        status: 'simule',
        provider: 'none',
        error: 'Ajoutez RESEND_API_KEY dans les variables d’environnement Netlify pour activer l’envoi réel.',
      })),
    });
  }

  const fromAddress = rawFrom || 'onboarding@resend.dev';
  const formattedFrom = fromAddress.includes('<') ? fromAddress : `AGRI-D MARKET <${fromAddress}>`;
  const appUrl = sanitizeCtaUrl((process.env.APP_URL || '').trim() || 'https://agridmarket.com');

  const smtpTransport =
    provider === 'smtp'
      ? nodemailer.createTransport({
          host: smtpHost,
          port: Number(process.env.SMTP_PORT) || 587,
          secure:
            String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' ||
            Number(process.env.SMTP_PORT) === 465,
          auth: { user: smtpUser, pass: smtpPass },
        })
      : null;

  let sent = 0;
  let errors = 0;
  const results: Array<{
    email: string;
    status: 'envoye' | 'erreur';
    provider: EmailProviderKind;
    error?: string;
  }> = [];

  for (const r of recipients) {
    const { html, text } = buildBrandedEmailHtml({
      recipientName: r.name,
      subject,
      headline: headline || subject,
      message,
      ctaLabel,
      ctaUrl: appUrl,
    });

    if (provider === 'resend') {
      const apiRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: formattedFrom,
          to: [r.email],
          subject,
          html,
          text,
        }),
      });
      if (apiRes.ok) {
        sent += 1;
        results.push({ email: r.email, status: 'envoye', provider: 'resend' });
      } else {
        let detail = `Erreur Resend (${apiRes.status})`;
        try {
          const errJson = (await apiRes.json()) as { message?: string };
          if (typeof errJson.message === 'string' && errJson.message.trim()) {
            detail = errJson.message.trim().slice(0, 260);
          }
        } catch {
          // Keep default detail
        }
        errors += 1;
        results.push({ email: r.email, status: 'erreur', provider: 'resend', error: detail });
      }
    } else if (smtpTransport) {
      try {
        await smtpTransport.sendMail({
          from: formattedFrom,
          to: r.email,
          subject,
          html,
          text,
        });
        sent += 1;
        results.push({ email: r.email, status: 'envoye', provider: 'smtp' });
      } catch (err) {
        errors += 1;
        results.push({
          email: r.email,
          status: 'erreur',
          provider: 'smtp',
          error: err instanceof Error ? err.message.slice(0, 260) : 'Erreur SMTP.',
        });
      }
    }
  }

  return jsonResponse(200, { configured: true, provider, sent, simulated: 0, errors, results });
}

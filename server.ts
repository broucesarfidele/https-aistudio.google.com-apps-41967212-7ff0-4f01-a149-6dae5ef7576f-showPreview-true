import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import nodemailer, { type Transporter } from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';

type EmailProviderKind = 'resend' | 'smtp' | 'none';

interface FirebaseConfigFile {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): { projectId: string; databaseId: string } {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebaseConfigFile;
    return {
      projectId: String(raw.projectId || '').trim(),
      databaseId: String(raw.firestoreDatabaseId || '(default)').trim(),
    };
  } catch {
    return { projectId: '', databaseId: '(default)' };
  }
}

const FIREBASE_CFG = loadFirebaseConfig();
const OWNER_EMAILS = new Set(['broucesarfidele@gmail.com', 'favorcompanies@gmail.com']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const X509_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
const sendQuotaMap = new Map<string, { count: number; resetAt: number }>();

function getEmailProviderStatus(): {
  configured: boolean;
  provider: EmailProviderKind;
  fromAddress: string;
} {
  const fromAddress = (process.env.EMAIL_FROM || process.env.SMTP_USER || '').trim();
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    return {
      configured: true,
      provider: 'resend',
      fromAddress: fromAddress || 'onboarding@resend.dev',
    };
  }
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  if (smtpHost && smtpUser && smtpPass) {
    return {
      configured: true,
      provider: 'smtp',
      fromAddress: fromAddress || smtpUser,
    };
  }
  return {
    configured: false,
    provider: 'none',
    fromAddress: '',
  };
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
    // Invalid URL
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

async function verifyFirebaseIdToken(token: string): Promise<VerifiedClaims> {
  if (!FIREBASE_CFG.projectId) {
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
  const signature = decodeBase64Url(signatureB64);
  if (!verifier.verify(cert, signature)) {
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
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_CFG.projectId}`;
  if (payload.aud !== FIREBASE_CFG.projectId || payload.iss !== expectedIssuer) {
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

async function authorizeEmailSender(token: string, claims: VerifiedClaims): Promise<boolean> {
  if (claims.emailVerified && OWNER_EMAILS.has(claims.email)) {
    return true;
  }
  if (!FIREBASE_CFG.projectId || !FIREBASE_CFG.databaseId) {
    return false;
  }
  const url =
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_CFG.projectId)}` +
    `/databases/${encodeURIComponent(FIREBASE_CFG.databaseId)}` +
    `/documents/users/${encodeURIComponent(claims.uid)}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return false;

  const docJson = (await res.json()) as { fields?: Record<string, FirestoreValue> };
  const f = docJson.fields || {};
  const role = f.role?.stringValue;
  const isActive = f.isActive?.booleanValue !== false;
  const isOwner = f.isOwner?.booleanValue === true;
  const canEmails = f.permissions?.mapValue?.fields?.emails?.booleanValue === true;

  return role === 'admin' && isActive && (isOwner || canEmails);
}

function checkSendQuota(uid: string, count: number): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const limit = 120;
  const entry = sendQuotaMap.get(uid);
  if (!entry || entry.resetAt <= now) {
    if (count > limit) return false;
    sendQuotaMap.set(uid, { count, resetAt: now + windowMs });
    return true;
  }
  if (entry.count + count > limit) return false;
  entry.count += count;
  return true;
}

async function sendViaResend(params: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: params.from,
      to: [params.to],
      subject: params.subject,
      html: params.html,
      text: params.text,
    }),
  });

  if (res.ok) return { ok: true };

  let detail = `Erreur Resend (${res.status})`;
  try {
    const errJson = (await res.json()) as { message?: string; name?: string };
    if (typeof errJson.message === 'string' && errJson.message.trim()) {
      detail = errJson.message.trim().slice(0, 260);
    }
  } catch {
    // Keep generic status detail
  }
  return { ok: false, error: detail };
}

async function sendEmailBatch(req: Request, res: Response): Promise<void> {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }
  const token = authHeader.slice(7).trim();

  let claims: VerifiedClaims;
  try {
    claims = await verifyFirebaseIdToken(token);
    const allowed = await authorizeEmailSender(token, claims);
    if (!allowed) {
      res.status(403).json({ error: 'Permission insuffisante pour envoyer des e-mails.' });
      return;
    }
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Session invalide.',
    });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
    recipients?: Array<{ email?: unknown; name?: unknown }>;
    subject?: unknown;
    headline?: unknown;
    message?: unknown;
    ctaLabel?: unknown;
  };

  const rawRecipients = Array.isArray(body.recipients) ? body.recipients : [];
  const recipients = rawRecipients
    .slice(0, 50)
    .map((r) => ({
      email: String(r?.email || '').trim().toLowerCase(),
      name: String(r?.name || '').trim().slice(0, 120),
    }))
    .filter((r) => EMAIL_REGEX.test(r.email));

  const subject = String(body.subject || '').trim().slice(0, 200);
  const headline = String(body.headline || '').trim().slice(0, 160);
  const message = String(body.message || '').trim().slice(0, 5000);
  const ctaLabel = String(body.ctaLabel || 'Accéder à AGRI-D MARKET').trim().slice(0, 80);

  if (recipients.length === 0 || !subject || !message) {
    res.status(400).json({ error: 'Destinataire, objet et message requis.' });
    return;
  }

  const providerStatus = getEmailProviderStatus();
  if (!providerStatus.configured) {
    res.json({
      configured: false,
      provider: 'none' as EmailProviderKind,
      sent: 0,
      simulated: recipients.length,
      errors: 0,
      results: recipients.map((r) => ({
        email: r.email,
        status: 'simule' as const,
        provider: 'none' as EmailProviderKind,
        error: 'Ajoutez RESEND_API_KEY dans les Secrets serveur pour activer l’envoi réel.',
      })),
    });
    return;
  }

  if (!checkSendQuota(claims.uid, recipients.length)) {
    res.status(429).json({
      error: 'Limite temporaire atteinte (120 e-mails / 10 min). Réessayez dans quelques minutes.',
    });
    return;
  }

  const appUrl = sanitizeCtaUrl(String(process.env.APP_URL || ''));
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const rawFrom = providerStatus.fromAddress;
  const formattedFrom = rawFrom.includes('<') ? rawFrom : `AGRI-D MARKET <${rawFrom}>`;

  let smtpTransport: Transporter | null = null;
  if (providerStatus.provider === 'smtp') {
    const port = Number(process.env.SMTP_PORT) || 587;
    const secure =
      String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465;
    smtpTransport = nodemailer.createTransport({
      host: (process.env.SMTP_HOST || '').trim(),
      port,
      secure,
      auth: {
        user: (process.env.SMTP_USER || '').trim(),
        pass: (process.env.SMTP_PASS || '').trim(),
      },
    });
  }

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

    if (providerStatus.provider === 'resend' && resendKey) {
      const outcome = await sendViaResend({
        apiKey: resendKey,
        from: formattedFrom,
        to: r.email,
        subject,
        html,
        text,
      });
      if (outcome.ok) {
        sent += 1;
        results.push({ email: r.email, status: 'envoye', provider: 'resend' });
      } else {
        errors += 1;
        results.push({
          email: r.email,
          status: 'erreur',
          provider: 'resend',
          error: outcome.error,
        });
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

  res.json({
    configured: true,
    provider: providerStatus.provider,
    sent,
    simulated: 0,
    errors,
    results,
  });
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  // Minimal non-sensitive status endpoint for the email automation banner
  app.get('/api/emails/status', (_req, res) => {
    res.json(getEmailProviderStatus());
  });

  // Protected email dispatch endpoint (Resend HTTP API or SMTP fallback)
  app.post('/api/emails/send', (req, res) => {
    void sendEmailBatch(req, res);
  });

  // Dynamic sitemap.xml using APP_URL or official domain
  app.get('/sitemap.xml', (_req, res) => {
    const baseUrl = sanitizeCtaUrl(
      String(process.env.APP_URL || '').trim() || 'https://agridmarket.com'
    ).replace(/\/+$/, '');
    const today = new Date().toISOString().slice(0, 10);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${escapeHtml(baseUrl || '/')}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AGRI-D MARKET server running on http://localhost:${PORT}`);
  });
}

void startServer();

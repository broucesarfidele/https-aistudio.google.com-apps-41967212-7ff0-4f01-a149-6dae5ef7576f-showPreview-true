interface NetlifyEvent {
  httpMethod?: string;
}

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8' };

export async function handler(event: NetlifyEvent) {
  if (event.httpMethod && event.httpMethod !== 'GET') {
    return {
      statusCode: 405,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: 'Méthode non autorisée.' }),
    };
  }

  const fromAddress = (process.env.EMAIL_FROM || process.env.SMTP_USER || '').trim();
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        configured: true,
        provider: 'resend',
        fromAddress: fromAddress || 'onboarding@resend.dev',
      }),
    };
  }

  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  if (smtpHost && smtpUser && smtpPass) {
    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        configured: true,
        provider: 'smtp',
        fromAddress: fromAddress || smtpUser,
      }),
    };
  }

  return {
    statusCode: 200,
    headers: JSON_HEADERS,
    body: JSON.stringify({
      configured: false,
      provider: 'none',
      fromAddress: '',
    }),
  };
}

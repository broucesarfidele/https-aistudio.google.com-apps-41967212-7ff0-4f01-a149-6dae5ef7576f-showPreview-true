interface MinimalRes {
  status: (code: number) => MinimalRes;
  json: (body: unknown) => void;
}

interface MinimalReq {
  method?: string;
}

export default function handler(req: MinimalReq, res: MinimalRes) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Méthode non autorisée.' });
    return;
  }

  const fromAddress = (process.env.EMAIL_FROM || process.env.SMTP_USER || '').trim();
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    res.status(200).json({
      configured: true,
      provider: 'resend',
      fromAddress: fromAddress || 'onboarding@resend.dev',
    });
    return;
  }

  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  if (smtpHost && smtpUser && smtpPass) {
    res.status(200).json({
      configured: true,
      provider: 'smtp',
      fromAddress: fromAddress || smtpUser,
    });
    return;
  }

  res.status(200).json({
    configured: false,
    provider: 'none',
    fromAddress: '',
  });
}

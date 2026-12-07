function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export function loadConfig() {
  const production = process.env.NODE_ENV === 'production';
  return {
    databaseUrl: required('DATABASE_URL'),
    webOrigins: required('WEB_ORIGIN').split(',').map((origin) => origin.trim()),
    port: Number(process.env.PORT ?? 3001),
    production,
    sessionTtlMs: 8 * 60 * 60 * 1000,
    loginLimitPerMinute: Number(process.env.LOGIN_LIMIT ?? 10),
    /** 32 random bytes in base64. Encrypts authenticator secrets. Required in production. */
    mfaEncryptionKey: process.env.MFA_ENCRYPTION_KEY || undefined,
    /** Administrators must use a second step. On in production; elsewhere only when MFA_ENFORCE=1, so seeded demo logins keep working. */
    mfaEnforced: process.env.MFA_ENFORCE ? process.env.MFA_ENFORCE === '1' : production,
  };
}

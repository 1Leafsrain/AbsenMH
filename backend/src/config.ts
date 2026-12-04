function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export function loadConfig() {
  return {
    databaseUrl: required('DATABASE_URL'),
    webOrigins: required('WEB_ORIGIN').split(',').map((origin) => origin.trim()),
    port: Number(process.env.PORT ?? 3001),
    production: process.env.NODE_ENV === 'production',
    sessionTtlMs: 8 * 60 * 60 * 1000,
    loginLimitPerMinute: Number(process.env.LOGIN_LIMIT ?? 10),
  };
}

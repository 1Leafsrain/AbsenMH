/**
 * Optional artwork per school, keyed by school code. Put the files under
 * `public/schools/<code>/` and list them here. Schools without artwork get a
 * built-in placeholder.
 *
 * Example:
 *   SKAS: { logo: '/schools/skas/logo.png', banner: '/schools/skas/gedung.jpg' },
 */
export const branding: Record<string, { logo?: string; banner?: string }> = {};

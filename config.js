// ============================================================
// CONFIGURACIÓN — completa estos 4 valores antes de desplegar
// ============================================================
window.APP_CONFIG = {
  // Supabase > Project Settings > API > Project URL
  SUPABASE_URL: 'https://otqbdanctgcelmeaezpd.supabase.co',

  // Supabase > Project Settings > API > anon public key
  SUPABASE_ANON_KEY: 'sb_publishable_Eh4gSmK0QRJAoeK8ocHj1Q_hpUVtxi2',

  // Debe ser EXACTAMENTE igual al valor que pusiste en schema.sql
  // en vez de 'CAMBIA_ESTE_TOKEN'
  ACCESS_TOKEN: 'lc-2026-x7f9qz-bitacora',

  // Hash SHA-256 de tu contraseña (NO la pongas en texto plano aquí).
  // Para generarlo: abre la consola del navegador (F12) en cualquier
  // página y pega esto, reemplazando MIPASSWORD por tu contraseña real:
  //
  //   crypto.subtle.digest('SHA-256', new TextEncoder().encode('MIPASSWORD'))
  //     .then(b => console.log(Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2,'0')).join('')))
  //
  // Copia el resultado (64 caracteres) y pégalo abajo.
  PASSWORD_HASH: '7062f3b64753f86b6c0507d84eac54254d85d2a38653c896024c9a3bb12e2579'
};

import type { CounselorProfile, CounselorRole, School } from '../types';

export interface SessionCredentialEntry {
  email: string;
  password: string;
}

const ROLE_EMAIL_SUFFIX: Record<CounselorRole, string> = {
  director: 'director',
  coordinator_toe: 'toe',
  psychologist: 'psico',
  tutor: 'tutor',
  admin: 'admin',
};

const ROLE_LABELS: Record<CounselorRole, string> = {
  director: 'Director / Directora',
  coordinator_toe: 'Coordinador/a de Tutoría (TOE)',
  psychologist: 'Psicólogo/a Escolar',
  tutor: 'Docente Tutor/a de Aula',
  admin: 'Administrador/a de Colegio',
};

const SHIFT_LABELS: Record<string, string> = {
  manana: 'Turno Mañana',
  tarde: 'Turno Tarde',
  completo: 'Jornada Completa',
};

const ACADEMIC_PREFIXES = new Set([
  'lic',
  'mg',
  'prof',
  'psic',
  'dr',
  'dra',
  'ing',
  'sr',
  'sra',
  'doc',
  'coord',
]);

/**
 * Generates an institutional email from a full name and role, ignoring
 * academic prefixes (Lic., Mg., Prof., Psic.) and disambiguating collisions.
 */
export function generateInstitutionalEmail(
  fullName: string,
  role: CounselorRole,
  existingEmails: string[] = [],
  schoolDomain = 'teescucho.edu'
): string {
  const normalized = fullName
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z\s]/g, ' ');

  const rawWords = normalized.split(/\s+/).filter(Boolean);
  const nameWords = rawWords.filter((w) => !ACADEMIC_PREFIXES.has(w));
  const words = nameWords.length > 0 ? nameWords : rawWords;

  // Prefer paternal surname: with 3+ words ("Julio Perez Saldana"), pick penultimate;
  // with 2 words ("Ana Torres"), pick second; otherwise first word.
  let surname = 'usuario';
  if (words.length >= 3) {
    surname = words[words.length - 2];
  } else if (words.length === 2) {
    surname = words[1];
  } else if (words.length === 1) {
    surname = words[0];
  }

  const suffix = ROLE_EMAIL_SUFFIX[role] || 'staff';
  const taken = new Set(existingEmails.map((e) => e.trim().toLowerCase()));

  let candidate = `${surname}.${suffix}@${schoolDomain}`;
  let counter = 2;
  while (taken.has(candidate)) {
    candidate = `${surname}${counter}.${suffix}@${schoolDomain}`;
    counter += 1;
  }
  return candidate;
}

/**
 * Escapes HTML special characters to prevent XSS/markup breakage in generated reports.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveDisplayedPassword(
  member: CounselorProfile,
  sessionCredentials: SessionCredentialEntry[] = []
): string {
  const sessionEntry = sessionCredentials.find(
    (s) => s.email.toLowerCase() === member.email.toLowerCase()
  );
  return member.initial_password || sessionEntry?.password || '';
}

/**
 * Opens an XSS-safe printable credential sheet (compatible with desktop, popup blockers,
 * and Android WebView fallback via hidden iframe or direct file download).
 */
export function exportSchoolCredentialsDocument(
  school: School,
  team: CounselorProfile[],
  sessionCredentials: SessionCredentialEntry[] = []
): void {
  const activeMembers = team.filter((m) => m.active);
  const rows = activeMembers
    .map((m) => {
      const pwd = resolveDisplayedPassword(m, sessionCredentials);
      const pwdText = pwd || '(personalizada — usar Cambiar clave si se olvidó)';
      const gradeSec = m.grade
        ? `${escapeHtml(m.grade)}${m.section ? ` "${escapeHtml(m.section)}"` : ''}`
        : '—';
      const pwdStyle = pwd
        ? 'font-family:monospace;font-size:13px;font-weight:700;color:#0f766e;background:#f0fdfa'
        : 'font-size:11px;color:#64748b;font-style:italic';
      return `
        <tr>
          <td><strong>${escapeHtml(m.full_name)}</strong></td>
          <td>${escapeHtml(ROLE_LABELS[m.role] || m.role)}</td>
          <td>${escapeHtml(SHIFT_LABELS[m.shift || 'manana'] || m.shift || '—')}</td>
          <td>${gradeSec}</td>
          <td style="font-family:monospace;font-size:12px">${escapeHtml(m.email)}</td>
          <td style="${pwdStyle}">${escapeHtml(pwdText)}</td>
          <td>${escapeHtml(m.phone_whatsapp || '—')}</td>
        </tr>`;
    })
    .join('');

  const peruDateFull = new Intl.DateTimeFormat('es-PE', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Lima',
  }).format(new Date());

  const peruDateShort = new Intl.DateTimeFormat('es-PE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'America/Lima',
  }).format(new Date());

  const safeSchoolName = escapeHtml(school.name);
  const safeAccessCode = escapeHtml(school.access_code);
  const originUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://te-escucho-2rl4.onrender.com';

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8"/>
<title>Credenciales – ${safeSchoolName}</title>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:'Segoe UI',sans-serif;padding:32px;color:#1e293b;background:#fff}
  .actions-bar{display:flex;align-items:center;justify-content:space-between;background:#f0fdfa;border:1px solid #99f6e4;padding:12px 18px;border-radius:10px;margin-bottom:20px}
  .btn-print{background:#0d9488;color:#fff;border:none;padding:10px 18px;border-radius:8px;font-weight:700;font-size:12px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
  .btn-print:hover{background:#0f766e}
  .header{display:flex;align-items:center;justify-content:space-between;margin-bottom:24px;border-bottom:3px solid #0d9488;padding-bottom:16px}
  .logo-box{display:flex;align-items:center;gap:12px}
  .logo{font-size:22px;font-weight:800;color:#0d9488;letter-spacing:-0.5px}
  .logo span{color:#1e293b}
  .meta{font-size:11px;color:#64748b;text-align:right;line-height:1.6}
  h1{font-size:16px;font-weight:700;color:#1e293b;margin-bottom:4px}
  .badge{display:inline-block;background:#f0fdf4;border:1px solid #bbf7d0;color:#15803d;font-size:10px;font-weight:600;padding:2px 8px;border-radius:99px;margin-bottom:16px}
  table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:24px}
  th{background:#f8fafc;border:1px solid #e2e8f0;padding:8px 10px;text-align:left;font-size:11px;color:#475569;font-weight:600;text-transform:uppercase;letter-spacing:.5px}
  td{border:1px solid #e2e8f0;padding:8px 10px;vertical-align:top}
  tr:nth-child(even) td{background:#f8fafc}
  .url-box{background:#f1f5f9;border:1px solid #cbd5e1;border-radius:6px;padding:10px 14px;font-size:11px;color:#475569;margin-bottom:20px}
  .url-box strong{color:#0d9488}
  .warning{background:#fff7ed;border:1px solid #fed7aa;border-radius:6px;padding:10px 14px;font-size:11px;color:#9a3412;margin-top:12px}
  .footer{margin-top:24px;font-size:10px;color:#94a3b8;border-top:1px solid #e2e8f0;padding-top:12px}
  @media print{.actions-bar{display:none}body{padding:16px}.warning{display:none}}
</style>
</head>
<body>
<div class="actions-bar">
  <div style="font-size:12px;color:#0f766e">
    <strong>💡 Para guardar en PDF:</strong> Pulsa el botón verde y en la ventana de impresión elige <strong>"Guardar como PDF"</strong> en la opción <em>Destino</em>.
  </div>
  <button class="btn-print" onclick="window.print()">
    🖨️ Imprimir / Guardar en PDF
  </button>
</div>

<div class="header">
  <div class="logo-box">
    <svg width="44" height="44" viewBox="0 0 512 512" fill="none" style="vertical-align:middle">
      <rect width="512" height="512" rx="116" fill="#0F766E"/>
      <path d="M256 66L416 125V242C416 341 349 421 256 458C163 421 96 341 96 242V125L256 66Z" fill="#14B8A6" stroke="#5EEAD4" stroke-opacity="0.7" stroke-width="8" stroke-linejoin="round"/>
      <path d="M174 226C174 179 211 144 258 144C305 144 340 179 340 223C340 262 317 284 300 302C289 314 284 325 282 335C280 348 269 357 256 357C243 357 234 348 231 336" stroke="#E0F2FE" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M207 230C207 201 230 179 258 179C286 179 306 200 306 226C306 247 293 260 282 271" stroke="#A7F3D0" stroke-width="14" stroke-linecap="round"/>
      <path d="M254 288C254 288 224 267 224 246C224 235 232 227 242 227C248 227 252 230 254 234C256 230 260 227 266 227C276 227 284 235 284 246C284 267 254 288 254 288Z" fill="#FDE68A"/>
    </svg>
    <div>
      <div class="logo">Te <span>Escucho</span></div>
      <div style="font-size:11px;color:#64748b;margin-top:2px">Plataforma de Bienestar Escolar · MINEDU</div>
    </div>
  </div>
  <div class="meta">
    <strong>${safeSchoolName}</strong><br/>
    Código estudiantil: <strong>${safeAccessCode}</strong><br/>
    Generado: ${escapeHtml(peruDateFull)}
  </div>
</div>

<h1>Directorio de Credenciales — Equipo Orientador</h1>
<span class="badge">Uso Interno Exclusivo · Confidencial</span>

<div class="url-box">
  <strong>URL de acceso institucional:</strong>
  ${escapeHtml(originUrl)}/?openStaff=1
</div>

<table>
  <thead>
    <tr>
      <th>Responsable</th>
      <th>Cargo</th>
      <th>Turno</th>
      <th>Grado / Sección</th>
      <th>Correo de Acceso</th>
      <th>Contraseña Oficial</th>
      <th>WhatsApp Alertas</th>
    </tr>
  </thead>
  <tbody>
    ${rows || '<tr><td colspan="7" style="text-align:center;color:#94a3b8">Sin miembros activos registrados</td></tr>'}
  </tbody>
</table>

<div class="warning">
  ⚠️ <strong>Documento confidencial.</strong> No compartir por correo ni redes sociales. Entregar personalmente a cada responsable.
</div>

<div class="footer">
  Generado automáticamente por la Plataforma Te Escucho &nbsp;·&nbsp; ${safeSchoolName} &nbsp;·&nbsp; Fecha local (Perú): ${escapeHtml(peruDateShort)}
</div>
<script>window.onload=()=>{try{window.print()}catch(e){}}</script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (!win) {
    // Fallback for popup-blocked browsers & Android WebView: download file directly
    const a = document.createElement('a');
    a.href = url;
    a.download = `credenciales-${school.name.toLowerCase().replace(/\s+/g, '-')}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}


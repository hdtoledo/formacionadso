// Genera index.html de una lección desde su plantilla y el código REAL de recursos/.
// Uso (desde la raíz del repositorio):  node tools/lessons/build-lesson.mjs s09
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { escHtml, tplEsc, stripHeader } from '../lib-replace.mjs';
import { renderLesson } from './shell.mjs';
import { injectQuiz } from './quizzes.mjs';
import { renderCards } from './bruno-cases.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = 'semana-02-arquitectura-persistencia';
const PRISM_SQL = '<script src="https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0/components/prism-sql.min.js"></script>';
const PRISM_MD = '<script src="https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0/components/prism-markdown.min.js"></script>';

const LESSONS = {
  s09: {
    dir: `${ROOT}/dia-09-repositorio-usuarios-sqli`,
    template: 's09-slides.template.html',
    meta: {
      lesson: 's09', week: 2, session: '09',
      title: 'Patrón Repositorio & Cero Inyección SQL', short: 'Repositorio & SQLi',
      pageTitle: 'Sesión 09 | Patrón Repositorio & Cero Inyección SQL | SENA ADSO',
      description: 'Sesión 09: Patrón Repositorio para usuarios en PostgreSQL con Node.js y Express, consultas parametrizadas contra inyección SQL, transacciones con pool.connect y pruebas con Bruno. SENA CADPH Garzón.',
      extraHead: PRISM_SQL
    },
    defaultTab: 'repo',
    tabs: [
      ['repo', 'UserRepository.js', 'src/repositories/UserRepository.js', 'javascript'],
      ['ctrl', 'devUserController.js', 'src/controllers/devUserController.js', 'javascript'],
      ['routes', 'devUserRoutes.js', 'src/routes/devUserRoutes.js', 'javascript'],
      ['async', 'asyncHandler.js', 'src/middlewares/asyncHandler.js', 'javascript'],
      ['valid', 'validators.js', 'src/utils/validators.js', 'javascript'],
      ['app', 'app.js', 'src/app.js', 'javascript'],
      ['err', 'errorHandler.js (S08)', '@s08/src/middlewares/errorHandler.js', 'javascript'],
      ['mig', '02_hardening_auth_schema.sql', 'database/migrations/02_hardening_auth_schema.sql', 'sql'],
      ['seed', '02_fix_seed_credentials.sql', 'database/seeds/02_fix_seed_credentials.sql', 'sql'],
      ['reset', '99_reset_pruebas_sesion_09.sql', 'database/seeds/99_reset_pruebas_sesion_09.sql', 'sql']
    ]
  },
  s10: {
    dir: `${ROOT}/dia-10-mongoose-crud-contenidos`,
    template: 's10-slides.template.html',
    meta: {
      lesson: 's10', week: 2, session: '10',
      title: 'Mongoose & CRUD del Catálogo', short: 'Mongoose & CRUD',
      pageTitle: 'Sesión 10 | Mongoose & CRUD del Catálogo | SENA ADSO',
      description: 'Sesión 10: Modelo Mongoose con discriminators para el catálogo polimórfico, ruta pública de contenidos publicados, CRUD seguro y defensa contra inyección NoSQL. SENA CADPH Garzón.',
      extraHead: PRISM_SQL
    },
    defaultTab: 'model',
    tabs: [
      ['model', 'Content.js', 'src/models/Content.js', 'javascript'],
      ['ctrl', 'contentController.js', 'src/controllers/contentController.js', 'javascript'],
      ['pub', 'contentRoutes.js', 'src/routes/contentRoutes.js', 'javascript'],
      ['dev', 'devContentRoutes.js', 'src/routes/devContentRoutes.js', 'javascript'],
      ['valid', 'validators.js', 'src/utils/validators.js', 'javascript'],
      ['err', 'errorHandler.js', 'src/middlewares/errorHandler.js', 'javascript'],
      ['db', 'db.js', 'src/config/db.js', 'javascript'],
      ['app', 'app.js', 'src/app.js', 'javascript']
    ]
  },
  s11: {
    // ROOT apunta a la Semana 2: la Sesión 11 vive en la Semana 3, por eso la ruta va literal
    dir: 'semana-03-seguridad-autenticacion/dia-11-bcrypt-registro-seguro',
    template: 's11-slides.template.html',
    meta: {
      lesson: 's11', week: 3, session: '11',
      title: 'Hash de Contraseñas con bcrypt & Registro Seguro', short: 'bcrypt & Registro',
      pageTitle: 'Sesión 11 | Hash de Contraseñas con bcrypt & Registro Seguro | SENA ADSO',
      description: 'Sesión 11: hash de contraseñas con bcrypt (sal, coste y límite de 72 bytes), token de verificación con SHA-256, registro transaccional en PostgreSQL, respuesta anti-enumeración y rate limiting en Express. SENA CADPH Garzón.',
      extraHead: PRISM_SQL
    },
    defaultTab: 'pass',
    tabs: [
      ['pass', 'password.js', 'src/utils/password.js', 'javascript'],
      ['tokens', 'tokens.js', 'src/utils/tokens.js', 'javascript'],
      ['valid', 'validators.js', 'src/utils/validators.js', 'javascript'],
      ['repo', 'UserRepository.js', 'src/repositories/UserRepository.js', 'javascript'],
      ['svc', 'authService.js', 'src/services/authService.js', 'javascript'],
      ['ctrl', 'authController.js', 'src/controllers/authController.js', 'javascript'],
      ['limit', 'rateLimiter.js', 'src/middlewares/rateLimiter.js', 'javascript'],
      ['routes', 'authRoutes.js', 'src/routes/authRoutes.js', 'javascript'],
      ['env', 'environment.js', 'src/config/environment.js', 'javascript'],
      ['app', 'app.js', 'src/app.js', 'javascript'],
      ['pkg', 'package.json', 'package.json', 'javascript'],
      ['envex', '.env.example', '.env.example', 'bash'],
      ['reset', '99_reset_pruebas_sesion_11.sql', 'database/seeds/99_reset_pruebas_sesion_11.sql', 'sql']
    ]
  },
  s12: {
    dir: 'semana-03-seguridad-autenticacion/dia-12-resend-correo-transaccional',
    template: 's12-slides.template.html',
    extraScript: 'mail-labs.js',
    meta: {
      lesson: 's12', week: 3, session: '12',
      title: 'Correo Transaccional con Resend', short: 'Correo con Resend',
      pageTitle: 'Sesión 12 | Correo Transaccional con Resend | SENA ADSO',
      description: 'Sesión 12: qué es el correo transaccional y cómo se compara Resend con otros proveedores; SMTP, SPF, DKIM y DMARC desde cero, SDK de Resend en Node.js, plantillas HTML responsivas, idempotencia y envío en segundo plano. SENA CADPH Garzón.',
      extraHead: PRISM_SQL
    },
    defaultTab: 'svc',
    tabs: [
      ['first', 'send-test-email.js', 'scripts/send-test-email.js', 'javascript'],
      ['tpl', 'emailTemplates.js', 'src/utils/emailTemplates.js', 'javascript'],
      ['preview', 'preview-emails.js', 'scripts/preview-emails.js', 'javascript'],
      ['svc', 'emailService.js', 'src/services/emailService.js', 'javascript'],
      ['cool', 'cooldown.js', 'src/utils/cooldown.js', 'javascript'],
      ['repo', 'UserRepository.js', 'src/repositories/UserRepository.js', 'javascript'],
      ['auth', 'authService.js', 'src/services/authService.js', 'javascript'],
      ['env', 'environment.js', 'src/config/environment.js', 'javascript'],
      ['pkg', 'package.json', 'package.json', 'javascript'],
      ['envex', '.env.example', '.env.example', 'bash'],
      ['reset', '99_reset_pruebas_sesion_12.sql', 'database/seeds/99_reset_pruebas_sesion_12.sql', 'sql']
    ]
  },
  extra2: {
    dir: `${ROOT}/dia-extra-git-github-flujo-equipos`,
    template: 'git-slides.template.html',
    resSubdir: '',
    quizLabel: 'el flujo de Git & GitHub en equipo',
    extraScript: 'git-labs.js',
    meta: {
      lesson: 'extra2', week: 2, session: 'Extra 2',
      title: 'Git & GitHub en Equipos Reales (2 a 4 Personas)', short: 'Git & GitHub en Equipo',
      pageTitle: 'Sesión Extra | Git & GitHub en Equipos Reales: Ramas, PR y Merge | SENA ADSO',
      description: 'Sesión Especial ADSO: flujo profesional Git y GitHub para equipos de 2 a 4 personas con roles, ramas, Pull Requests, Code Review, merge y laboratorio en vivo.',
      extraHead: PRISM_MD
    },
    defaultTab: 'pr',
    tabs: [
      ['pr', 'pull_request_template.md', '.github/pull_request_template.md', 'markdown'],
      ['ignore', '.gitignore', '.gitignore', 'bash'],
      ['owners', '.github/CODEOWNERS', '.github/CODEOWNERS', 'bash'],
      ['guide', 'INSTRUCCIONES.md', 'INSTRUCCIONES.md', 'markdown']
    ]
  }
};

const key = process.argv[2];
if (!Object.hasOwn(LESSONS, key)) {
  console.error(`Uso: node tools/lessons/build-lesson.mjs <${Object.keys(LESSONS).join('|')}>`);
  process.exit(1);
}
const cfg = LESSONS[key];

const RES = `${cfg.dir}/recursos`;
const RES_SUBDIR = cfg.resSubdir ?? 'server';
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
// Rutas relativas a recursos/ de la sesión; "@s08/..." toma el archivo desde la Sesión 08
// (código que la sesión reutiliza sin modificar, ej. middlewares/errorHandler.js).
const S08_SERVER = `${ROOT}/dia-08-backend-express-arquitectura/recursos/server`;
const src = (rel) => rel.startsWith('@s08/')
  ? read(path.join(S08_SERVER, rel.slice(5)))
  : read(path.join(RES, rel.startsWith('database') ? '' : RES_SUBDIR, rel));
const displayPath = (rel) => (rel.startsWith('database') || !RES_SUBDIR ? rel : `${RES_SUBDIR}/${rel.replace(/^@s08\//, '')}`);

// ---------------------------------------------------------------- extractores de código
// Retrocede desde la línea i mientras la anterior pertenezca a un comentario JSDoc (/** … *)
// o a un separador de sección (// -----), para no cortar un comentario por la mitad.
const COMMENT_LINE = /^\s*(\/\*\*|\*(?!\/)|\/\/ -{5,}|\/\/ \d+\. )/;
function withLeadingComment(lines, i) {
  let from = i;
  if (/^\s*\*(?!\/)/.test(lines[from]) || /^\s*\/\*\*/.test(lines[from])) {
    while (from > 0 && !/^\s*\/\*\*/.test(lines[from])) from--;
  }
  while (from > 0 && COMMENT_LINE.test(lines[from - 1]) && !/\*\/\s*$/.test(lines[from - 1])) from--;
  return from;
}

const extractors = {
  BODY: (rel) => stripHeader(src(rel)).trimEnd(),
  HEAD: (rel) => stripHeader(src(rel)).split('\n/**\n')[0].trimEnd(),
  FN: (rel, name) => {
    const lines = stripHeader(src(rel)).split('\n');
    const start = lines.findIndex((l) => new RegExp(`^(export )?(async )?function ${name}\\(`).test(l));
    if (start < 0) throw new Error(`Función ${name} no encontrada en ${rel}`);
    let from = start;
    if (lines[from - 1]?.trim() === '*/') { while (!lines[from - 1].startsWith('/**')) from--; from--; }
    while (from > 0 && lines[from - 1].startsWith('//')) from--;
    const end = lines.findIndex((l, i) => i > start && l === '}');
    if (end < 0) throw new Error(`Cierre de función ${name} no encontrado en ${rel}`);
    return lines.slice(from, end + 1).join('\n');
  },
  BLOCK: (rel, marker) => {
    const lines = src(rel).split('\n');
    const start = lines.findIndex((l) => l.includes(marker));
    if (start < 0) throw new Error(`Marcador "${marker}" no encontrado en ${rel}`);
    const end = lines.findIndex((l, i) => i > start && l.trim() === '}');
    if (end < 0) throw new Error(`Cierre de bloque "${marker}" no encontrado en ${rel}`);
    return lines.slice(start, end + 1).join('\n');
  },
  // Desde la línea con el marcador (incluida) hasta el final del archivo
  TAIL: (spec) => {
    const [rel, marker] = spec.split('#');
    const lines = src(rel).split('\n');
    const s = lines.findIndex((l) => l.includes(marker));
    if (s < 0) throw new Error(`Marcador "${marker}" no encontrado en ${rel}`);
    return lines.slice(withLeadingComment(lines, s)).join('\n').trimEnd();
  },
  // Desde la línea "inicio" hasta antes de "fin". Si un marcador cae dentro de un comentario
  // /** … */ o bajo un separador "// -----", el fragmento arranca/termina en el comentario completo.
  SEC: (spec) => {
    const [rel, startMarker, endMarker] = spec.split('#');
    const lines = src(rel).split('\n');
    const s = lines.findIndex((l) => l.includes(startMarker));
    const e = lines.findIndex((l, i) => i > s && l.includes(endMarker));
    if (s < 0 || e < 0) throw new Error(`Sección no encontrada: ${spec}`);
    return lines.slice(withLeadingComment(lines, s), withLeadingComment(lines, e)).join('\n').trimEnd();
  },
  SQL: (spec) => {
    const [rel, startMarker, endMarker] = spec.split('#');
    const lines = src(rel).split('\n');
    const s = lines.findIndex((l) => l.includes(startMarker)) - 1;
    const e = lines.findIndex((l) => l.includes(endMarker)) - 1;
    if (s < 0 || e <= s) throw new Error(`Sección SQL no encontrada: ${spec}`);
    return lines.slice(s, e).join('\n').trimEnd();
  }
};

// Reemplazo en una sola pasada: evita re-interpretar marcadores dentro de contenido ya expandido
const rawSlides = read(path.join(HERE, cfg.template))
  .replace(/\{\{(?:BRUNO:(\d+)-(\d+)|(BODY|HEAD|FN|BLOCK|SQL|SEC|TAIL):([^}]+))\}\}/g, (_, a, b, kind, arg) => {
    if (a !== undefined) return renderCards(key, Number(a), Number(b));
    if (kind === 'SQL' || kind === 'SEC' || kind === 'TAIL') return escHtml(extractors[kind](arg));
    const [rel, ...rest] = arg.split(':');
    return escHtml(extractors[kind](rel, rest.join(':')));
  });

// Autoevaluación antes de la diapositiva de cierre
const slides = injectQuiz(rawSlides, cfg.meta.lesson, cfg.quizLabel || `la Sesión ${cfg.meta.session}`);

// ---------------------------------------------------------------- visor de código
const snippetEntries = cfg.tabs.map(([k, , rel, lang]) => {
  const raw = src(rel).trimEnd();
  const code = rel.endsWith('.sql') || !RES_SUBDIR ? raw : `// ${displayPath(rel)}\n` + stripHeader(raw).trimEnd();
  return `      ${k}: { lang: '${lang}', code: \`${tplEsc(code).replace(/<\/script/gi, '<\\/script')}\` }`;
}).join(',\n');
const tabMeta = JSON.stringify(cfg.tabs.map(([k, label]) => ({ key: k, label }))).replace(/</g, '\\u003c');

const scripts = `  <script>
    // Visor de código: generado desde recursos/ (el mismo código que se probó contra las bases de datos)
    const codeSnippets = {
${snippetEntries}
    };
    const codeTabs = ${tabMeta};
    let activeTabKey = '${cfg.defaultTab}';

    const TAB_ACTIVE = 'px-3 py-2 min-h-[44px] bg-slate-900 text-emerald-300 rounded-lg border border-slate-700 cursor-pointer font-bold shrink-0';
    const TAB_IDLE = 'px-3 py-2 min-h-[44px] bg-white text-slate-700 hover:bg-slate-100 rounded-lg border border-slate-200 cursor-pointer transition-colors shrink-0';

    function renderCodeTabs() {
      const container = document.getElementById('code-tabs');
      if (!container) return;
      container.setAttribute('role', 'tablist');
      codeTabs.forEach(({ key, label }) => {
        const btn = document.createElement('button');
        btn.id = 'tab-btn-' + key;
        btn.type = 'button';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', 'false');
        btn.textContent = label;
        btn.className = TAB_IDLE;
        btn.addEventListener('click', () => window.viewCodeTab(key));
        container.appendChild(btn);
      });
    }

    window.viewCodeTab = function (tabKey) {
      const snippet = codeSnippets[tabKey];
      const codeBox = document.getElementById('active-code-box');
      if (!snippet || !codeBox) return;
      activeTabKey = tabKey;
      codeTabs.forEach(({ key }) => {
        const btn = document.getElementById('tab-btn-' + key);
        if (btn) {
          btn.className = key === tabKey ? TAB_ACTIVE : TAB_IDLE;
          btn.setAttribute('aria-selected', String(key === tabKey));
        }
      });
      codeBox.className = 'language-' + snippet.lang;
      codeBox.textContent = snippet.code;
      if (window.Prism && typeof window.Prism.highlightElement === 'function') {
        window.Prism.highlightElement(codeBox);
      }
    };

    window.copyActiveCodeTab = function () {
      const snippet = codeSnippets[activeTabKey];
      if (!snippet || !navigator.clipboard) return;
      navigator.clipboard.writeText(snippet.code).then(() => {
        const btnText = document.getElementById('text-copy-tab');
        if (!btnText) return;
        btnText.textContent = '¡Archivo Copiado!';
        setTimeout(() => { btnText.textContent = 'Copiar Archivo Activo'; }, 2200);
      }).catch(() => {
        window.presenter?.toast?.('No se pudo copiar al portapapeles.');
      });
    };

    document.addEventListener('DOMContentLoaded', () => {
      renderCodeTabs();
      window.viewCodeTab('${cfg.defaultTab}');
    });
  </script>${cfg.extraScript ? `\n  <script>\n${read(path.join(HERE, cfg.extraScript)).trimEnd().replace(/<\/script/gi, '<\\/script')}\n  </script>` : ''}`;

const { html, total } = renderLesson(cfg.meta, slides, scripts);
fs.writeFileSync(`${cfg.dir}/index.html`, html);
console.log(`✓ ${cfg.dir}/index.html · ${total} diapositivas`);

// =============================================================================
// Laboratorios interactivos — Sesión 12: Correo transaccional con Resend
// 1. "El viaje de un correo": 7 pasos con Siguiente/Anterior y pasos clicables
// 2. "¿Llega a la bandeja?": SPF, DKIM y DMARC activables + tipo de remitente
// Todo el contenido es didáctico y estático: no se hace ninguna llamada de red.
// =============================================================================
(() => {
  'use strict';

  const refreshIcons = () => {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  };

  // ---------------------------------------------------------------------------
  // LAB 1: El viaje de un correo (7 pasos)
  // ---------------------------------------------------------------------------
  const TRIP_STEPS = [
    {
      short: 'Nuestra API',
      actor: 'Nuestra API (Node.js)', actorCls: 'bg-[#00324D] text-white',
      title: 'Nuestra API llama a POST /emails con la API key',
      what: 'Cuando la transacción del registro termina, emailService.js llama al SDK de Resend. El SDK hace una petición HTTPS POST a la API de Resend (ruta /emails) con la API key, el remitente, el destinatario, el asunto, el HTML y el texto. Todavía no existe ningún correo "en camino": solo una petición.',
      fail: 'Sin respuesta (red caída, tiempo agotado): el SDK devuelve error con statusCode null y emailService reintenta una vez. API key inválida: el código HTTP habitual es 401 y no se reintenta, porque se repetiría igual.',
      where: 'Nuestra consola: "[mail] verification NO enviado: <nombre del error> (HTTP …, intentos …)". No aparece nada en el panel de Resend, porque la petición no llegó.'
    },
    {
      short: 'Resend acepta',
      actor: 'Resend (API)', actorCls: 'bg-blue-700 text-white',
      title: 'Resend valida la petición y la acepta (devuelve el id)',
      what: 'Resend comprueba la API key y sus permisos, que el remitente pertenezca a un dominio verificado, el formato de los campos y los límites de uso. Si todo está bien responde { data: { id }, error: null }. Aceptar el correo NO es entregarlo: es solo la promesa de intentarlo.',
      fail: '429 daily_quota_exceeded o monthly_quota_exceeded: se agotó la cuota y Resend no encola ni reintenta ese correo. 409 invalid_idempotent_request: la misma clave de idempotencia con otro contenido. Remitente o destinatario no permitido: un error 4xx que el script mail:test muestra completo.',
      where: 'Nuestra consola: "[mail] verification enviado (id …)". En resend.com/emails ya aparece el correo con su estado y su etiqueta category: verification.'
    },
    {
      short: 'DKIM e IP',
      actor: 'Resend (infraestructura)', actorCls: 'bg-blue-700 text-white',
      title: 'Resend firma con DKIM y elige la IP de salida',
      what: 'Resend firma el mensaje con una clave privada de su dominio de envío (firma DKIM) y la agrega como cabecera. Luego elige una de sus direcciones IP de salida, que, en general, ya tienen una reputación construida por su uso (explicación simplificada). Una IP nueva, propia, no tendría esa historia.',
      fail: 'Si el dominio no está verificado, el envío se rechaza antes de llegar aquí (paso 2). Un fallo interno de Resend se ve como error 5xx: justo el caso que emailService reintenta una vez con la misma clave de idempotencia.',
      where: 'No se ve directamente: es trabajo interno de Resend. Lo que sí se ve después son las cabeceras del correo recibido (paso 5).'
    },
    {
      short: 'DNS y MX',
      actor: 'DNS (sistema de nombres)', actorCls: 'bg-amber-700 text-white',
      title: 'DNS: ¿qué servidor recibe el correo de ese dominio?',
      what: 'El servidor de Resend pregunta al DNS por los registros MX del dominio del destinatario (por ejemplo, el de gmail.com). Un registro MX es la "dirección postal" del buzón: dice qué servidor de correo recibe los mensajes de ese dominio. Con esa dirección abre una conexión SMTP.',
      fail: 'Dominio inexistente o sin registro MX: nadie puede recibirlo y el correo rebota. Es lo que ocurre con una dirección mal escrita como laura@gmial.com.',
      where: 'Panel de Resend: el correo queda con estado Bounced y el motivo.'
    },
    {
      short: 'SPF, DKIM, DMARC',
      actor: 'Servidor del destinatario', actorCls: 'bg-emerald-700 text-white',
      title: 'El servidor del destinatario comprueba SPF, DKIM y DMARC',
      what: 'El servidor receptor (Gmail, Outlook…) verifica tres cosas. SPF: ¿esta IP está autorizada a enviar por ese dominio? DKIM: ¿la firma es válida y el mensaje no se alteró? DMARC: si fallan, ¿qué política publicó el dominio (aceptar, mandar a spam o rechazar) y a dónde se reportan los fallos?',
      fail: 'Sin SPF ni DKIM válidos, el correo se rechaza o se manda a spam. Con una política DMARC de rechazo, un correo que falla no se entrega.',
      where: 'En el correo recibido, las cabeceras de autenticación (en Gmail: menú de tres puntos → Mostrar original) indican spf=pass, dkim=pass, dmarc=pass o el fallo.'
    },
    {
      short: 'Anti-spam',
      actor: 'Filtro anti-spam', actorCls: 'bg-rose-700 text-white',
      title: 'El filtro anti-spam decide a qué carpeta va',
      what: 'Aunque la autenticación pase, el receptor pondera la reputación de la IP y del dominio, el contenido (enlaces, palabras, imágenes), si hay versión de texto y cuántos usuarios marcaron como spam mensajes anteriores. Por eso el curso cuida la plantilla y las tasas; la documentación de Resend (2-dic-2026) pide rebotes por debajo del 4 % y quejas de spam por debajo del 0,08 %.',
      fail: 'El correo cae en la carpeta de spam sin que nadie reciba un error. El panel puede seguir diciendo Delivered, porque "entregado" significa que el servidor del destinatario lo aceptó.',
      where: 'Solo la persona destinataria lo ve (carpeta de spam). Del lado del servidor, la señal es la tasa de quejas en el panel de Resend.'
    },
    {
      short: 'Destino final',
      actor: 'Bandeja, spam o rebote', actorCls: 'bg-purple-700 text-white',
      title: 'Bandeja de entrada, carpeta de spam o rebote',
      what: 'Terminan tres desenlaces. Bandeja de entrada: el éxito. Carpeta de spam: aceptado, pero mal visto. Rebote: el servidor del destinatario lo rechazó, por ejemplo con SMTP 550 5.1.1 "Unknown User" cuando la dirección no existe.',
      fail: 'Bounced (rebote), Complained (la persona lo marcó como spam) y, en direcciones que ya rebotaron antes, suprimido: la dirección ya había rebotado antes y el correo no se entrega. Para practicar estos estados existen delivered@, bounced@, complained@ y suppressed@resend.dev.',
      where: 'Panel resend.com/emails: cada correo con su estado (Delivered, Bounced, Complained…) y su etiqueta category: verification.'
    }
  ];

  let tripIndex = 0;

  const TRIP_BTN_ACTIVE = 'px-2.5 py-2 min-h-[44px] rounded-lg text-[11px] font-extrabold bg-[#00324D] text-white shadow-xs transition-colors cursor-pointer shrink-0';
  const TRIP_BTN_DONE = 'px-2.5 py-2 min-h-[44px] rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer shrink-0';
  const TRIP_BTN_IDLE = 'px-2.5 py-2 min-h-[44px] rounded-lg text-[11px] font-bold bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer shrink-0';

  function buildTripButtons() {
    const bar = document.getElementById('mail-trip-steps');
    if (!bar || bar.childElementCount > 0) return;
    TRIP_STEPS.forEach((step, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'mail-trip-step-' + i;
      btn.textContent = `${i + 1}. ${step.short}`;
      btn.addEventListener('click', () => renderTripStep(i));
      bar.appendChild(btn);
    });
  }

  // userAction=false en la carga inicial: no se anuncia ni se desplaza la barra
  function renderTripStep(idx, userAction = true) {
    tripIndex = Math.max(0, Math.min(TRIP_STEPS.length - 1, idx));
    const s = TRIP_STEPS[tripIndex];
    const byId = (id) => document.getElementById(id);
    const title = byId('mail-trip-title');
    if (!title) return;

    TRIP_STEPS.forEach((_, i) => {
      const btn = byId('mail-trip-step-' + i);
      if (!btn) return;
      if (i === tripIndex) btn.setAttribute('aria-current', 'step');
      else btn.removeAttribute('aria-current');
      btn.className = i === tripIndex ? TRIP_BTN_ACTIVE : i < tripIndex ? TRIP_BTN_DONE : TRIP_BTN_IDLE;
      if (i === tripIndex && userAction && typeof btn.scrollIntoView === 'function') {
        btn.scrollIntoView({ block: 'nearest', inline: 'center' });
      }
    });

    title.textContent = `${tripIndex + 1}. ${s.title}`;
    const actor = byId('mail-trip-actor');
    actor.textContent = s.actor;
    actor.className = `px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${s.actorCls}`;
    byId('mail-trip-what').textContent = s.what;
    byId('mail-trip-fail').textContent = s.fail;
    byId('mail-trip-where').textContent = s.where;
    byId('mail-trip-count').textContent = `Paso ${tripIndex + 1} de ${TRIP_STEPS.length}`;

    const status = byId('mail-trip-status');
    if (status && userAction) {
      // Solo lo esencial: el detalle completo ya está visible en pantalla y se puede leer con calma
      status.textContent = `Paso ${tripIndex + 1} de ${TRIP_STEPS.length}: ${s.title}. Actúa: ${s.actor}.`;
    }

    const prev = byId('mail-trip-prev');
    const next = byId('mail-trip-next');
    // aria-disabled en lugar de disabled: un botón deshabilitado pierde el foco del teclado
    if (prev) {
      prev.setAttribute('aria-disabled', String(tripIndex === 0));
      prev.classList.toggle('opacity-40', tripIndex === 0);
    }
    if (next) next.textContent = tripIndex === TRIP_STEPS.length - 1 ? 'Reiniciar viaje' : 'Siguiente paso →';
  }

  // ---------------------------------------------------------------------------
  // LAB 2: ¿Llega a la bandeja? (SPF, DKIM, DMARC y tipo de remitente)
  // Reglas didácticas y deterministas: una simplificación de lo que hacen
  // los proveedores reales, que pesan además reputación, contenido y más señales.
  // ---------------------------------------------------------------------------
  const auth = { spf: false, dkim: false, dmarc: false, sender: 'verified' };

  const SENDERS = {
    test: 'onboarding@resend.dev (pruebas)',
    verified: 'Dominio propio con sus registros publicados',
    unverified: 'Dominio propio SIN verificar'
  };

  const TONES = {
    good: { icon: 'inbox', icon_cls: 'text-emerald-700', box: 'bg-emerald-50 border-emerald-300 text-emerald-950' },
    ok: { icon: 'shield-alert', icon_cls: 'text-amber-700', box: 'bg-amber-50 border-amber-300 text-amber-950' },
    warn: { icon: 'triangle-alert', icon_cls: 'text-amber-700', box: 'bg-amber-50 border-amber-300 text-amber-950' },
    bad: { icon: 'octagon-x', icon_cls: 'text-rose-700', box: 'bg-rose-50 border-rose-300 text-rose-950' },
    info: { icon: 'flask-conical', icon_cls: 'text-blue-700', box: 'bg-blue-50 border-blue-300 text-blue-950' }
  };

  function evaluateAuth() {
    if (auth.sender === 'unverified') {
      return {
        tone: 'bad',
        badge: 'Rechazado por Resend: el correo ni siquiera sale',
        text: 'Resend exige que el dominio del remitente esté verificado. Con un dominio propio sin verificar, la API rechaza el envío con un error y nuestro servicio lo registra como "NO enviado". Los botones SPF, DKIM y DMARC no influyen: primero hay que verificar el dominio en el panel de Resend (el mensaje exacto del error, verifíquelo en su cuenta).',
        spf: 'sin evaluar', dkim: 'sin evaluar', dmarc: 'sin evaluar'
      };
    }
    if (auth.sender === 'test') {
      return {
        tone: 'info',
        badge: 'Envío de prueba: solo para desarrollo',
        text: 'El remitente onboarding@resend.dev pertenece a Resend, que ya mantiene sus propios registros. Sirve para probar el código, no para producción, y puede limitar a quién se le permite enviar (compruébelo: si Resend rechaza el destinatario, use las direcciones de prueba como delivered@resend.dev o verifique un dominio). Los botones no cambian este resultado.',
        spf: 'gestionado por Resend', dkim: 'gestionado por Resend', dmarc: 'gestionado por Resend'
      };
    }

    const passed = Number(auth.spf) + Number(auth.dkim);
    const view = {
      spf: auth.spf ? 'pass' : 'none',
      dkim: auth.dkim ? 'pass' : 'none',
      dmarc: auth.dmarc ? (passed > 0 ? 'pass' : 'fail') : 'none'
    };
    if (passed === 0) {
      return {
        tone: 'bad', ...view,
        badge: 'Rechazado o a la carpeta de spam',
        text: auth.dmarc
          ? 'DMARC está publicado, pero no hay SPF ni DKIM que pasen: DMARC necesita que al menos uno de los dos pase y coincida con el dominio. Falla siempre, y la política decide si se rechaza o se manda a spam.'
          : 'Sin SPF ni DKIM el servidor receptor no puede comprobar que el correo venga de quien dice. Lo habitual es rechazarlo o mandarlo a spam.'
      };
    }
    if (passed === 1) {
      return {
        tone: 'warn', ...view,
        badge: 'Probable carpeta de spam',
        text: `Solo ${auth.spf ? 'SPF' : 'DKIM'} pasa. Los grandes proveedores esperan los dos: con uno solo, muchos mensajes terminan en spam.${auth.dmarc ? ' DMARC ya está publicado y se apoya en el que sí pasa.' : ''}`
      };
    }
    if (!auth.dmarc) {
      return {
        tone: 'ok', ...view,
        badge: 'Entrega probable, pero el dominio se puede suplantar',
        text: 'SPF y DKIM pasan, así que el correo suele llegar. Sin DMARC, nadie le dice al receptor qué hacer con un correo falso que use su dominio: un atacante puede enviar mensajes que parezcan suyos. Resend recomienda implementar DMARC.'
      };
    }
    return {
      tone: 'good', ...view,
      badge: 'Bandeja de entrada y dominio protegido',
      text: 'SPF, DKIM y DMARC pasan. El receptor confía en el correo y, si alguien intenta suplantar el dominio, la política DMARC indica cómo tratarlo y a dónde reportar el intento.'
    };
  }

  const AUTH_ON = 'px-3 py-2 min-h-[44px] rounded-xl text-xs font-extrabold bg-[#00324D] text-white shadow-xs transition-colors cursor-pointer';
  const AUTH_OFF = 'px-3 py-2 min-h-[44px] rounded-xl text-xs font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition-colors cursor-pointer';
  const LABELS = { spf: 'SPF', dkim: 'DKIM', dmarc: 'DMARC' };

  function renderAuth(userAction = true) {
    const byId = (id) => document.getElementById(id);
    const box = byId('mail-auth-box');
    if (!box) return;

    ['spf', 'dkim', 'dmarc'].forEach((k) => {
      const btn = byId('mail-auth-' + k);
      if (!btn) return;
      btn.setAttribute('aria-pressed', String(auth[k]));
      btn.textContent = `${LABELS[k]}: ${auth[k] ? 'activo' : 'inactivo'}`;
      btn.className = auth[k] ? AUTH_ON : AUTH_OFF;
      // Con remitente de pruebas o sin verificar, los registros no cambian el resultado
      const locked = auth.sender !== 'verified';
      btn.setAttribute('aria-disabled', String(locked));
      btn.classList.toggle('opacity-50', locked);
    });

    Object.keys(SENDERS).forEach((k) => {
      const btn = byId('mail-sender-' + k);
      if (!btn) return;
      btn.setAttribute('aria-pressed', String(auth.sender === k));
      btn.className = auth.sender === k ? AUTH_ON : AUTH_OFF;
    });

    const r = evaluateAuth();
    const tone = TONES[r.tone];
    box.className = `p-3.5 rounded-xl border-2 space-y-2 text-xs transition-colors ${tone.box}`;
    byId('mail-auth-title').innerHTML = `<span class="inline-flex items-center gap-1.5"><i data-lucide="${tone.icon}" class="w-4 h-4 shrink-0 ${tone.icon_cls}" aria-hidden="true"></i><span></span></span>`;
    byId('mail-auth-title').querySelector('span > span').textContent = r.badge;
    byId('mail-auth-text').textContent = r.text;
    byId('mail-auth-headers').textContent =
      `Remitente: ${SENDERS[auth.sender]}\nspf=${r.spf}\ndkim=${r.dkim}\ndmarc=${r.dmarc}`;

    const status = byId('mail-auth-status');
    if (status && userAction) status.textContent = `${r.badge}. ${r.text}`;
    refreshIcons();
  }

  // Regiones con scroll interno sin elementos enfocables: se vuelven alcanzables
  // con teclado (WCAG 2.1.1, regla axe scrollable-region-focusable)
  function makeScrollRegionsFocusable() {
    const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]';
    document.querySelectorAll('.slide-item .overflow-x-auto, .slide-item .overflow-y-auto').forEach((el) => {
      if (el.hasAttribute('tabindex') || el.querySelector(FOCUSABLE)) return;
      const section = el.closest('.slide-item');
      const slideTitle = section && section.dataset.title ? section.dataset.title : 'diapositiva';
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'region');
      el.setAttribute('aria-label', `Contenido desplazable · ${slideTitle}`);
      el.classList.add('focus-visible:outline-none', 'focus-visible:ring-2', 'focus-visible:ring-[#2D8200]', 'focus-visible:ring-offset-2');
    });
  }

  function initMailLabs() {
    buildTripButtons();
    const prev = document.getElementById('mail-trip-prev');
    const next = document.getElementById('mail-trip-next');
    if (prev) prev.addEventListener('click', () => { if (tripIndex > 0) renderTripStep(tripIndex - 1); });
    if (next) {
      next.addEventListener('click', () => renderTripStep(tripIndex === TRIP_STEPS.length - 1 ? 0 : tripIndex + 1));
    }
    renderTripStep(0, false);

    ['spf', 'dkim', 'dmarc'].forEach((k) => {
      const btn = document.getElementById('mail-auth-' + k);
      if (!btn) return;
      btn.addEventListener('click', () => {
        if (auth.sender !== 'verified') {
          // Botón bloqueado: no cambia el valor, pero se explica por qué
          renderAuth();
          return;
        }
        auth[k] = !auth[k];
        renderAuth();
      });
    });
    Object.keys(SENDERS).forEach((k) => {
      const btn = document.getElementById('mail-sender-' + k);
      if (btn) btn.addEventListener('click', () => { auth.sender = k; renderAuth(); });
    });
    renderAuth(false);

    makeScrollRegionsFocusable();
    refreshIcons();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initMailLabs, { once: true });
  else initMailLabs();
})();

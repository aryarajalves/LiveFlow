const BLOCKED_TERMS = [
  'excluir',
  'apagar',
  'deletar',
  'delete',
  'remover',
  'sair',
  'logout',
  'desconectar',
  'salvar',
  'enviar',
  'disparar',
  'publicar',
  'confirmar',
  'criar',
  'novo',
  'adicionar',
  'editar',
  'alterar',
  'atualizar',
  'resetar',
  'redefinir',
  'limpar',
  'restaurar',
  'backup',
  'baixar',
  'download',
  'exportar',
  'importar',
  'executar auditoria',
  'tab-server-audit',
  'system-subtab-audit',
  'pagar',
  'comprar',
  'assinar',
  'bloquear',
  'banir',
  'revogar',
  'testar webhook',
  'copiar',
  'selecionar todos',
  'desmarcar todos',
];

export function isSafeButtonToClick(el) {
  if (!el) return false;
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
  if (el.getAttribute('data-audit-ignore') === 'true') return false;
  const type = (el.getAttribute('type') || '').toLowerCase();
  if (type === 'submit' || type === 'reset') return false;

  const signature = [
    el.innerText || el.textContent || '',
    el.getAttribute('aria-label') || '',
    el.getAttribute('title') || '',
    el.getAttribute('data-testid') || '',
  ]
    .join(' ')
    .toLowerCase()
    .trim();

  if (!signature) return false;
  return !BLOCKED_TERMS.some((term) => signature.includes(term));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForScreenReady(doc, timeoutMs = 4500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const hasLoading = Boolean(
      doc.querySelector('[data-testid="loading-spinner"], .loading-spinner, .animate-pulse')
    );
    const mainEl = doc.querySelector('main, .main-content, [data-testid="system-hub-content"]');
    const hasText = Boolean(mainEl && (mainEl.innerText || '').trim().length > 0);
    if (!hasLoading && hasText) {
      await sleep(120);
      return;
    }
    await sleep(120);
  }
}

function pressEscape(win, doc) {
  try {
    doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
  } catch {}
}

function collectSafeButtons(doc, limit = 20) {
  const scope = doc.querySelector('main, .main-content') || doc.body;
  if (!scope) return [];
  const all = Array.from(scope.querySelectorAll('button, [role="tab"]'));
  const prioritized = all.sort((a, b) => {
    const aTab = a.getAttribute('role') === 'tab' || a.hasAttribute('aria-selected') ? 0 : 1;
    const bTab = b.getAttribute('role') === 'tab' || b.hasAttribute('aria-selected') ? 0 : 1;
    return aTab - bTab;
  });
  return prioritized.filter((btn) => isSafeButtonToClick(btn)).slice(0, limit);
}

export async function runBackgroundUiAudit({ onProgress } = {}) {
  const startedAt = performance.now();
  const screens = [];
  let totalButtonsTested = 0;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:1280px;height:800px;opacity:0;pointer-events:none;border:0;';
  iframe.src = `${window.location.origin}/?__ui_audit=1`;

  try {
    document.body.appendChild(iframe);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timeout ao carregar iframe de auditoria')), 12000);
      iframe.onload = () => { clearTimeout(timer); resolve(); };
      iframe.onerror = () => { clearTimeout(timer); reject(new Error('Erro ao abrir aplicação no iframe')); };
    });

    const win = iframe.contentWindow;
    const doc = iframe.contentDocument;
    if (!win || !doc) throw new Error('Contexto do iframe indisponível.');

    let currentErrors = [];
    const origFetch = win.fetch.bind(win);
    win.fetch = async (...args) => {
      try {
        const res = await origFetch(...args);
        if (res.status >= 400) {
          currentErrors.push(`HTTP ${res.status} em ${String(args[0])}`);
        }
        return res;
      } catch (err) {
        if (err?.name !== 'AbortError') {
          currentErrors.push(`Erro de rede: ${err?.message || String(err)}`);
        }
        throw err;
      }
    };

    const origConsoleError = win.console.error.bind(win.console);
    win.console.error = (...args) => {
      currentErrors.push(`console.error: ${args.map(String).join(' ').slice(0, 180)}`);
      origConsoleError(...args);
    };
    win.addEventListener('error', (ev) => currentErrors.push(`Erro JS: ${ev.message}`));
    win.addEventListener('unhandledrejection', (ev) => currentErrors.push(`Promise rejeitada: ${String(ev.reason)}`));

    await waitForScreenReady(doc, 6000);

    // Expande categorias recolhidas da barra lateral
    doc.querySelectorAll('[data-testid^="nav-category-toggle-"][aria-expanded="false"]').forEach((toggle) => {
      try { toggle.click(); } catch {}
    });
    await sleep(100);

    const navTestIds = Array.from(doc.querySelectorAll('[data-audit-nav-item], [data-testid^="nav-item-"]'))
      .map((el) => ({
        testId: el.getAttribute('data-testid') || '',
        label: (el.innerText || el.textContent || '').trim() || 'Seção',
      }))
      .filter((item) => item.testId);

    for (const nav of navTestIds) {
      currentErrors = [];
      const t0 = performance.now();
      let testedCount = 0;

      const navBtn = doc.querySelector(`[data-testid="${nav.testId}"]`);
      if (navBtn) {
        navBtn.click();
        await waitForScreenReady(doc);
      }

      const safeButtons = collectSafeButtons(doc, 20);
      for (const btn of safeButtons) {
        try {
          btn.click();
          testedCount += 1;
          await sleep(80);
          pressEscape(win, doc);
        } catch (err) {
          currentErrors.push(`Falha ao clicar em botão: ${err?.message || String(err)}`);
        }
      }

      const mainEl = doc.querySelector('main, .main-content');
      if (!mainEl || !(mainEl.innerText || '').trim()) {
        currentErrors.push('Área principal renderizou vazia após navegação.');
      }

      const itemResult = {
        section: nav.label,
        status: currentErrors.length > 0 ? 'error' : 'ok',
        buttons_tested: testedCount,
        duration_ms: Math.round(performance.now() - t0),
        errors: [...new Set(currentErrors)],
      };
      screens.push(itemResult);
      totalButtonsTested += testedCount;
      if (onProgress) onProgress([...screens]);

      // Varredura das abas internas do modal "Editar Webinar" (somente leitura, sem salvar)
      const firstEditBtn = doc.querySelector('[data-testid^="btn-edit-webinar-"]');
      if (firstEditBtn && nav.label.toLowerCase().includes('webinar')) {
        currentErrors = [];
        const tModal = performance.now();
        let modalTabsTested = 0;
        try {
          firstEditBtn.click();
          await sleep(260);
          const primaryTabBtns = Array.from(doc.querySelectorAll('[data-testid^="tab-"][data-testid$="-settings"]'));
          for (const tBtn of primaryTabBtns) {
            if (!doc.body.contains(tBtn)) continue;
            tBtn.click();
            modalTabsTested += 1;
            await sleep(120);
          }

          // Abre o menu "Mais configurações" e percorre cada aba interna (Oferta, Leads, Engajamento, Webhooks, Pixels, Mensagens Reais, Retenção)
          const moreBtn = doc.querySelector('[data-testid="btn-more-tabs"]');
          if (moreBtn) {
            moreBtn.click();
            await sleep(120);
            const extraIds = Array.from(doc.querySelectorAll('[data-testid="more-tabs-dropdown"] [data-testid^="tab-"]'))
              .map((el) => el.getAttribute('data-testid'))
              .filter(Boolean);
            for (const extraId of extraIds) {
              const reopenBtn = doc.querySelector('[data-testid="btn-more-tabs"]');
              if (!doc.querySelector('[data-testid="more-tabs-dropdown"]') && reopenBtn) {
                reopenBtn.click();
                await sleep(80);
              }
              const targetTab = doc.querySelector(`[data-testid="${extraId}"]`);
              if (targetTab) {
                targetTab.click();
                modalTabsTested += 1;
                await sleep(160);
              }
            }
          }

          const closeModalBtn = doc.querySelector('[data-testid="btn-close-webinar-modal"]');
          if (closeModalBtn) closeModalBtn.click();
          else pressEscape(win, doc);
          await sleep(120);
        } catch (err) {
          currentErrors.push(`Erro ao auditar abas do modal de Webinar: ${err?.message || String(err)}`);
        }

        screens.push({
          section: 'Modal Editar Webinar (Todas as Abas)',
          status: currentErrors.length > 0 ? 'error' : 'ok',
          buttons_tested: modalTabsTested,
          duration_ms: Math.round(performance.now() - tModal),
          errors: [...new Set(currentErrors)],
        });
        totalButtonsTested += modalTabsTested;
        if (onProgress) onProgress([...screens]);

        // Validação dos endpoints públicos da Landing Page e Sala de Live do primeiro webinar ativo
        currentErrors = [];
        const tPub = performance.now();
        let pubChecks = 0;
        try {
          const authToken = win.localStorage.getItem('auth_token') || win.localStorage.getItem('token');
          const listRes = await origFetch('/api/v1/webinars/?page=1&limit=5', {
            headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
          });
          if (listRes.ok) {
            const listJson = await listRes.json();
            const items = Array.isArray(listJson) ? listJson : (listJson?.items || []);
            const activeWebinar = items.find((w) => w.status === 'active' && w.slug);
            if (activeWebinar?.slug) {
              const slugEnc = encodeURIComponent(activeWebinar.slug);
              const rLanding = await win.fetch(`/api/v1/webinars/public/${slugEnc}/landing`);
              pubChecks += 1;
              if (!rLanding.ok) currentErrors.push(`Landing /public/${activeWebinar.slug}/landing retornou HTTP ${rLanding.status}`);
              const rSync = await win.fetch(`/api/v1/webinars/public/${slugEnc}/sync`);
              pubChecks += 1;
              if (!rSync.ok) currentErrors.push(`Sala /public/${activeWebinar.slug}/sync retornou HTTP ${rSync.status}`);
            }
          }
        } catch (err) {
          currentErrors.push(`Erro ao auditar rotas públicas: ${err?.message || String(err)}`);
        }
        screens.push({
          section: 'Páginas Públicas (Inscrição & Sala)',
          status: currentErrors.length > 0 ? 'error' : 'ok',
          buttons_tested: pubChecks,
          duration_ms: Math.round(performance.now() - tPub),
          errors: [...new Set(currentErrors)],
        });
        totalButtonsTested += pubChecks;
        if (onProgress) onProgress([...screens]);
      }

      // Varredura profunda de itens (ex.: Webinars) se existirem na tela
      const itemOpeners = Array.from(doc.querySelectorAll('[data-audit-item-open]')).slice(0, 10);
      for (const opener of itemOpeners) {
        const entityId = opener.getAttribute('data-audit-item-open') || '';
        const entityTitle = opener.getAttribute('data-audit-item-title') || `Item ${entityId}`;
        currentErrors = [];
        const tItem = performance.now();
        let itemButtons = 0;
        try {
          opener.click();
          await sleep(220);
          for (let pass = 0; pass < 2; pass += 1) {
            const innerBtns = collectSafeButtons(doc, 20);
            for (const ib of innerBtns) {
              if (!doc.body.contains(ib)) continue;
              ib.click();
              itemButtons += 1;
              await sleep(60);
            }
          }
          const backBtn = doc.querySelector('[data-audit-back-btn="true"]');
          if (backBtn) backBtn.click();
          else pressEscape(win, doc);
          await sleep(120);
        } catch (err) {
          currentErrors.push(`Erro ao auditar item '${entityTitle}': ${err?.message || String(err)}`);
        }
        const deepResult = {
          section: `Item: ${entityTitle}`,
          status: currentErrors.length > 0 ? 'error' : 'ok',
          buttons_tested: itemButtons,
          duration_ms: Math.round(performance.now() - tItem),
          errors: [...new Set(currentErrors)],
          entity_id: entityId,
          entity_title: entityTitle,
        };
        screens.push(deepResult);
        totalButtonsTested += itemButtons;
        if (onProgress) onProgress([...screens]);
      }
    }
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }

  const okScreens = screens.filter((s) => s.status === 'ok').length;
  const errorScreens = screens.length - okScreens;

  return {
    total_screens: screens.length,
    ok_screens: okScreens,
    error_screens: errorScreens,
    total_buttons_tested: totalButtonsTested,
    duration_ms: Math.round(performance.now() - startedAt),
    screens,
  };
}

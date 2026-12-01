// Interakt search + chat as a Sitecore Content Hub "External component".
//
// Content Hub loads the bundle named in the component's "Path to JS bundle" (or "From asset") as an ES
// module and calls its default export, createExternalRoot(container), once per page render. The object
// returned gets render(context) with the component's Configuration JSON as context.config (and the
// current entity as context.entity on entity pages), and unmount() when the page goes away.
//
// Configuration JSON for the component (every key optional; see DEFAULTS below for what an empty {} gives):
// {
//   "apiBaseUrl": "https://interakt.example",          // where Interakt runs; must be https on the portal
//   "search": { "accessToken": "<search experience token>", "aiSummary": true, "facets": true },
//   "chat":   { "accessToken": "<AI experience token>", "chatTitle": "DAM assistant" },
//   "layout": "side-by-side",                           // side-by-side | stacked | search | chat
//   "theme": "light", "primaryColor": "#1f3a5f", "borderRadius": "10px",
//   "chatHeight": "640px"
// }
// Tokens: the experience's Access tab in the Interakt admin (the demo seed rotates them).
// The portal's origin must be in each experience's allowed origins, or the widgets get 403.

// Defaults from script.txt (the local seed's DAM search and DAM assistant). The component's
// Configuration JSON overrides any of them; an empty configuration ({}) uses these as they are.
const DEFAULTS = {
  apiBaseUrl: 'http://localhost:3000',
  search: { accessToken: '6a8e7d29-29a0-42c9-ab3a-24224ec569ce', aiSummary: true, facets: true },
  chat: { accessToken: '05516f74-04a3-4f10-ad12-0597170ffb1a', chatTitle: 'DAM assistant' },
  layout: 'side-by-side',
  theme: 'light',
  primaryColor: '#1f3a5f',
  borderRadius: '10px',
  chatHeight: '640px',
};

function withDefaults(config) {
  const c = config || {};
  return {
    ...DEFAULTS, ...c,
    search: { ...DEFAULTS.search, ...(c.search || {}) },
    chat: { ...DEFAULTS.chat, ...(c.chat || {}) },
  };
}

let instances = 0;

/** Loads Interakt's widget bundle once per page and resolves when both widgets are available. */
function loadWidgets(apiBaseUrl) {
  if (window.SearchDropinUI && window.ChatDropinUI) return Promise.resolve();
  if (!window.__interaktWidgetsLoading) {
    window.__interaktWidgetsLoading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = apiBaseUrl.replace(/\/+$/, '') + '/embed/v1/widgets.js';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Could not load the Interakt widgets from ' + apiBaseUrl));
      document.head.appendChild(script);
    });
  }
  return window.__interaktWidgetsLoading;
}

function column(id, minHeight) {
  const el = document.createElement('div');
  el.id = id;
  el.style.minWidth = '0';
  el.style.flex = '1 1 0';
  if (minHeight) el.style.height = minHeight;
  return el;
}

/** The inline chat panel sizes to its host; give the shadow host and root the column's height. */
function fillHeight(containerId, tries = 40) {
  const host = document.querySelector('#' + containerId + ' > [data-interakt-widget]');
  const root = host && host.shadowRoot && host.shadowRoot.querySelector('.interakt-root');
  if (!root) return tries > 0 && setTimeout(() => fillHeight(containerId, tries - 1), 100);
  host.style.height = '100%';
  root.style.height = '100%';
}

function showError(container, message) {
  container.innerHTML = '';
  const p = document.createElement('p');
  p.style.cssText = 'padding:12px;border:1px solid #e5a3a3;border-radius:8px;background:#fff5f5;color:#8a1f1f;font:14px system-ui';
  p.textContent = message;
  container.appendChild(p);
}

export default function createExternalRoot(container) {
  const n = ++instances;
  const searchId = 'interakt-search-' + n;
  const chatId = 'interakt-chat-' + n;
  let mounted = false;

  return {
    async render(context) {
      const config = withDefaults(context && context.config);
      const apiBaseUrl = config.apiBaseUrl;
      const layout = config.layout;
      const wantSearch = layout !== 'chat' && config.search && config.search.accessToken;
      const wantChat = layout !== 'search' && config.chat && config.chat.accessToken;
      if (!apiBaseUrl) return showError(container, 'Interakt: set "apiBaseUrl" in the component configuration.');
      if (!wantSearch && !wantChat) return showError(container, 'Interakt: set a search or chat access token in the component configuration.');

      container.innerHTML = '';
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;gap:16px;align-items:stretch;width:100%;' + (layout === 'stacked' ? 'flex-direction:column;' : 'flex-wrap:wrap;');
      container.appendChild(wrap);
      const chatHeight = config.chatHeight;
      if (wantSearch) wrap.appendChild(column(searchId));
      if (wantChat) wrap.appendChild(column(chatId, chatHeight));

      const look = { theme: config.theme, primaryColor: config.primaryColor, borderRadius: config.borderRadius };

      try {
        await loadWidgets(apiBaseUrl);
      } catch (err) {
        return showError(container, err.message);
      }
      mounted = true;

      if (wantSearch) {
        window.SearchDropinUI.init({
          containerId: searchId, accessToken: config.search.accessToken, apiBaseUrl,
          mode: 'inline', aiSummary: config.search.aiSummary !== false, facets: config.search.facets !== false,
          ...look,
        });
      }
      if (wantChat) {
        window.ChatDropinUI.init({
          containerId: chatId, accessToken: config.chat.accessToken, apiBaseUrl,
          launcher: 'inline', chatTitle: config.chat.chatTitle || 'Assistant',
          ...look,
        });
        fillHeight(chatId);
      }
    },

    unmount() {
      if (mounted) {
        try { window.SearchDropinUI && window.SearchDropinUI.destroy(searchId); } catch { /* already gone */ }
        try { window.ChatDropinUI && window.ChatDropinUI.destroy(chatId); } catch { /* already gone */ }
      }
      mounted = false;
      container.innerHTML = '';
    },
  };
}

// For a host that loads the bundle as a classic script instead of a module.
if (typeof window !== 'undefined') window.createExternalRoot = createExternalRoot;

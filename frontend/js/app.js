import { apiClient } from './core/api-client.js';
import { ViewRouter } from './core/view-router.js';
import { createCheckinView } from './features/checkin/checkin-view.js';
import { createSearchView } from './features/search/search-view.js';

function renderBootError(root, error) {
  const section = document.createElement('section');
  section.className = 'card';
  section.style.margin = '40px auto';
  section.style.maxWidth = '680px';

  const body = document.createElement('div');
  body.className = 'card__body';

  const title = document.createElement('h1');
  title.textContent = 'The check-in app could not start';

  const text = document.createElement('p');
  text.textContent = 'Reload the page or restart the server. Technical details:';
  text.style.marginTop = '8px';

  const detail = document.createElement('pre');
  detail.textContent = error instanceof Error ? error.message : String(error);
  detail.style.marginTop = '14px';
  detail.style.whiteSpace = 'pre-wrap';
  detail.style.fontFamily = 'var(--font-mono)';
  detail.style.fontSize = '0.8rem';

  body.append(title, text, detail);
  section.append(body);
  root.replaceChildren(section);
}

function boot() {
  const root = document.querySelector('#view-root');
  const steps = document.querySelector('#workflow-steps');

  const router = new ViewRouter({ root, steps });

  router
    .register(
      'search',
      (props, context) => createSearchView({ ...context, ...props, api: apiClient }),
      { step: 1 },
    )
    .register(
      'checkin',
      (props, context) => createCheckinView({ ...context, ...props, api: apiClient }),
      { step: 2 },
    );

  // Initial load should not steal focus from the document; navigation afterwards does.
  router.navigate('search', {}, { focus: false });
}

try {
  boot();
} catch (error) {
  console.error('[EEMC] Boot failure:', error);
  const root = document.querySelector('#view-root');
  if (root) {
    renderBootError(root, error);
  }
}

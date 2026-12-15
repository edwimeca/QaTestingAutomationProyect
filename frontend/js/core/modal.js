import { qs } from './dom.js';

const ICONS = {
  warning: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      <path d="M12 3.5 2.8 19.2a1.4 1.4 0 0 0 1.2 2.1h16a1.4 1.4 0 0 0 1.2-2.1L12 3.5Z" />
      <path d="M12 9v5" />
      <path d="M12 17.5h.01" />
    </svg>`,
  success: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12.3 2.6 2.6L16.4 9" />
    </svg>`,
};

let modalSequence = 0;
let activeModal = null;

function createActionButton(action, onActivate) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `btn ${action.className ?? 'btn--secondary'}`;
  button.textContent = action.label;

  if (action.testId) {
    button.setAttribute('data-testid', action.testId);
  }

  button.addEventListener('click', () => onActivate(action));
  return button;
}

/**
 * Opens an accessible modal dialog.
 *
 * Returns a close function. The dialog traps keyboard focus, closes on Escape
 * (when dismissible), optionally auto-closes with a visible countdown, and
 * restores focus to the element that opened it.
 */
export function openModal({
  variant = 'warning',
  title,
  description = '',
  content = null,
  actions = [],
  dismissible = true,
  autoCloseSeconds = null,
  countdownFormatter = (seconds) => `Returning to start in ${seconds}...`,
  onClose = null,
} = {}) {
  if (activeModal) {
    activeModal.close('replaced', { silent: true });
  }

  const modalRoot = qs('#modal-root');
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const dialogId = `app-modal-${++modalSequence}`;
  const titleId = `${dialogId}-title`;
  const descriptionId = `${dialogId}-description`;

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('data-testid', 'modal-backdrop');

  const dialog = document.createElement('div');
  dialog.className = `modal modal--${variant}`;
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', titleId);
  dialog.setAttribute('data-testid', 'app-modal');
  if (description) {
    dialog.setAttribute('aria-describedby', descriptionId);
  }

  const header = document.createElement('div');
  header.className = 'modal__header';

  const icon = document.createElement('div');
  icon.className = 'modal__icon';
  icon.innerHTML = ICONS[variant] ?? ICONS.warning;

  const titleElement = document.createElement('h2');
  titleElement.className = 'modal__title';
  titleElement.id = titleId;
  titleElement.textContent = title;

  header.append(icon, titleElement);

  let descriptionElement = null;
  if (description) {
    descriptionElement = document.createElement('p');
    descriptionElement.className = 'modal__description';
    descriptionElement.id = descriptionId;
    descriptionElement.textContent = description;
    header.append(descriptionElement);
  }

  const body = document.createElement('div');
  body.className = 'modal__body';
  if (content instanceof Node) {
    body.append(content);
  } else if (typeof content === 'string' && content) {
    const paragraph = document.createElement('p');
    paragraph.textContent = content;
    body.append(paragraph);
  }
  if (!content) {
    body.hidden = true;
  }

  const footer = document.createElement('div');
  footer.className = 'modal__actions';

  const countdown = document.createElement('p');
  countdown.className = 'modal__countdown';
  countdown.setAttribute('data-testid', 'return-countdown');
  countdown.hidden = true;

  const buttonGroup = document.createElement('div');
  buttonGroup.className = 'modal__buttons';

  footer.append(countdown, buttonGroup);
  dialog.append(header, body, footer);
  backdrop.append(dialog);

  let closed = false;
  let countdownTimer = null;
  let remainingSeconds = autoCloseSeconds;

  function close(reason = 'close', { silent = false } = {}) {
    if (closed) {
      return;
    }
    closed = true;

    if (countdownTimer) {
      window.clearInterval(countdownTimer);
      countdownTimer = null;
    }

    backdrop.remove();
    document.body.classList.remove('modal-open');
    document.removeEventListener('keydown', handleKeydown, true);

    if (activeModal === controller) {
      activeModal = null;
    }

    if (previousFocus?.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }

    if (!silent && typeof onClose === 'function') {
      onClose(reason);
    }
  }

  function handleAction(action) {
    action.onClick?.();
    close(action.reason ?? 'action');
  }

  const normalizedActions = actions.length > 0 ? actions : [{ label: 'Close', className: 'btn--primary', reason: 'close' }];

  for (const action of normalizedActions) {
    buttonGroup.append(
      createActionButton(action, handleAction),
    );
  }

  function getFocusableElements() {
    return Array.from(
      dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
    ).filter((element) => !element.disabled && element.getClientRects().length > 0);
  }

  function handleKeydown(event) {
    if (event.key === 'Escape' && dismissible) {
      event.preventDefault();
      close('dismiss');
      return;
    }

    if (event.key !== 'Tab') {
      return;
    }

    const focusable = getFocusableElements();
    if (focusable.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (event.shiftKey && (active === first || !dialog.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  const controller = {
    close,
    element: backdrop,
  };

  activeModal = controller;
  modalRoot.append(backdrop);
  document.body.classList.add('modal-open');
  document.addEventListener('keydown', handleKeydown, true);

  if (dismissible) {
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) {
        close('backdrop');
      }
    });
  }

  if (autoCloseSeconds && autoCloseSeconds > 0) {
    countdown.hidden = false;
    countdown.textContent = countdownFormatter(remainingSeconds);

    countdownTimer = window.setInterval(() => {
      remainingSeconds -= 1;

      if (remainingSeconds <= 0) {
        close('timeout');
        return;
      }

      countdown.textContent = countdownFormatter(remainingSeconds);
    }, 1000);
  }

  const firstAction = buttonGroup.querySelector('button');
  if (firstAction) {
    firstAction.focus({ preventScroll: true });
  } else {
    dialog.setAttribute('tabindex', '-1');
    dialog.focus({ preventScroll: true });
  }

  return controller;
}

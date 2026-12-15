import { INACTIVITY_TIMEOUT_MS, INACTIVITY_WARNING_SECONDS } from '../../core/constants.js';

/**
 * Deadline-based inactivity timer.
 *
 * The visible countdown updates once per second, while a short internal tick
 * ensures expiry is never more than a fraction of a second late. Every
 * meaningful interaction calls reset(), which restores the full duration.
 */
export class InactivityTimer {
  #panel;
  #countdown;
  #trackBar;
  #progressbar;
  #timeoutMs;
  #warningSeconds;
  #onExpire;
  #deadline = 0;
  #interval = null;

  constructor({
    panel,
    countdown,
    trackBar,
    progressbar,
    timeoutMs = INACTIVITY_TIMEOUT_MS,
    warningSeconds = INACTIVITY_WARNING_SECONDS,
    onExpire,
  }) {
    this.#panel = panel;
    this.#countdown = countdown;
    this.#trackBar = trackBar;
    this.#progressbar = progressbar;
    this.#timeoutMs = timeoutMs;
    this.#warningSeconds = warningSeconds;
    this.#onExpire = onExpire;
  }

  get isRunning() {
    return this.#interval !== null;
  }

  start() {
    this.stop();
    this.#deadline = Date.now() + this.#timeoutMs;
    this.#render(Math.ceil(this.#timeoutMs / 1000));
    this.#interval = window.setInterval(() => this.#tick(), 250);
  }

  reset() {
    if (!this.isRunning) {
      return;
    }

    this.#deadline = Date.now() + this.#timeoutMs;
    this.#render(Math.ceil(this.#timeoutMs / 1000));
  }

  stop() {
    if (this.#interval !== null) {
      window.clearInterval(this.#interval);
      this.#interval = null;
    }
  }

  #tick() {
    const remainingMs = Math.max(0, this.#deadline - Date.now());
    const remainingSeconds = Math.ceil(remainingMs / 1000);

    this.#render(remainingSeconds);

    if (remainingMs <= 0) {
      this.stop();
      this.#onExpire?.();
    }
  }

  #render(remainingSeconds) {
    const totalSeconds = Math.ceil(this.#timeoutMs / 1000);
    const clampedSeconds = Math.max(0, Math.min(remainingSeconds, totalSeconds));
    const percentage = (clampedSeconds / totalSeconds) * 100;

    this.#countdown.textContent = `${clampedSeconds}s remaining`;
    this.#countdown.dataset.remainingSeconds = String(clampedSeconds);
    this.#trackBar.style.width = `${percentage}%`;
    this.#progressbar.setAttribute('aria-valuenow', String(clampedSeconds));
    this.#panel.classList.toggle('is-warning', clampedSeconds <= this.#warningSeconds);
  }
}

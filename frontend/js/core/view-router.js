import { prefersReducedMotion } from './dom.js';

/**
 * Minimal view router.
 *
 * Each registered factory receives (props, context) and must return:
 *   { element, title?, mount?(), destroy?() }
 *
 * New screens can be added by registering a factory and adding a matching
 * workflow step in index.html; existing views do not need to change.
 */
export class ViewRouter {
  #root;
  #steps;
  #views = new Map();
  #current = null;

  constructor({ root, steps }) {
    if (!(root instanceof HTMLElement)) {
      throw new Error('ViewRouter requires a valid root element.');
    }
    if (!(steps instanceof HTMLElement)) {
      throw new Error('ViewRouter requires a valid workflow steps element.');
    }

    this.#root = root;
    this.#steps = steps;
    this.navigate = this.navigate.bind(this);
    this.setWorkflowStep = this.setWorkflowStep.bind(this);
  }

  register(name, factory, { step = 1 } = {}) {
    if (typeof factory !== 'function') {
      throw new TypeError(`View factory for "${name}" must be a function.`);
    }

    this.#views.set(name, { factory, step });
    return this;
  }

  navigate(name, props = {}, { focus = true } = {}) {
    const entry = this.#views.get(name);
    if (!entry) {
      throw new Error(`No view is registered with the name "${name}".`);
    }

    const instance = entry.factory(props, {
      navigate: this.navigate,
      setWorkflowStep: this.setWorkflowStep,
    });

    if (!instance || !(instance.element instanceof Element)) {
      throw new Error(`View "${name}" did not return a valid element.`);
    }

    if (this.#current?.destroy) {
      this.#current.destroy();
    }

    this.#root.replaceChildren(instance.element);
    this.#current = instance;

    document.title = instance.title ? `${instance.title} · EEMC Airline` : 'EEMC Airline · Web Check-in';
    this.setWorkflowStep(entry.step);

    if (instance.mount) {
      instance.mount();
    }

    if (focus) {
      const heading = instance.element.querySelector('h1');
      if (heading) {
        if (!heading.hasAttribute('tabindex')) {
          heading.setAttribute('tabindex', '-1');
        }
        heading.focus({ preventScroll: true });
      }
    }

    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });

    return instance;
  }

  setWorkflowStep(activeStep) {
    const steps = Array.from(this.#steps.querySelectorAll('[data-step]'));

    steps.forEach((stepElement) => {
      const step = Number(stepElement.dataset.step);
      const isCurrent = step === activeStep;
      const isComplete = step < activeStep;

      stepElement.classList.toggle('is-current', isCurrent);
      stepElement.classList.toggle('is-complete', isComplete);

      if (isCurrent) {
        stepElement.setAttribute('aria-current', 'step');
      } else {
        stepElement.removeAttribute('aria-current');
      }
    });
  }
}

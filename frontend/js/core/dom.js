/** Small DOM helpers shared by views. */
export function qs(selector, root = document) {
  const element = root.querySelector(selector);
  if (!element) {
    throw new Error(`Expected element for selector "${selector}" was not found.`);
  }
  return element;
}

export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function setFieldError(input, errorElement, message) {
  input.setAttribute('aria-invalid', 'true');
  errorElement.textContent = message;
  errorElement.hidden = false;
}

export function clearFieldError(input, errorElement) {
  input.removeAttribute('aria-invalid');
  errorElement.textContent = '';
  errorElement.hidden = true;
}

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

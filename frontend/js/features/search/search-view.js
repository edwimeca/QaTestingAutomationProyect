import { MESSAGES } from '../../core/constants.js';
import { qs, qsa, setFieldError, clearFieldError } from '../../core/dom.js';
import { openModal } from '../../core/modal.js';

const WARNING_ICON = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d="M12 3.5 2.8 19.2a1.4 1.4 0 0 0 1.2 2.1h16a1.4 1.4 0 0 0 1.2-2.1L12 3.5Z" />
    <path d="M12 9v5" />
    <path d="M12 17.5h.01" />
  </svg>`;

const SUCCESS_ICON = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="9" />
    <path d="m8 12.3 2.6 2.6L16.4 9" />
  </svg>`;

function createNotice(notice) {
  const tone = notice.tone === 'success' ? 'success' : 'warning';
  const container = document.createElement('div');
  container.className = `notice notice--${tone}`;
  container.setAttribute('role', 'status');
  container.setAttribute('data-testid', 'search-notice');

  const icon = document.createElement('span');
  icon.className = 'notice__icon';
  icon.innerHTML = tone === 'success' ? SUCCESS_ICON : WARNING_ICON;

  const content = document.createElement('div');
  content.className = 'notice__content';

  const title = document.createElement('p');
  title.className = 'notice__title';
  title.textContent = notice.title;

  const text = document.createElement('p');
  text.className = 'notice__text';
  text.textContent = notice.message;

  content.append(title, text);

  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'btn btn--ghost btn--sm';
  dismiss.textContent = 'Dismiss';
  dismiss.addEventListener('click', () => container.remove());

  container.append(icon, content, dismiss);
  return container;
}

export function createSearchView({ api, navigate, notice = null }) {
  const element = document.createElement('section');
  element.className = 'view search-view';
  element.setAttribute('aria-labelledby', 'search-title');
  element.innerHTML = `
    <div class="search-notice-slot" data-testid="search-notice-slot"></div>

    <div class="search-hero">
      <div class="search-hero__content">
        <p class="eyebrow">Fly easy with EEMC</p>
        <h1 class="search-hero__title" id="search-title">Web check-in</h1>
        <p class="search-hero__text">
          Retrieve your booking, choose your seat, and receive your boarding pass by email.
          Everything in one calm, guided flow.
        </p>
        <ul class="search-hero__facts" aria-label="Check-in highlights">
          <li>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
            Under a minute
          </li>
          <li>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3 4.5 6v5.5c0 4.6 3.2 7.7 7.5 9.5 4.3-1.8 7.5-4.9 7.5-9.5V6L12 3Z" /><path d="m9 12 2 2 4-4" /></svg>
            Secure lookup
          </li>
          <li>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 7h11v10H3z" /><path d="M14 10h4l3 3v4h-7" /><circle cx="7" cy="18" r="1.5" /><circle cx="17.5" cy="18" r="1.5" /></svg>
            Bags on request
          </li>
        </ul>
      </div>
      <div class="search-hero__art" aria-hidden="true">
        <svg viewBox="0 0 280 190" fill="none" width="280" height="190" focusable="false">
          <path d="M20 150C58 74 166 42 252 84" stroke="rgba(255,255,255,0.28)" stroke-width="2" stroke-dasharray="5 8" stroke-linecap="round" />
          <circle cx="20" cy="150" r="6" fill="#f0b94a" />
          <circle cx="252" cy="84" r="6" fill="rgba(255,255,255,0.55)" />
          <circle cx="152" cy="70" r="48" stroke="rgba(255,255,255,0.14)" stroke-width="1" />
          <circle cx="152" cy="70" r="68" stroke="rgba(255,255,255,0.08)" stroke-width="1" />
          <g transform="translate(138 92) rotate(18)">
            <path d="M20 0c2.3 0 3.8 2.2 3.8 5.6v11.2l16.7 10v4.7l-16.7-5v10.1l4.8 3.8v4.1L20 42.7l-8.6 1.8v-4.1l4.8-3.8V26.5l-16.7 5v-4.7l16.7-10V5.6C16.2 2.2 17.7 0 20 0Z" fill="#f0b94a" />
          </g>
        </svg>
      </div>
    </div>

    <div class="search-layout">
      <section class="card search-card" aria-labelledby="search-form-title">
        <div class="card__body">
          <p class="eyebrow">Step 1</p>
          <h2 class="search-card__title" id="search-form-title">Find your booking</h2>
          <p class="search-card__intro">Enter the booking reference and surname exactly as shown on your itinerary.</p>

          <form class="search-form" id="booking-search-form" novalidate>
            <div class="field">
              <label class="field__label" for="booking-reference">Booking reference (PNR)</label>
              <input
                class="text-input"
                id="booking-reference"
                name="bookingReference"
                type="text"
                autocomplete="off"
                spellcheck="false"
                maxlength="12"
                placeholder="e.g. REF100"
                required
                aria-describedby="booking-reference-hint booking-reference-error"
              />
              <p class="field__hint" id="booking-reference-hint">Try REF100 to start the check-in flow.</p>
              <p class="field__error" id="booking-reference-error" hidden></p>
            </div>

            <div class="field">
              <label class="field__label" for="passenger-surname">Surname</label>
              <input
                class="text-input"
                id="passenger-surname"
                name="surname"
                type="text"
                autocomplete="off"
                spellcheck="false"
                maxlength="40"
                placeholder="e.g. Passenger"
                required
                aria-describedby="passenger-surname-error"
              />
              <p class="field__error" id="passenger-surname-error" hidden></p>
            </div>

            <div class="form-actions">
              <button class="btn btn--primary btn--lg" id="search-button" type="submit">
                <span class="spinner" data-testid="search-spinner" aria-hidden="true" hidden></span>
                <span class="btn__label">Search</span>
              </button>
              <p class="form-status" id="search-status" role="status" aria-live="polite"></p>
            </div>
          </form>
        </div>
      </section>

      <aside class="card test-data-card" aria-labelledby="test-data-title">
        <div class="card__body">
          <p class="eyebrow">QA test data</p>
          <h2 class="test-data-card__title" id="test-data-title">Sample bookings</h2>
          <p class="search-card__intro">Select a passenger to fill the form automatically.</p>

          <ul class="test-data-list">
            <li>
              <button class="sample-booking" type="button" data-booking-reference="REF100" data-surname="Passenger">
                <span class="sample-booking__main">
                  <span class="sample-booking__ref">REF100</span>
                  <span class="sample-booking__name">Passenger</span>
                </span>
                <span class="badge badge--success">Eligible</span>
              </button>
            </li>
            <li>
              <button class="sample-booking" type="button" data-booking-reference="REF200" data-surname="Gomez">
                <span class="sample-booking__main">
                  <span class="sample-booking__ref">REF200</span>
                  <span class="sample-booking__name">Gomez</span>
                </span>
                <span class="badge badge--warning">Checked in</span>
              </button>
            </li>
            <li>
              <button class="sample-booking" type="button" data-booking-reference="REF300" data-surname="Smith">
                <span class="sample-booking__main">
                  <span class="sample-booking__ref">REF300</span>
                  <span class="sample-booking__name">Smith</span>
                </span>
                <span class="badge badge--success">Eligible</span>
              </button>
            </li>
          </ul>

          <p class="test-data-note">
            <strong>Stateful test data:</strong> REF100 and REF300 start eligible and become checked
            in after a successful flow. REF200 is seeded as already checked in. Run
            <code>npm run db:reset</code> to restore the fixtures.
          </p>
        </div>
      </aside>
    </div>
  `;

  const form = qs('#booking-search-form', element);
  const referenceInput = qs('#booking-reference', element);
  const surnameInput = qs('#passenger-surname', element);
  const referenceError = qs('#booking-reference-error', element);
  const surnameError = qs('#passenger-surname-error', element);
  const searchButton = qs('#search-button', element);
  const searchSpinner = qs('[data-testid="search-spinner"]', element);
  const searchLabel = qs('.btn__label', searchButton);
  const searchStatus = qs('#search-status', element);
  const noticeSlot = qs('[data-testid="search-notice-slot"]', element);

  let submitting = false;

  if (notice) {
    noticeSlot.append(createNotice(notice));
  }

  function setLoading(isLoading) {
    submitting = isLoading;
    searchButton.disabled = isLoading;
    searchButton.setAttribute('aria-busy', String(isLoading));
    searchSpinner.hidden = !isLoading;
    searchLabel.textContent = isLoading ? 'Searching...' : 'Search';
    searchStatus.textContent = isLoading ? 'Looking up your booking...' : '';
  }

  function clearErrors() {
    clearFieldError(referenceInput, referenceError);
    clearFieldError(surnameInput, surnameError);
  }

  function showLookupError(error) {
    let title = 'Unable to search booking';
    let description = error.message || 'Something went wrong while looking up your booking. Please try again.';

    if (error.code === 'PASSENGER_NOT_FOUND') {
      title = error.message || MESSAGES.passengerNotFound;
      description = 'We could not find a booking with that reference and surname. Review the details and try again.';
    } else if (error.code === 'PASSENGER_ALREADY_CHECKED_IN') {
      title = error.message || MESSAGES.alreadyCheckedIn;
      description = 'This booking has already completed web check-in and cannot be checked in again.';
    }

    openModal({
      variant: 'warning',
      title,
      description,
      actions: [
        {
          label: 'Close',
          className: 'btn--primary',
          testId: 'warning-close',
          reason: 'close',
        },
      ],
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (submitting) {
      return;
    }

    clearErrors();
    searchStatus.textContent = '';

    const bookingReference = referenceInput.value.trim();
    const surname = surnameInput.value.trim();
    let firstInvalid = null;

    if (!bookingReference) {
      setFieldError(referenceInput, referenceError, 'Enter your booking reference.');
      firstInvalid = referenceInput;
    }

    if (!surname) {
      setFieldError(surnameInput, surnameError, 'Enter the passenger surname.');
      firstInvalid ??= surnameInput;
    }

    if (firstInvalid) {
      searchStatus.textContent = 'Review the highlighted fields.';
      firstInvalid.focus();
      return;
    }

    setLoading(true);

    try {
      const booking = await api.searchBooking({ bookingReference, surname });
      navigate('checkin', { booking });
    } catch (error) {
      searchStatus.textContent = '';
      showLookupError(error);
    } finally {
      if (element.isConnected) {
        setLoading(false);
      }
    }
  }

  form.addEventListener('submit', handleSubmit);

  referenceInput.addEventListener('input', () => {
    clearFieldError(referenceInput, referenceError);
    if (searchStatus.textContent.startsWith('Sample booking')) {
      searchStatus.textContent = '';
    }
  });

  surnameInput.addEventListener('input', () => {
    clearFieldError(surnameInput, surnameError);
    if (searchStatus.textContent.startsWith('Sample booking')) {
      searchStatus.textContent = '';
    }
  });

  qsa('.sample-booking', element).forEach((button) => {
    button.addEventListener('click', () => {
      referenceInput.value = button.dataset.bookingReference;
      surnameInput.value = button.dataset.surname;
      clearErrors();
      searchStatus.textContent = `Sample booking ${button.dataset.bookingReference} loaded.`;
      searchButton.focus();
    });
  });

  return {
    element,
    title: 'Web Check-in',
  };
}

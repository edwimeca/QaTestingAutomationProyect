import {
  BAGGAGE_OPTIONS,
  CONFIRMATION_AUTO_RETURN_SECONDS,
  MESSAGES,
  SEAT_LETTERS,
  SEAT_ROWS,
} from '../../core/constants.js';
import { clearFieldError, qs, qsa, setFieldError } from '../../core/dom.js';
import { openModal } from '../../core/modal.js';
import { InactivityTimer } from './inactivity-timer.js';

function buildSeatOptions() {
  return SEAT_ROWS.map((row) => `<option value="${row}">${row}</option>`).join('');
}

function buildLetterOptions() {
  return SEAT_LETTERS.map((letter) => `<option value="${letter}">${letter}</option>`).join('');
}

function buildBaggageOptions() {
  return BAGGAGE_OPTIONS.map(
    (option, index) => `
      <label class="choice-card">
        <input
          class="choice-card__input"
          type="radio"
          name="baggage"
          value="${option.code}"
          ${index === 0 ? 'checked' : ''}
        />
        <span>
          <span class="choice-card__title">${option.label}</span>
          <span class="choice-card__meta">${option.description}</span>
        </span>
        <span class="choice-card__price">Included</span>
      </label>`,
  ).join('');
}

function createConfirmationContent({ passenger, checkIn }) {
  const content = document.createElement('div');
  content.innerHTML = `
    <div class="confirmation-seat">
      <div>
        <p class="confirmation-seat__label">Confirmed seat</p>
        <p class="confirmation-seat__flight" data-testid="confirmed-flight"></p>
      </div>
      <p class="confirmation-seat__code" data-testid="confirmed-seat"></p>
    </div>
    <p class="boarding-pass-note" data-testid="boarding-pass-note"></p>
    <ul class="confirmation-list">
      <li>
        <span class="meta-label">Passenger</span>
        <span class="meta-value" data-field="passenger"></span>
      </li>
      <li>
        <span class="meta-label">Booking reference</span>
        <span class="meta-value" data-field="reference"></span>
      </li>
      <li>
        <span class="meta-label">Confirmation code</span>
        <span class="meta-value" data-testid="confirmation-code" data-field="code"></span>
      </li>
      <li>
        <span class="meta-label">Baggage</span>
        <span class="meta-value" data-field="baggage"></span>
      </li>
    </ul>
  `;

  content.querySelector('[data-testid="confirmed-flight"]').textContent = `Flight ${passenger.flightNumber}`;
  content.querySelector('[data-testid="confirmed-seat"]').textContent = checkIn.seat.label;
  content.querySelector('[data-testid="boarding-pass-note"]').textContent =
    `Your boarding pass will be sent to ${checkIn.boardingPass.deliveryEmail}.`;
  content.querySelector('[data-field="passenger"]').textContent = passenger.fullName;
  content.querySelector('[data-field="reference"]').textContent = passenger.bookingReference;
  content.querySelector('[data-field="code"]').textContent = checkIn.confirmationCode;
  content.querySelector('[data-field="baggage"]').textContent = checkIn.baggage?.label ?? 'Personal item only';

  return content;
}

export function createCheckinView({ api, navigate, setWorkflowStep, booking }) {
  const { passenger, seatAssignment } = booking;
  const element = document.createElement('section');
  element.className = 'view checkin-view';
  element.setAttribute('aria-labelledby', 'checkin-title');
  element.innerHTML = `
    <div class="checkin-heading">
      <div class="checkin-heading__copy">
        <p class="eyebrow">Step 2 of 3</p>
        <h1 id="checkin-title">Seat selection &amp; check-in</h1>
        <p class="checkin-heading__text">
          Review your trip, keep or change your seat, and accept the travel policies.
          For security, this page closes after 60 seconds without activity.
        </p>
      </div>

      <aside class="session-panel" id="session-panel" aria-label="Session inactivity status" data-testid="session-panel">
        <div class="session-panel__heading">
          <span class="session-panel__label">
            <span class="session-dot" aria-hidden="true"></span>
            Session status
          </span>
          <span class="session-timer" id="session-countdown" role="timer" aria-atomic="true">60s remaining</span>
        </div>
        <div
          class="session-track"
          id="session-progress"
          role="progressbar"
          aria-label="Time remaining before inactivity timeout"
          aria-valuemin="0"
          aria-valuemax="60"
          aria-valuenow="60"
        >
          <span class="session-track__bar" id="session-progress-bar"></span>
        </div>
        <p class="session-hint">The timer resets with each interaction. An inactive session returns to search.</p>
      </aside>
    </div>

    <form class="checkin-form" id="checkin-form" novalidate aria-label="Web check-in form">
      <div class="checkin-layout">
        <section class="card summary-card" aria-labelledby="summary-title">
          <div class="summary-card__top">
            <div>
              <p class="eyebrow">Passenger &amp; flight</p>
              <h2 class="passenger-name" id="summary-title" data-testid="passenger-name"></h2>
              <p class="summary-card__flight">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                  <path d="M2.5 16.5 21.5 7l-3 10.5-6.2-1.5-2.8 3-.8-4.4-6.2-2.1Z" />
                  <path d="m9.5 12 6-2.5" />
                </svg>
                Trip summary
              </p>
            </div>
            <span class="badge badge--success">Eligible to check in</span>
          </div>

          <dl class="summary-grid">
            <div class="summary-item">
              <dt class="summary-item__term">Booking reference</dt>
              <dd class="summary-item__value summary-item__value--mono" id="summary-reference" data-testid="summary-reference"></dd>
            </div>
            <div class="summary-item">
              <dt class="summary-item__term">Flight number</dt>
              <dd class="summary-item__value" id="summary-flight"></dd>
            </div>
            <div class="summary-item">
              <dt class="summary-item__term">Route</dt>
              <dd class="summary-item__value" id="summary-route"></dd>
            </div>
            <div class="summary-item summary-item--wide">
              <dt class="summary-item__term">Registered email</dt>
              <dd class="summary-item__value" id="summary-email"></dd>
            </div>
          </dl>
        </section>

        <section class="card seat-card" aria-labelledby="seat-title">
          <div class="seat-card__header">
            <div>
              <p class="eyebrow">Seat selection</p>
              <h2 id="seat-title">Choose your seat</h2>
            </div>
            <span class="badge badge--info">Randomly assigned</span>
          </div>

          <div class="seat-showcase">
            <div>
              <label class="seat-showcase__label" for="assigned-seat">Assigned seat</label>
              <p class="seat-showcase__seat">Seat for this flight</p>
            </div>
            <output
              class="seat-code"
              id="assigned-seat"
              for="seat-row seat-letter"
              aria-live="polite"
              aria-atomic="true"
              data-testid="assigned-seat"
            ></output>
          </div>

          <div class="seat-controls">
            <div class="field">
              <label class="field__label" for="seat-row">Row</label>
              <select class="select-input" id="seat-row" name="seatRow" aria-describedby="seat-hint">
                ${buildSeatOptions()}
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="seat-letter">Seat</label>
              <select class="select-input" id="seat-letter" name="seatLetter" aria-describedby="seat-hint">
                ${buildLetterOptions()}
              </select>
            </div>
          </div>
          <p class="seat-note" id="seat-hint">Rows 1-9 and seats A-C. The assigned seat updates instantly.</p>
        </section>

        <section class="card extras-card" aria-labelledby="extras-title">
          <div class="extras-card__header">
            <div>
              <p class="eyebrow">Optional</p>
              <h2 id="extras-title">Baggage &amp; extras</h2>
            </div>
          </div>

          <fieldset class="option-group">
            <legend class="option-group__legend">Baggage</legend>
            ${buildBaggageOptions()}
          </fieldset>

          <div class="field frequent-flyer-field">
            <label class="field__label" for="frequent-flyer">
              Frequent flyer number
              <span class="optional-tag">(optional)</span>
            </label>
            <input
              class="text-input"
              id="frequent-flyer"
              name="frequentFlyerNumber"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              maxlength="20"
              autocomplete="off"
              placeholder="e.g. 123456"
              aria-describedby="frequent-flyer-hint frequent-flyer-error"
            />
            <p class="field__hint" id="frequent-flyer-hint">Digits only. Leave blank if you are not enrolled.</p>
            <p class="field__error" id="frequent-flyer-error" hidden></p>
          </div>
        </section>

        <section class="card policy-card" aria-labelledby="policy-title">
          <div class="policy-card__header">
            <div>
              <p class="eyebrow">Required</p>
              <h2 class="policy-card__title" id="policy-title">Travel policies</h2>
            </div>
            <span class="badge badge--gold">Safety</span>
          </div>
          <p class="policy-card__text">Please review the restrictions before completing your check-in.</p>

          <details class="policy-details">
            <summary>Travel policies &amp; dangerous goods</summary>
            <div class="policy-details__content">
              <p>For the safety of everyone on board, the following items are not allowed in carry-on baggage:</p>
              <ul>
                <li>Sharp objects such as knives, scissors, and tools.</li>
                <li>Flammable liquids, aerosols, and explosive materials.</li>
                <li>Loose or spare lithium batteries outside approved devices.</li>
                <li>Weapons, self-defense items, and any object prohibited by aviation authorities.</li>
              </ul>
              <p>Pack medicines and valuables in your personal item. Ask an EEMC agent if you are unsure.</p>
            </div>
          </details>

          <label class="policy-checkbox" for="accept-policies">
            <input id="accept-policies" name="acceptedPolicies" type="checkbox" required />
            <span class="policy-checkbox__text">
              <strong>I accept the travel policies</strong> and confirm that I am not carrying
              sharp objects, flammable liquids, or other prohibited dangerous goods.
            </span>
          </label>
        </section>

        <div class="checkin-actions">
          <div>
            <p class="checkin-actions__title">Ready to check in?</p>
            <p class="checkin-actions__hint" id="checkin-hint" data-ready="false">
              Accept the travel policies to enable check-in.
            </p>
            <p class="form-status" id="checkin-status" role="status" aria-live="polite"></p>
          </div>
          <button
            class="btn btn--primary btn--lg checkin-actions__button"
            id="checkin-button"
            type="submit"
            disabled
            aria-describedby="checkin-hint"
            data-testid="checkin-submit"
          >
            <span class="spinner" data-testid="checkin-spinner" aria-hidden="true" hidden></span>
            <span class="btn__label">Check-in</span>
          </button>
        </div>
      </div>
    </form>
  `;

  const summaryTitle = qs('#summary-title', element);
  const summaryReference = qs('#summary-reference', element);
  const summaryFlight = qs('#summary-flight', element);
  const summaryRoute = qs('#summary-route', element);
  const summaryEmail = qs('#summary-email', element);
  const seatRowSelect = qs('#seat-row', element);
  const seatLetterSelect = qs('#seat-letter', element);
  const seatDisplay = qs('#assigned-seat', element);
  const form = qs('#checkin-form', element);
  const policyCheckbox = qs('#accept-policies', element);
  const frequentFlyerInput = qs('#frequent-flyer', element);
  const frequentFlyerError = qs('#frequent-flyer-error', element);
  const checkinButton = qs('#checkin-button', element);
  const checkinSpinner = qs('[data-testid="checkin-spinner"]', element);
  const checkinLabel = qs('.btn__label', checkinButton);
  const checkinHint = qs('#checkin-hint', element);
  const checkinStatus = qs('#checkin-status', element);
  const sessionPanel = qs('#session-panel', element);
  const sessionCountdown = qs('#session-countdown', element);
  const sessionProgress = qs('#session-progress', element);
  const sessionProgressBar = qs('#session-progress-bar', element);

  summaryTitle.textContent = passenger.fullName;
  summaryReference.textContent = passenger.bookingReference;
  summaryFlight.textContent = passenger.flightNumber;
  summaryRoute.textContent = passenger.route;
  summaryEmail.textContent = passenger.email;

  const initialRow = SEAT_ROWS.includes(Number(seatAssignment?.row)) ? String(seatAssignment.row) : String(SEAT_ROWS[0]);
  const initialLetter = SEAT_LETTERS.includes(seatAssignment?.letter) ? seatAssignment.letter : SEAT_LETTERS[0];
  seatRowSelect.value = initialRow;
  seatLetterSelect.value = initialLetter;

  function selectedSeat() {
    return {
      row: Number(seatRowSelect.value),
      letter: seatLetterSelect.value,
      label: `${seatRowSelect.value}${seatLetterSelect.value}`,
    };
  }

  function syncSeatDisplay() {
    const seat = selectedSeat();
    seatDisplay.textContent = seat.label;
    seatDisplay.setAttribute('value', seat.label);
  }

  syncSeatDisplay();
  seatRowSelect.addEventListener('change', syncSeatDisplay);
  seatLetterSelect.addEventListener('change', syncSeatDisplay);

  let submitting = false;
  let completed = false;

  function syncSubmitState() {
    if (submitting) {
      return;
    }

    const accepted = policyCheckbox.checked;
    checkinButton.disabled = !accepted;
    checkinHint.dataset.ready = String(accepted);
    checkinHint.textContent = accepted
      ? 'Travel policies accepted. Check-in is ready.'
      : 'Accept the travel policies to enable check-in.';
  }

  function setControlsDisabled(disabled) {
    qsa('input, select, button', form).forEach((control) => {
      control.disabled = disabled;
    });

    if (!disabled) {
      syncSubmitState();
    }
  }

  function validateFrequentFlyer() {
    const value = frequentFlyerInput.value.trim();

    if (value && !/^\d+$/.test(value)) {
      setFieldError(frequentFlyerInput, frequentFlyerError, 'Frequent flyer number must contain digits only.');
      return { valid: false, value: null };
    }

    clearFieldError(frequentFlyerInput, frequentFlyerError);
    return { valid: true, value: value || null };
  }

  frequentFlyerInput.addEventListener('input', () => {
    clearFieldError(frequentFlyerInput, frequentFlyerError);
    if (checkinStatus.textContent === 'Review the highlighted fields.') {
      checkinStatus.textContent = '';
    }
  });

  frequentFlyerInput.addEventListener('blur', validateFrequentFlyer);

  policyCheckbox.addEventListener('change', syncSubmitState);

  const inactivityTimer = new InactivityTimer({
    panel: sessionPanel,
    countdown: sessionCountdown,
    trackBar: sessionProgressBar,
    progressbar: sessionProgress,
    onExpire: () => {
      navigate('search', {
        notice: {
          tone: 'warning',
          title: MESSAGES.sessionExpired,
          message:
            'For your security, the check-in page was closed after 60 seconds without activity. Your search details have been cleared.',
        },
      });
    },
  });

  const activityEvents = ['pointerdown', 'keydown', 'input', 'change'];
  const handleActivity = () => {
    inactivityTimer.reset();
  };

  function showCheckInError(error) {
    let title = 'Unable to complete check-in';
    let description = error.message || 'Something went wrong while confirming your check-in. Please try again.';

    if (error.code === 'PASSENGER_NOT_FOUND') {
      title = error.message || MESSAGES.passengerNotFound;
      description = 'We could not find this booking anymore. Return to search and try again.';
    } else if (error.code === 'PASSENGER_ALREADY_CHECKED_IN') {
      title = error.message || MESSAGES.alreadyCheckedIn;
      description = 'This booking has already completed web check-in.';
    }

    checkinSpinner.hidden = true;
    checkinLabel.textContent = 'Check-in';
    checkinButton.setAttribute('aria-busy', 'false');
    checkinStatus.textContent = '';

    openModal({
      variant: 'warning',
      title,
      description,
      dismissible: true,
      actions: [
        {
          label: 'Close',
          className: 'btn--primary',
          testId: 'warning-close',
          reason: 'close',
        },
      ],
      onClose: () => {
        if (!element.isConnected) {
          return;
        }

        submitting = false;
        setControlsDisabled(false);
        inactivityTimer.start();
      },
    });
  }

  function showConfirmation(result) {
    const checkIn = result.checkIn;
    const content = createConfirmationContent({ passenger, checkIn });

    setWorkflowStep(3);

    openModal({
      variant: 'success',
      title: 'Check-in successful',
      description: 'Your seat is confirmed and your boarding pass is ready to be delivered.',
      content,
      dismissible: true,
      autoCloseSeconds: CONFIRMATION_AUTO_RETURN_SECONDS,
      actions: [
        {
          label: 'Accept',
          className: 'btn--primary',
          testId: 'confirm-accept',
          reason: 'accept',
        },
      ],
      onClose: () => {
        navigate('search', {
          notice: {
            tone: 'success',
            title: 'Check-in complete',
            message: `Seat ${checkIn.seat.label} is confirmed for ${passenger.fullName}. Booking ${passenger.bookingReference} remains ready for another run whenever you need it.`,
          },
        });
      },
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (submitting || completed || !policyCheckbox.checked) {
      return;
    }

    const flyer = validateFrequentFlyer();
    if (!flyer.valid) {
      checkinStatus.textContent = 'Review the highlighted fields.';
      frequentFlyerInput.focus();
      return;
    }

    const seat = selectedSeat();
    const baggage = qs('input[name="baggage"]:checked', form)?.value ?? BAGGAGE_OPTIONS[0].code;

    const payload = {
      bookingReference: passenger.bookingReference,
      surname: passenger.surname,
      seat: { row: seat.row, letter: seat.letter },
      baggage,
      acceptedPolicies: policyCheckbox.checked,
    };

    if (flyer.value) {
      payload.frequentFlyerNumber = flyer.value;
    }

    submitting = true;
    inactivityTimer.stop();

    setControlsDisabled(true);
    checkinButton.disabled = true;
    checkinSpinner.hidden = false;
    checkinButton.setAttribute('aria-busy', 'true');
    checkinLabel.textContent = 'Checking in...';
    checkinHint.dataset.ready = 'false';
    checkinHint.textContent = 'Please wait while we confirm your check-in.';
    checkinStatus.textContent = 'Confirming your seat and boarding pass...';

    try {
      const result = await api.checkIn(payload);
      completed = true;
      checkinSpinner.hidden = true;
      checkinButton.setAttribute('aria-busy', 'false');
      checkinLabel.textContent = 'Check-in';
      checkinStatus.textContent = '';
      showConfirmation(result);
    } catch (error) {
      showCheckInError(error);
    }
  }

  form.addEventListener('submit', handleSubmit);

  syncSubmitState();

  return {
    element,
    title: 'Seat selection & check-in',
    mount() {
      activityEvents.forEach((eventName) => element.addEventListener(eventName, handleActivity));
      inactivityTimer.start();
    },
    destroy() {
      inactivityTimer.stop();
      activityEvents.forEach((eventName) => element.removeEventListener(eventName, handleActivity));
    },
  };
}

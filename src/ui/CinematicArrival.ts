import type { App } from '../app/App';
import { museumLink } from '../content/collectionLinks';

/** Live-world title presentation: no second renderer, media, or animation loop. */
export function mountCinematicArrival(app: App): void {
  const params = new URLSearchParams(window.location.search);
  if (params.has('qa') || params.has('edit')) return;
  const root = document.createElement('section');
  root.className = 'cinematic-arrival';
  root.setAttribute('aria-label', 'Museum of Me introduction');
  root.setAttribute('role', 'region');
  const content = document.createElement('div');
  content.className = 'cinematic-arrival__content';
  const eyebrow = document.createElement('p');
  eyebrow.className = 'cinematic-arrival__eyebrow';
  eyebrow.textContent = 'THE RELIQUARY OF ITERATIVE BECOMING';
  const heading = document.createElement('h1');
  heading.textContent = 'Welcome to the';
  const name = document.createElement('em');
  name.textContent = ' Museum of Me';
  heading.append(name);
  const description = document.createElement('p');
  description.className = 'cinematic-arrival__description';
  description.textContent = 'Six wings. Thirty-five exhibits. No prescribed route — just worlds, systems, and stories you can walk into.';
  description.id = 'cinematic-arrival-description';
  const orientation = document.createElement('p');
  orientation.className = 'cinematic-arrival__orientation';
  orientation.textContent = 'Walk with WASD or arrow keys. Select Resume mouse look to turn with the mouse; press F to interact. Keyboard-only visitors can turn with Q/E and look up or down with Page Up/Page Down. Press L to replay narration. Esc closes this welcome without changing your sound settings.';
  const touchOrientation = document.createElement('p');
  touchOrientation.className = 'cinematic-arrival__orientation cinematic-arrival__orientation--touch';
  touchOrientation.textContent = 'Touch: move on the left, look on the right, and tap the centre reticle to interact.';
  const invitation = document.createElement('p');
  invitation.className = 'cinematic-arrival__invitation';
  invitation.textContent = 'Walk up to the doors and take a ticket at the kiosk.';
  heading.id = 'cinematic-arrival-heading';
  root.setAttribute('aria-labelledby', heading.id);
  root.setAttribute('aria-describedby', description.id);
  const browse = document.createElement('a');
  browse.href = museumLink({ browse: true });
  browse.textContent = 'Browse the collection';
  const actions = document.createElement('div');
  actions.className = 'cinematic-arrival__actions';
  const startVisit = document.createElement('button');
  startVisit.type = 'button';
  startVisit.textContent = 'Start visit';
  actions.append(startVisit, browse);
  // Shown only when a sound-on visitor tries to enter before the score and route narration are ready.
  const preparing = document.createElement('div');
  preparing.className = 'cinematic-arrival__preparing';
  preparing.hidden = true;
  const preparingText = document.createElement('p');
  preparingText.className = 'cinematic-arrival__orientation';
  preparingText.setAttribute('role', 'status');
  preparingText.textContent = 'Preparing the sound…';
  const notReady = document.createElement('div');
  notReady.className = 'cinematic-arrival__sound-not-ready';
  notReady.hidden = true;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Try again';
  retry.addEventListener('click', () => { app.retrySound(); renderPreparing(); });
  const silent = document.createElement('button');
  silent.type = 'button';
  silent.textContent = 'Enter without sound';
  silent.addEventListener('click', () => { app.enterSilently(); dismiss(); });
  notReady.append(retry, silent);
  preparing.append(preparingText, notReady);
  const renderPreparing = () => {
    const timedOut = app.soundEntryState === 'timed-out';
    preparingText.textContent = timedOut
      ? "The sound isn't ready yet. Try again, or enter without sound."
      : 'Preparing the sound…';
    notReady.hidden = !timedOut;
  };
  content.append(eyebrow, heading, description, invitation, orientation, touchOrientation, preparing, actions);
  root.append(content);
  document.body.append(root);

  // The start control activates presentation only, not admission. The
  // welcome remains non-modal and the ticket kiosk still admits visitors.
  app.ui.hud.setCinematicArrivalActive(true);
  app.ui.hud.completeArrival();
  if (window.matchMedia?.('(pointer: coarse)').matches) {
    // UILayer derives the HUD touch presentation from InputManager each frame.
    app.input.touchActive = true;
    app.ui.hud.setTouchMode(true);
  }
  let dismissed = false;
  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    app.setArrivalUpdate(null);
    app.dismissArrival();
    app.ui.hud.setCinematicArrivalActive(false);
    window.removeEventListener('keydown', onKey, true);
    offBack();
    root.classList.add('cinematic-arrival--leaving');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => root.remove(), reduce ? 0 : 700);
  };
  // With sound on, entry waits until the score and route narration are ready; if that takes
  // longer than the app's limit, the visitor can try again or enter without sound.
  const tryEnter = () => {
    if (app.narrationReadyForEntry) { dismiss(); return; }
    app.noteEntryAttempt();
    preparing.hidden = false;
    renderPreparing();
  };
  // A pointerdown on the live world can precede the browser's activation and
  // the main app's keyboard unlock may already have been consumed by Escape.
  // Use the first eligible click (or later keyboard gesture), without treating
  // Escape as consent to change sound or forcing fullscreen after a user exits.
  const activation = new AbortController();
  let enteredFullscreen = Boolean(document.fullscreenElement);
  document.addEventListener('fullscreenchange', () => {
    enteredFullscreen ||= Boolean(document.fullscreenElement);
  }, { signal: activation.signal });
  const activate = (event: Event) => {
    if (!event.isTrusted || navigator.userActivation?.isActive === false) return;
    if (event instanceof KeyboardEvent
      && (event.key === 'Escape' || event.key === 'Tab' || event.repeat
        || event.metaKey || event.ctrlKey || event.altKey)) return;
    const target = event.target;
    if (target instanceof Element && target.closest('a, .cinematic-arrival__sound-not-ready')) return;
    activation.abort();
    if (app.preferences.masterVolume > 0) app.audio.start();
    if (app.preferences.fullscreen && !enteredFullscreen && !document.fullscreenElement) void app.requestFullscreen();
  };
  window.addEventListener('click', activate, { capture: true, signal: activation.signal });
  window.addEventListener('keydown', activate, { capture: true, signal: activation.signal });
  window.addEventListener('pagehide', () => activation.abort(), { once: true, signal: activation.signal });
  startVisit.addEventListener('click', tryEnter);

  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || dismissed || event.defaultPrevented) return;
    event.preventDefault();
    // Closing the title is not choosing the explicit silent-entry option.
    dismiss();
  };
  window.addEventListener('keydown', onKey, true);
  const offBack = app.input.on('back', () => { if (!dismissed) tryEnter(); });
  const start = { x: app.player.position.x, z: app.player.position.z, yaw: app.player.yaw };
  app.setArrivalUpdate(() => {
    if (!root.isConnected) {
      window.removeEventListener('keydown', onKey, true);
      offBack();
      app.setArrivalUpdate(null);
      return;
    }
    const p = app.player.position;
    const moved = Math.abs(p.x - start.x) > 0.6 || Math.abs(p.z - start.z) > 0.6;
    const turned = Math.abs(app.player.yaw - start.yaw) > 0.35;
    if (!preparing.hidden || moved || turned || app.input.pointerLocked || app.activeWorld !== 'exterior') tryEnter();
  });
}

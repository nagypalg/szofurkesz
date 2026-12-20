import { byId, el } from './dom.ts';

/**
 * Shows a short message above the board. While the modal dialog is open, the message goes inside it, since the
 * dialog covers everything else. Both containers are polite live regions.
 */
export function toast(message: string, durationMs = 1500): void {
  const container = byId<HTMLDialogElement>('dialog').open ? byId('dialog-toasts') : byId('toasts');
  const item = el('div', { class: 'toast' }, message);
  container.prepend(item);
  setTimeout(() => {
    item.classList.add('toast-out');
    item.addEventListener('transitionend', () => item.remove(), { once: true });
    // In case transitions are disabled.
    setTimeout(() => item.remove(), 500);
  }, durationMs);
}

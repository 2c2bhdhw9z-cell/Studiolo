// Letters: the compose panel. Contract with app.js:
//   <Compose os win draftId fresh onClose />
//   draftId: id of a draft that already exists on the server (app.js creates it).
//   fresh:   true when app.js just created it for this panel (untouched + closed => delete it quietly).
//   onClose(result): result is { sent: message } | { discarded: true } | { closed: true, draft }.
import { html } from '/os/lib.js';

export function Compose({ draftId, onClose }) {
  return html`<div class="lt-compose"><p>Compose ${draftId}</p><button onClick=${() => onClose({ closed: true })}>Close</button></div>`;
}

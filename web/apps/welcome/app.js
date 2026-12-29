import { html, useEffect, useState } from '/os/lib.js';
import { api } from '/os/api.js';

export default function Welcome({ os }) {
  const [health, setHealth] = useState(null);
  useEffect(() => {
    api.get('/api/health').then(setHealth).catch(() => setHealth(null));
  }, []);
  return html`
    <div class="welcome">
      <h1>Welcome, ${os.user.displayName}</h1>
      <p>This is your studiolo: a private study for your work, your files and your curiosities.</p>
      <p class="muted">${health ? `Studiolo ${health.version} · server up ${health.uptimeSeconds} s` : 'Checking the server…'}</p>
    </div>
  `;
}

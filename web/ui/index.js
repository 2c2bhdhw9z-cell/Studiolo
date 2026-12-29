// The Studiolo UI kit. import { Button, confirm, toast, showContextMenu } from '/ui/index.js';
// Importing this module adds /ui/ui.css to the page once.
if (typeof document !== 'undefined' && !document.querySelector('link[data-st-ui]')) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./ui.css', import.meta.url).href;
  link.dataset.stUi = '';
  document.head.appendChild(link);
}

export * from './controls.js';
export * from './layout.js';
export * from './menu.js';
export * from './dialog.js';
export * from './toast.js';
export * from './files.js';
export * from './popover.js';
export * from './format.js';

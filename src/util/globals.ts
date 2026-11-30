/**
 * Globals that exist in a browser but not in a Node.js server renderer.
 *
 * Referencing any of these while the server is producing HTML throws, and
 * referencing them conditionally produces markup the client cannot reproduce.
 */
export const BROWSER_ONLY_GLOBALS = new Set([
  'window',
  'document',
  'localStorage',
  'sessionStorage',
  'navigator',
  'location',
  'history',
  'screen',
  'frames',
  'parent',
  'opener',
  'matchMedia',
  'getComputedStyle',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'requestIdleCallback',
  'cancelIdleCallback',
  'alert',
  'confirm',
  'prompt',
  'getSelection',
  'indexedDB',
  'caches',
  'IntersectionObserver',
  'ResizeObserver',
  'MutationObserver',
  'FileReader',
  'Image',
  'Audio',
  'Notification',
  'XMLHttpRequest',
  'DOMParser',
  'HTMLElement',
  'Element',
  'Node',
  'Range',
])

/**
 * The subset used in `typeof x !== 'undefined'` environment checks. A guard on
 * any one of these is treated as a guard on all of them, because code that
 * tests `window` before touching `document` is correct and idiomatic.
 */
export const ENVIRONMENT_PROBE_GLOBALS = new Set([
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
])

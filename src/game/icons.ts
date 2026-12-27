import { ArrowDown02Icon, ArrowLeft01Icon, ArrowRight01Icon, ArrowUp02Icon, HandIcon, PauseIcon, PlayIcon, RefreshIcon, VolumeHighIcon, VolumeMute02Icon } from '@hugeicons/core-free-icons'

type Icon = readonly (readonly [string, { readonly [key: string]: string | number }])[]
/** Hugeicons are `[tag, attributes][]` trees: render one to an inline SVG string that inherits `currentColor` and the font size. */
const svg = (icon: Icon) =>
  `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" aria-hidden="true" focusable="false">${icon
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${v}"`).join(' ')}/>`)
    .join('')}</svg>`

export const icons = {
  pause: svg(PauseIcon), play: svg(PlayIcon), sound: svg(VolumeHighIcon), muted: svg(VolumeMute02Icon), reset: svg(RefreshIcon),
  left: svg(ArrowLeft01Icon), right: svg(ArrowRight01Icon), up: svg(ArrowUp02Icon), down: svg(ArrowDown02Icon), handbrake: svg(HandIcon),
  star: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="m12 2.8 2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.5l-5.8 3.1 1.1-6.4-4.7-4.6 6.5-.9z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="4" y="10.5" width="16" height="11" rx="2" fill="currentColor"/></svg>',
  // A crate with stripes coloured by --c, a rock with crystals in the same colour, and a rover.
  crate: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="#e6e2da" d="M2 5h20v16H2z"/><path fill="var(--c)" d="M10 5h4v16h-4zM2 11h20v3.6H2z"/><path fill="#26272d" d="M2 5h3v3H2zM19 5h3v3h-3zM2 18h3v3H2zM19 18h3v3h-3z"/></svg>',
  rock: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="var(--c)" d="m8 11 1-8 4 6 4-5 1 8z"/><path fill="#a1968d" d="m1 18 3-6 6-3 8 1 5 6-2 5H4z"/><path fill="#7b7068" d="m1 18 6-1 6 1 10-2-2 5H4z"/><path fill="var(--c)" d="m6 14 3-1 1 2-3 1zM15 13l3 0 0 2-2 0z"/></svg>',
  rover: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" d="M2 11h17v4.500H2zM3 8h9v1.800H3zM15.500 4h6v3.600h-2.300V11h-1.900V7.600h-1.800z"/><circle cx="4.500" cy="18" r="2.900" fill="currentColor"/><circle cx="11.500" cy="18" r="2.900" fill="currentColor"/><circle cx="18.500" cy="18" r="2.900" fill="currentColor"/></svg>',
}

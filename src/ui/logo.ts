/** A moon rock about 2r across, sitting with its middle at (x, y), with crystals in its top. */
const rock = (x: number, y: number, r: number, turn: number, crystal: string) => `<g transform="translate(${x} ${y}) scale(${r / 30})" stroke-width="${210 / r}"><g transform="rotate(${turn})"><path fill="${crystal}" stroke-width="${130 / r}" d="m-22-8 0-24 13 8 7-26 13 22 13-10-2 30z"/></g><path fill="#a89c90" d="m-32 10 5-21 17-11 23 1 17 14 4 19-12 16h-41z"/><path fill="#c9beb1" stroke="none" d="m-21-7 13-9 18 1-8 13-19 5z"/><path fill="${crystal}" stroke="none" d="m-2 8 11-9 9 11-10 11z"/></g>`
const BLUE = '#4fb0c9', GOLD = '#ffbe3d', GREEN = '#74b98a', PINK = '#e98a7a'
/** The truck's load: moon rocks of all sizes, and a flag that somebody is going to miss. */
const ROCKS = '<path fill="none" d="M34 70V-14"/><path fill="#df3b30" stroke-width="5" d="M34-14q18-8 32 0t30-2v32q-14 8-30 0t-32 0z"/>'
  + rock(118, 48, 24, 12, GREEN) + rock(74, 50, 27, -6, BLUE) + rock(32, 90, 31, -14, GOLD) + rock(125, 92, 27, 10, PINK) + rock(80, 92, 30, 3, BLUE)
const FONT = 'font-family="Barlow, sans-serif" font-weight="900" font-style="italic"'
/** The truck seen from the side, about 250 × 175, wheels on y = 175. */
const truck = (load: string) => `
  <g stroke="#1d1e23" stroke-width="7" stroke-linejoin="round">
    ${load}
    <path fill="#df3b30" d="M4 118h148V52q0-12 12-12h38q12 0 18 10l22 40q4 7 4 16v38H4z"/>
    <path fill="#9fd0d8" d="M174 58h24q7 0 10 6l14 26h-48z"/>
    <path fill="#fff" stroke-width="5" d="M234 108h12v16h-12z"/><path fill="none" stroke-width="5" d="M8 131h142"/>
    <circle cx="48" cy="148" r="24" fill="#2f3138"/><circle cx="196" cy="148" r="24" fill="#2f3138"/><circle cx="48" cy="148" r="8" fill="#f3ead6"/><circle cx="196" cy="148" r="8" fill="#f3ead6"/>
  </g>`
/** The app icons: the loaded truck, about 250 × 196, from y = -20. */
export const ICON = truck(ROCKS)
/** The tagline, and again with a narrower outline: the wide one alone leaves see-through specks inside letters like o. */
const outlined = (text: string) => text + text.replace('stroke-width="14"', 'stroke-width="7"')
/** The title lockup: road-sign slabs, the truck, and a plate for the game's name, in the yellow of TINY. All but the truck's load and the words is the same on every Odd Job. */
export const LOGO = `<svg class="logo-art" viewBox="0 -20 1000 620" role="img" aria-label="Tiny Tarmac: Moon Base">
  <g transform="rotate(-3 500 300)">
    <g fill="#fff" stroke="#fff" stroke-width="34" stroke-linejoin="round"><path d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/><g transform="translate(560 27)"><path d="M2 40 30-12h70l54 50 50-2 46 66v60H4z"/></g><path d="M196 414h610l-14 102H182z"/></g>
    <path fill="#26272d" d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/>
    <path fill="#34353d" d="M66 372h880l-8 52H18l4-24z"/>
    <g fill="#f3ead6"><path d="M66 387h70l-2 12H64zM186 387h70l-2 12h-70zM306 387h70l-2 12h-70zM426 387h70l-2 12h-70zM546 387h70l-2 12h-70zM666 387h70l-2 12h-70zM786 387h70l-2 12h-70z"/></g>
    <g ${FONT}>
      <text x="92" y="190" font-size="156" fill="#ffbe3d" textLength="372" lengthAdjust="spacingAndGlyphs">TINY</text>
      <text x="58" y="364" font-size="216" fill="#fff" textLength="872" lengthAdjust="spacingAndGlyphs">TARMAC</text>
    </g>
    <g transform="translate(562 26)">${truck(ROCKS)}</g>
    <path fill="#ffbe3d" stroke="#26272d" stroke-width="10" stroke-linejoin="round" d="M196 416h610l-14 100H182z"/>
    <text x="494" y="497" text-anchor="middle" ${FONT} font-size="90" fill="#26272d" textLength="455" lengthAdjust="spacingAndGlyphs">MOON BASE</text>
    ${outlined(`<text x="494" y="578" text-anchor="middle" ${FONT} font-size="44" fill="#fff6e4" stroke="#26272d" stroke-width="14" stroke-linejoin="round" paint-order="stroke">Small bumps, big bounces.</text>`)}
  </g></svg>`

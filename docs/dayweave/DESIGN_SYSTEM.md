# DayWeaver — design system

All colors are CSS variables set per theme and mode in `dist/dayweave/dayweave.css` (`html[data-theme][data-mode]`). Components never hardcode colors.

- Themes: **Modern Slate** (default: #0F1B2D, #5F7FA6, #C9D6E8, #F4F6FA, #B8A5D9; surfaces #233249/#344560), **Woven Home**, **Soft Evening** — each in dark and light, plus Automatic (follows the phone).
- Each member picks theme, mode and reduced motion for themselves. The **work schedule color** is separate and never changes with the theme.
- Type: Plus Jakarta Sans for headings, Inter for text, falling back to the phone's system font. (The font files aren't bundled yet.)
- Components: frosted `.glass` cards (20px radius), scenic header with time-of-day sky, floating bottom dock (Home, Calendar, Create, Lists, Us), bottom sheets with a close button and swipe-down, chips, swatches, theme cards, segmented controls, skeletons.
- Accessibility: visible focus rings, labels on every control, color always paired with text, reduced motion honored (setting and OS).
- Logo: two interwoven ribbon hearts (steel blue + lavender); PNG app icons in `icons/`.

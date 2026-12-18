/**
 * The iPhone launch pictures: one PNG per portrait screen and theme, named `<theme>-<pixel width>x<pixel height>`.
 * The route, the layout's `appleWebApp.startupImage` and the demo gate all read this one list.
 */

const SCREENS = [
  { width: 440, height: 956, ratio: 3 },
  { width: 430, height: 932, ratio: 3 },
  { width: 428, height: 926, ratio: 3 },
  { width: 420, height: 912, ratio: 3 },
  { width: 402, height: 874, ratio: 3 },
  { width: 393, height: 852, ratio: 3 },
  { width: 390, height: 844, ratio: 3 },
  { width: 375, height: 812, ratio: 3 },
  { width: 466, height: 678, ratio: 3 },
  { width: 414, height: 896, ratio: 2 },
  { width: 375, height: 667, ratio: 2 },
] as const;

const THEMES = ['dark', 'light'] as const;

const IMAGES = SCREENS.flatMap((screen) =>
  THEMES.map((theme) => ({
    name: `${theme}-${screen.width * screen.ratio}x${screen.height * screen.ratio}`,
    theme,
    width: screen.width * screen.ratio,
    height: screen.height * screen.ratio,
    pointsWidth: screen.width,
    pointsHeight: screen.height,
    ratio: screen.ratio,
  })),
);

/** The 22 picture names, in screen order with dark then light. */
export const LAUNCH_IMAGES: readonly string[] = IMAGES.map((image) => image.name);

/** The 22 exact paths the demo gate leaves open without a session. */
export const LAUNCH_PATHS: ReadonlySet<string> = new Set(IMAGES.map((image) => `/launch/${image.name}`));

/** One picture's screen, theme and pixel size, or null for a name outside the list. */
export function launchImage(name: string) {
  return IMAGES.find((image) => image.name === name) ?? null;
}

/** The layout's `appleWebApp.startupImage` entries: both themes, each with its full media query. */
export function startupImages(): { url: string; media: string }[] {
  return IMAGES.map((image) => ({
    url: `/launch/${image.name}`,
    media: `(device-width: ${image.pointsWidth}px) and (device-height: ${image.pointsHeight}px) and (-webkit-device-pixel-ratio: ${image.ratio}) and (orientation: portrait) and (prefers-color-scheme: ${image.theme})`,
  }));
}

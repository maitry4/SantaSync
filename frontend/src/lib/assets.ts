export type ImageName =
  | 'hero'
  | 'santa'
  | 'gifts'
  | 'friends'
  | 'teddy'
  | 'treeLeft'
  | 'treeRight'
  | 'logo'

/** Resolves a file in public/images/ (respects Vite's base path). */
export const img = (name: ImageName): string =>
  `${import.meta.env.BASE_URL}images/${name}.webp`

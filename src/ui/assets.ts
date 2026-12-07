export const asset = (file: string): string => `${import.meta.env.BASE_URL}assets/${file}`;

export const AVATAR_FILES = [
  'ag-1.png',
  'ag-2.png',
  'ag-3.png',
  'ab-1.png',
  'ab-2.png',
  'ab-3.png',
] as const;

export const AVATAR_COUNT = AVATAR_FILES.length;

export const avatarSrc = (n: number): string => {
  const file = AVATAR_FILES[(Math.max(1, n) - 1) % AVATAR_FILES.length];
  return asset(file);
};
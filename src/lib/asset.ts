/** The address of a file in public/, including the /tosder part on GitHub Pages. */
export const asset = (path: string) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${path}`;

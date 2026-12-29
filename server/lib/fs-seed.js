// What a new account finds in its files: the standard folders, a short welcome guide
// and one picture. Only creates what is missing, so it is safe to run more than once.
import fs from 'node:fs';
import path from 'node:path';

export const SEED_FOLDERS = ['Desk', 'Documents', 'Pictures', 'Music', 'Notes', 'Library', 'Downloads'];

const WELCOME = `# Welcome to Studiolo

Studiolo is your own small study in the browser. Everything you make here is kept on the server under your account, so it is still here tomorrow, in any browser where you sign in.

Your files are private. Nobody else on this Studiolo can see them, unless you send something to someone on purpose.

## Your folders

- **Desk**: what you are working on right now.
- **Documents**: letters, plans and other documents. This guide lives here.
- **Pictures**: images and drawings.
- **Music**: songs and recordings.
- **Notes**: your notes.
- **Library**: books and things to read.
- **Downloads**: files you brought in from elsewhere.

They are only a starting point. You can rename, move or remove any of them and make your own.

## Good to know

- Deleting a file or folder moves it to the Trash first. From there you can put it back where it was, or remove it for good.
- You can star the files you use most and give files short tags, so they are easy to find again.
- Search looks at file names and also inside text files, so a word you remember is often enough.
- Each account has 1 GB of space, and one file can be up to 50 MB.

Enjoy your studiolo.
`;

// An intarsia tile in walnut, pear and maple, drawn for Studiolo.
const INTARSIA_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
  <title>Intarsia</title>
  <defs>
    <pattern id="tile" width="60" height="60" patternUnits="userSpaceOnUse">
      <rect width="60" height="60" fill="#ead9b6"/>
      <path d="M30 0 L60 30 L30 60 L0 30 Z" fill="#c8995f"/>
      <path d="M30 12 L48 30 L30 48 L12 30 Z" fill="#6b4026"/>
      <path d="M30 22 L38 30 L30 38 L22 30 Z" fill="#ead9b6"/>
      <path d="M30 0 L60 30 L30 60 L0 30 Z" fill="none" stroke="#3f2616" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="240" height="240" fill="url(#tile)"/>
  <rect x="4" y="4" width="232" height="232" fill="none" stroke="#3f2616" stroke-width="8"/>
  <rect x="13" y="13" width="214" height="214" fill="none" stroke="#ead9b6" stroke-width="2"/>
</svg>
`;

export const SEED_FILES = [
  { path: ['Documents', 'Welcome to Studiolo.md'], content: WELCOME },
  { path: ['Pictures', 'Intarsia.svg'], content: INTARSIA_SVG },
];

/** Fills an empty root folder with the starter folders and files. */
export function seedRoot(root) {
  fs.mkdirSync(root, { recursive: true });
  for (const name of SEED_FOLDERS) fs.mkdirSync(path.join(root, name), { recursive: true });
  for (const f of SEED_FILES) {
    const file = path.join(root, ...f.path);
    if (!fs.existsSync(file)) fs.writeFileSync(file, f.content);
  }
}

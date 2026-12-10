# 4 bàn chân nhỏ xíu

A small no-build blog: write in Markdown, update one manifest, and publish.
The current visual theme is separated from the content, so ordinary writing never
requires editing HTML, CSS, or JavaScript.

## Where everything lives

```text
4-ban-chan-nho-xiu/
├── index.html                 landing-page structure (rarely edit)
├── post.html                  reading-page structure (rarely edit)
├── posts.json                 all editable site and post settings
├── posts/
│   ├── _template.md           copy this when starting a story
│   └── <slug>.md              one Markdown file per story
├── <slug>/                    photos used inside that story
└── assets/
    ├── css/
    │   ├── theme.css          shared theme and reading-page styles
    │   └── landing.css        landing-page styles
    └── js/
        ├── landing.js         builds the landing page from posts.json
        └── post.js            turns Markdown into a reading page
```

The older standalone HTML files and `.bak` files are preserved as archives. The
live site uses `index.html`, `post.html`, `posts.json`, and the Markdown files.

## Write and publish a new story

1. Copy `posts/_template.md` to `posts/<slug>.md`. Use a short lowercase slug,
   for example `mot-ngay-cua-bo`.
2. Create a matching `<slug>/` folder for its photos. In Markdown, add one with:

   ```md
   ![caption shown below the photo](./mot-ngay-cua-bo/photo.jpg)
   ```

3. Add the story to the `posts` list in `posts.json`:

   ```json
   {
     "slug": "mot-ngay-cua-bo",
     "status": "live",
     "emoji": "🐕",
     "title": "Một ngày của Bơ",
     "excerpt": "A short description shown on the landing page.",
     "date": "2026-08-11",
     "dateLabel": "Aug 2026"
   }
   ```

4. Set `status` to `live` when it should be clickable. Use `soon` while it is a
   visible placeholder. Then commit and push as usual; there is no build step.

The order in `posts.json` is the order shown on the landing page.

## Add an English or Vietnamese version

Existing posts keep their original `posts/<slug>.md` file and default to
Vietnamese. To add English, write `posts/<slug>.en.md` and add `translations`
to that post's entry in `posts.json`:

```json
"translations": {
  "en": {
    "title": "39/42 things we did together",
    "dateLabel": "May 2026"
  }
}
```

Readers choose a language using the linked titles on the homepage; there are
no VN / EN controls on the reading page.
Translations are written by you, not generated automatically. The selected
language is shareable in the URL, for example
`post.html?post=39-42-dieu-hai-chi-em-cung-lam&lang=en`.
An unavailable or invalid language falls back to the post's original language.
A configured translation whose file is missing shows an error instead.

For an English-original post, set `"language": "en"` on its entry, keep English
in `posts/<slug>.md`, and add `"vi"` under `translations` with a
`posts/<slug>.vi.md` file. Translation metadata overrides the original title
and date label; other settings are inherited.

If the English version is already a section in the original Markdown file,
keep it there and configure `"translations": { "en": { "anchor": "english" } }`.
With an existing `<a id="english"></a>` in that file, the English homepage title
jumps to `#english` and the Vietnamese title opens the original post without
the fragment. No second file is
needed for this inline-language mode.

## Change the landing page

The homepage shows Vietnamese and English together. Set `site.brandEn` and
`site.taglineEn` for the English heading and tagline. English story titles and
summaries come from `translations.en.title` and `translations.en.excerpt`.
For a story without an English reading version, use `titleEn` and `excerptEn`
for homepage-only translations; these do not enable an English reading link.
English-original stories can likewise use `titleVi` and `excerptVi`.
Each published story's Vietnamese title links to its Vietnamese version, and
the English title below links to its English version when available. There
are no separate homepage language buttons.
Unpublished stories remain non-clickable in both languages.

All frequently changed landing settings are at the top of `posts.json`, inside
`site`:

- `brand`, `tagline`, `author`, and `avatar` control the site identity.
- `landingImages` controls the floating photos. Each item chooses a story row
  with `post`, an image with `src`, and either `left` or `right` with `side`.
  `variation` (1–4) selects one of the subtle tilts. Reorder, replace, add, or
  remove these entries freely.
- `timeline` controls all four dates, labels, and symbols. The current-day marker
  positions itself automatically.
- `footer` controls the copyright line and link.

## Change the theme

- Edit the color and font variables at the top of `assets/css/theme.css` for a
  site-wide change.
- Edit `assets/css/landing.css` only for the landing-page layout.
- Reading-page rules are grouped in `assets/css/theme.css` under
  `POST READING VIEW`.

## Preview locally

Browsers block the content fetches when HTML is opened directly from disk. From
this directory, run:

```bash
python3 -m http.server 8000
```

Then open <http://127.0.0.1:8000/>. GitHub Pages serves the same files directly.

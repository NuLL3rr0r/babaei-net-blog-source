# Matrix Terminal

Run `hugo` or `hugo --minify` from the repository root. Preview with
`hugo server --bind 127.0.0.1 --port 1313 --renderToMemory`. Use another
free port if needed. Tested with Hugo 0.173.2. The output is static.

## Structure and configuration

- `layouts/baseof.html` supplies the common shell. `list.html` paginates home,
  sections and terms. `single.html` renders pages, posts and search.
  `blogarchive/single.html` groups posts by year. The project keeps its
  menus, branding, pagination, privacy settings and permalinks in config.toml.
- Add a dated post bundle under `content/en/post/` with a slug, tags and an
  optional `<!--more-->` break. A figure before the break appears in previews.
  Keep image resources in the bundle. Use `toc = true` for the contents list.
  Chroma requires `noClasses = false`. The codeblock shortcode supports
  lang, title, plain and line_numbers. Math uses Goldmark passthrough for
  `\(...\)`, `\[...\]` or `$$...$$`. Set `math = true` for raw HTML math.
- `layouts/_partials/` includes navigation, metadata, sharing and optional
  media. The footer displays a revision when GIT_COMMIT_SHA is supplied,
  with GIT_COMMIT_SHA_SHORT as its optional label. Disqus stays disabled
  by site privacy settings. Existing YouTube and X embeds require network access.
- `assets/css/site.css` defines palette variables under :root and data-theme,
  typography, Chroma and print rules. The site supplies Roboto, Roboto Mono
  and Roboto Condensed WOFF2 in static/fonts, the avatar, icons and verification
  files. PhotoSwipe 4 core and KaTeX use existing local distributions, loaded
  conditionally. KaTeX WOFF2 files live in the theme's static/css/fonts.
  No Bootstrap, jQuery, icon font or package build is needed.

## Display

Classic is the static light layout. With JavaScript, Display defaults to Matrix.
Retro CRT uses CSS scanlines and glow with a separate effects switch.
Preferences are applied before paint by preferences.js. Storage failures
limit settings to the current document. Reduced motion overrides animation.

In assets/js/rain.js the levels table controls frame budget, pixel ratio,
glyph spacing and mesh density. Ultra targets 50 fps, High 30, Low 15.
Auto starts at High or chooses Low for small screens and data saving,
then downshifts on sustained slow frames. Low uses Canvas alone. Off or
disabled animation leaves the header static. Edit the inline GLSL in gpu()
to change the projected wave mesh or texture pass. WebGL 2 failure or
context loss falls back to Canvas 2D, then static CSS if unavailable.
Only the home header runs an animation loop.

## Search and terminal

Keep the HTML, RSS and JSON home outputs and the search settings in
config.toml. A normal Hugo build emits a language-specific ES module,
metadata and inverted index chunks under `_search/` (32 KiB target).
The page at `/search/` and terminal load them on demand. Title, tags,
headings, summary and content have respective weights 5, 4, 3, 2 and 1.
The language's search.md only needs a translated title.

Hugo tokenizes punctuation as separators. For exact matching, home.json
also publishes a lightweight article and filesystem catalogue, a lazy
symbol table, and fingerprinted per-post JSON under `literal/`. These let
search.js distinguish `C++` from `libc++`, check `std::expected` and
`-march=native`, and verify quoted phrases against candidate text.
Matching ignores case and collapses whitespace. Terminal `grep` checks
body text, while `find` also matches paths and titles. Star globs stay
within the virtual filesystem. Queries never leave the browser. Serve
the generated files over HTTP(S) with JavaScript and JSON MIME types.

**Nginx migration.** If present, remove the old location for
`/search/blog` that proxies to port 9999, and any upstream used only by
that location. Keep normal static file handling for `/search/` and both
index directories. No new reverse proxy or application service is needed.

Open Terminal and type `help` or `man command`. Use `ls`, `cd`, `pwd`, `tree`,
`cat`, `open`, `find`, `grep` and `search` on virtual paths. Try `cd /blog`,
`ls *openxr*` and `search "Unreal Engine"`. Use `whoami`, `uname`, `date`,
`echo`, `history`, `clear`, `theme crt`, `quality low` or `exit`. Arrow keys
recall commands, Tab completes paths and Escape closes the dialog.
No shell, pipes, script evaluation or remote command service is involved.

## Languages and support

To add Farsi, create content/fa and a languages.fa table with contentDir
set to content/fa, locale fa-IR, direction rtl, label فارسی, a title and
a distinct weight. Set languages.fa.params.author, homeTitle, subtitle
and translated menu entries with localized URLs. Keep the shared baseURL.
Use matching content paths or translationKey for page relationships.
Language-specific social profiles live in data/en/social.toml and
data/fa/social.toml. See i18n/en.yaml and fa.yaml plus the site's English
legal, navigation and publishing strings in the project i18n directory.

Target current browsers with native details, dialog, fetch and modern CSS.
Clipboard writing needs a secure context and browser permission. Without
scripts the blog, menus, feeds, original image links and archives
remain available. Math shows source notation, and local search,
copy buttons, terminal and display controls require JavaScript.

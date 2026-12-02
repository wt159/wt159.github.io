# AGENTS.md

This file provides guidance to AI coding agents (Claude Code, pi, Codex, Cursor) when working with code in this repository.

## Repository Purpose

`wt159/wt159.github.io` is wtp's Chinese personal technical blog for GitHub
Pages, built with Jekyll and the TeXt theme. Posts cover Android/AAOS audio,
Linux drivers, C/C++, and development tools. The repository also retains
upstream theme documentation, demo content, and gem-release tooling.

For blog work, use the root `_config.yml`, `_posts/`, and `assets/`.
`README.md` and `README-zh.md` describe the upstream theme; the personal
blog's settings live in `_config.yml`.

## Commands

Install Ruby dependencies with `bundle install`; install Node development
dependencies with `npm install` when using npm scripts or lint tools. The
GitHub Actions workflow uses Ruby 3.3. Jekyll performs the site build; npm
provides command wrappers and development tools.

```bash
# Build the production site
npm run build

# Serve locally with live reload (default)
npm run serve

# Serve with tracing output
npm run default

# Serve docs/demo site (dev, beta, production variants)
npm run dev          # docs/_config.dev.yml
npm run demo-dev     # docs/_config.yml (dev env)
npm run demo-prod    # docs/_config.yml (production env)

# Lint JS in _includes/**/*.js and tools/**/*.js
npm run eslint
npm run eslint-fix

# Lint SCSS in _sass/**/*.scss
npm run stylelint
npm run stylelint-fix

# Check the audio posts (build first: the checker reads _site/audio.html)
bundle exec jekyll build
node tools/check-audio-line.js

# Build & publish gem (release flow only)
npm run gem-build
npm run gem-push

# Docker-based development
npm run docker-dev:default
npm run docker-dev:dev
npm run docker-dev:demo-dev

# Docker production build + serve
npm run docker-prod:build
npm run docker-prod:serve
```

**Audio-line check**: `node tools/check-audio-line.js` (zero dependencies,
nothing to install) validates `_data/audio_line.json` against `_posts/` and
the built `_site/audio.html`, so it runs *after* a build. Exit codes: 0 pass,
1 one or more checks failed (the output names the failing group/entry/path),
2 prerequisite or usage error — not built yet, missing data file, unknown
argument.

**Site homepage**: `index.html` is the audio line, not a post list. It and
`audio.html` render the same `_includes/audio-line.html`, both from
`_data/audio_line.json`. All posts live at `/archive.html` (full list, no
pagination). Pagination is deliberately disabled in `_config.yml` —
`jekyll-paginate` clones its template page, so leaving it on would publish
duplicate copies of the homepage at `/page2`…`/pageN`. If pagination ever
comes back, give it a dedicated page rather than the homepage.

**CI and deployment**: the live site is built by GitHub Pages itself — the
repo's Pages source is `master:/` with `build_type: legacy`, so every push to
`master` triggers GitHub's own Jekyll build using the **root `_config.yml`**.
That root config is what decides what gets published: it excludes
`AGENTS.md`, `/docs`, `/test`, `/vendor`, and the gem/Node tooling files.
There is no publishing workflow. The former
`.github/workflows/gh-pages.yml` built the demo site with `docs/_config.yml`
and pushed it to a `gh-pages` branch that was never the Pages source. Both it
and `.travis.yml` (the same dead path from the Travis era) were removed on
2026-12-01, together with the stale `gh-pages` branch.

`docs/_config.yml` targets the upstream demo site and excludes the root
`_posts/` and `index.html`; it only matters for `npm run demo-*` local preview.
So a passing demo build says nothing about blog publication — verify with the
`pages-build-deployment` run or the live URL.

**Commit style**: Conventional Commits via commitlint (`feat:`, `fix:`, `docs:`, `refactor:`, `release:`, etc.).

## Editing Blog Content

- Write posts in Chinese, retaining technical identifiers and code in their
  original language. Follow nearby posts for terminology and formatting.
- Add posts as `_posts/YYYY-MM-DD-title.md` with YAML front matter containing
  `title` and `tags`. The root config supplies `layout: article` and TOC
  defaults, so a post need only override those when necessary.
- Adding an audio post is a two-step edit: the post itself, plus its path
  registered in the matching group of `_data/audio_line.json` — the homepage
  and `/audio.html` are generated from that file. `node tools/check-audio-line.js` catches a
  forgotten registration: it compares the registry to the posts whose `title`
  or `tags` hit the registry's `keywords`.
- Put article images in `assets/images/` and reference them with site paths
  such as `/assets/images/example.png`. Keep other published figure assets
  under `assets/`.
- Use `<!--more-->` when an explicit excerpt boundary is needed. MathJax,
  Mermaid, and charts are enabled in the root configuration; preserve their
  existing Markdown/Liquid conventions.
- Existing post dates, filenames, and categories affect URLs under
  `permalink: date`; preserve them unless changing URLs is part of the task.
- Edit navigation in `_data/navigation.yml` and site settings in
  `_config.yml`. Restart `jekyll serve` after changing configuration.
- Edit source files; `_site/` and `.jekyll-cache/` are generated output.

## Validation

- For blog posts, configuration, Liquid templates, or styles, run
  `npm run build` (or `JEKYLL_ENV=production bundle exec jekyll build`).
  Inspect the affected generated pages for front matter, links, images,
  code blocks, and diagrams; use `npm run serve` for visual checks.
- For JavaScript changes, also run `npm run eslint`; for SCSS changes,
  also run `npm run stylelint`.
- For audio posts or `_data/audio_line.json`, run `npm run build` and then
  `node tools/check-audio-line.js` (it reads `_site/audio.html`). Exit 0 means
  every check passed, 1 names a failed check, 2 means "not built / bad usage"
  rather than a data error.
- For agent instructions or other non-site documentation, use
  `git diff --check`. If a build or lint command cannot run, report the
  missing dependency or failure without claiming validation passed.

## Project Architecture

### Skin System
Skins (`default`, `dark`, `forest`, `ocean`, `chocolate`, `orange`) and syntax-highlight themes live under `_sass/skins/`. A skin is a SCSS file at `_sass/skins/_<name>.scss` that defines Sass variables. Select skins with `text_skin` and highlight themes with `highlight_theme` in `_config.yml`. The main entry point `assets/css/main.scss` imports them through Liquid.

### Layout Inheritance
Layouts in `_layouts/` form a chain: `none` ← `base` ← `page` ← `article` / `home` / `landing` / `articles` / `archive` / `404`. `base.html` is the root — it sets up the HTML shell, analytics, head, and core JS utilities. Page-level layouts extend it and add content wrappers.

### Include System
`_includes/` is organized by concern:
- **article/** — header, footer, info, list components
- **aside/** — sidebar content (TOC, affix)
- **scripts/** — vanilla JS (no framework): lib/ (third-party), utils/, components/ (search, lightbox, sidebar)
- **head/**, **footer/**, **sidebar/** — structural includes
- **comments-providers/**, **analytics-providers/**, **search-providers/**, **sharing-providers/**, **pageview-providers/** — pluggable third-party integrations

### JavaScript Architecture
Vanilla JS (no build step, no framework). Scripts are included directly via Liquid `{%- include scripts/...js -%}` in `base.html`. The JS is split into:
- **lib/** — isolated utilities (lazyload, throttle, affix, TOC, swiper, modal, gallery, scroll-to)
- **components/** — stateful UI (search, lightbox, sidebar)
- **utils/** — helpers (image loading, general utils)
- Page-level scripts: `article.js`, `page.js`, `home.js`, `archieve.js`

No JavaScript bundler — scripts from `_includes/scripts/` are rendered by
Liquid into page scripts at Jekyll build time.

### SCSS Organization
`_sass/` is structured as:
- **skins/** — color/font themes (each skin is a standalone variable file)
- **common/** — shared variables, functions, classes, reset, print styles, reusable components (button, card, modal, gallery, etc.)
- **components/** — page-level component styles (header, footer, search, lightbox, etc.)
- **layout/** — page layout styles (base, page, article, home, archive, etc.)
- **additional/** — optional utility styles (alerts, tags, photo frames)
- **animate/** — keyframe animations (fade-in variants)
- **custom.scss** — user overrides placeholder

### Content & Data
- `_data/` — YAML files for authors, licenses, locale (i18n), navigation, and theme variables, plus `audio_line.json`: the audio-post registry that `index.html` (the homepage) and `/audio.html` both render. That one file is JSON on purpose, so the zero-dependency checker can `JSON.parse` it instead of carrying a YAML parser.
- `_posts/` — personal technical blog posts, plus a few inherited samples
- `docs/` — upstream theme documentation/demo site with its own configuration, collections, and include overrides copied into the root by CI
- `test/` — minimal test site (used for smoke testing the theme)

### Building a Release

This publishes the theme gem; blog publication follows the deployment
path described above. Use this flow only for a theme release.

1. Update version in `jekyll-text-theme.gemspec`, `package.json`, and `_includes/scripts/variables.html`
2. Update `CHANGELOG.md`
3. Run `npm run gem-build && npm run gem-push`
4. Tag and push with `release: vx.x.x` commit message

## Agent workflow notes

- **Local-markdown issue tracker.** GitHub Issues and Discussions are disabled
  on this repo: it is a fork of `kitian616/jekyll-TeXt-theme`, and GitHub
  disables them on forks by default. Tickets and specs therefore live as files
  under `.scratch/<feature-slug>/` (gitignored working drafts). Don't plan work
  around `gh issue`; intent that should outlive the draft belongs in the commit
  message, `CHANGELOG.md`, or a post. See `docs/agents/issue-tracker.md`.
- **No glossary or ADRs yet.** There is no `GLOSSARY.md` and no `docs/adr/`.
  The repo is single-context; create those files only when a term or a decision
  actually needs recording, not as empty scaffolding.

## Agent skills

### Issue tracker

Tickets and specs are local markdown under `.scratch/<feature-slug>/` — there is
no remote tracker (GitHub Issues are disabled on this fork). See
`docs/agents/issue-tracker.md`.

### Triage labels

Five canonical role strings written as a `Status:` line in each ticket file, all
identical to their role names. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` plus `docs/adr/` at the repo root, both created
lazily. See `docs/agents/domain.md`.

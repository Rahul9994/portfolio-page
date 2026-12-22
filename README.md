# Rahul Penugonda — Portfolio

**Live:** https://rahul9994.github.io/portfolio-page/

A cinematic, single-page portfolio. A drone scans the name out of a point cloud, the name travels into the hero, and a scroll-driven title sequence follows the same drone around it. Light/dark themes, selected projects, every GitHub repo, and a certificate gallery with a lightbox. Plain HTML/CSS/JS, no build step.

## Deploy to GitHub Pages

1. Create a repo named **`Rahul9994.github.io`** (serves at `https://rahul9994.github.io/`), or any name (serves at `https://rahul9994.github.io/<repo>/`).
2. Upload the **contents of this folder** (`index.html`, `assets/`, `.nojekyll`, this README) to the repo root.
3. Repo → **Settings → Pages** → Source: *Deploy from a branch* → Branch: `main` / `(root)` → Save.
4. Wait ~1 minute and open the URL.

```bash
git init
git add .
git commit -m "Portfolio"
git branch -M main
git remote add origin https://github.com/Rahul9994/Rahul9994.github.io.git
git push -u origin main
```

## Editing content

Almost everything lives in **`assets/js/data.js`**:

| What | Key |
| --- | --- |
| Selected projects (the first three get the large layout) | `featured` |
| Repository list (titles, descriptions, categories, images) | `repos` |
| Certificates (title, issuer, date, category) | `certs` |
| Badges | `badges` |
| Skill rows, and the captions under the hero photo | `skills`, `heroChips` |

- **New GitHub repos appear automatically.** On load, the site fetches `api.github.com/users/Rahul9994/repos` (cached for 1 hour) and adds any repo not already in `data.js`. They are listed after the ones you have written up, so add an entry to `repos` to move one up and give it a custom title, description and image.
- **New certificate:** drop `name.webp` (full size) and `name_thumb.webp` (~720px wide) into `assets/img/certs/` and add `{ file: "name", ... }` to `certs`.
- About, Experience and Contact text is in `index.html`, and so are the four callouts in the title sequence (`mg-call`).
- Colours are CSS variables at the top of `assets/css/style.css`; the canvas graphics read the same ones.
- The opening, hero terrain and title sequence are in `assets/js/motion.js`.
- The animated project boxes are in `assets/js/scenes.js`. A project picks its animation with `scene: "name"` in `data.js`; without one, its box still gets a moving camera.

## Preview locally

```bash
python -m http.server 5500
```

Then open http://localhost:5500.

## Notes

- Keyboard: `T` toggles the theme, `Esc` skips the intro, arrow keys move through the certificate viewer.
- Respects `prefers-reduced-motion`; the intro runs in full once per browser session, in a short version when you reload at the top of the page, and not at all on deep links. "Replay intro" in the footer plays it again.
- If you move the site to another URL, update the `og:image` and `og:url` meta tags in `index.html`.

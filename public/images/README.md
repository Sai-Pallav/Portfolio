# About portrait

About uses the existing transparent `src/assets/about-portrait.webp` with `about-portrait.png` as a fallback. To change the portrait later, replace both cutouts or update the imports in `src/components/sections/about/PhotoCard.jsx`.

The About name, role, and university come from `src/data/personal.jsx`. The introduction, campus reach, focus, and toolkit in `src/components/sections/about/About.jsx` draw on the existing profile and skills data.

## Prepare a cutout locally

For a future photograph that needs background removal, install the optional CPU dependencies in Python 3.12 and run the script from the project root.

```powershell
python -m pip install "rembg[cpu]"
python tools/remove_background.py --source path/to/photo.png --output path/to/cutout.png --webp
```

The first run may download the U²-Net model. The script keeps the source dimensions, applies alpha matting, and writes a lossless PNG. With `--webp`, it also exports a lossless WebP when that file is smaller.

## Run the site and adjust the reveal

```powershell
npm ci
npm run dev
npm run build
```

Edit `src/components/sections/about/AboutTileWall.jsx` to adjust the square tile sizing, portrait mapping, or timeline. Each tile starts from its normalized distance along both axes from the top-right corner. The wave runs from `top 55%` to `center center` on desktop and from `top 85%` to `center 46%` on mobile. Scrolling up reverses the same timeline, including after completion. At 98.5% the seamless portrait supports a single local hover slice on fine pointers. Reduced-motion mode shows the copy and continuous portrait immediately.

On desktop, tiles whose visible rotations never overlap share the same rendered slab. The text-side slabs hold their angles when the wave reaches the headline. The portrait finishes opening, and scrolling back above the headline resumes the text-side motion in reverse. A portrait slab reuses one face and switches from the matte front to the mapped image at the edge-on angle. The flat wall and completed portrait slices cover the near-flat endpoints, so only visibly angled tiles near the viewport need their own 3D layers. Wide desktop layouts shorten the individual turns to limit how many slabs rotate together while keeping the same full scroll range.

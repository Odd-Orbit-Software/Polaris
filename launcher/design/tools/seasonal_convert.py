"""Key, clean, align and export the seasonal Orbi art (Phase 7.2).
usage: python seasonal_convert.py <launcher dir> <work dir> [raw theme folder ...]
Needs opencv-python-headless + numpy, and ImageMagick's `magick` for the webp export.
Reads design/raw/seasonal/<raw>/<pose>.jpg, aligns each to design/cutouts/orbi-<pose>.png, and writes
polaris/app/assets/img/seasonal/<id>/<pose>.webp plus polaris/app/js/seasonal-art.js (placement boxes).
Intermediate PNGs and manifest.json stay in <work dir> for checking."""
import sys, os, json, subprocess
import numpy as np, cv2

L = sys.argv[1]
OUT = sys.argv[2]
ONLY = set(sys.argv[3:])
WEBP = os.path.join(L, 'polaris/app/assets/img/seasonal')
ARTJS = os.path.join(L, 'polaris/app/js/seasonal-art.js')
RAW = os.path.join(L, 'design/raw/seasonal')
CUT = os.path.join(L, 'design/cutouts')
THEMES = {'birthday': 'birthday', 'christmas': 'christmas', 'easter': 'easter', 'halloween': 'halloween',
          'meteor': 'perseids', 'newyears': 'newyear', 'stpatricks': 'stpatricks'}
# pose: (default cutout, final webp height, flop)
POSES = {'sitting': ('orbi-sitting.png', 360, False), 'welcome': ('orbi-welcome.png', 1000, False),
         'tinkering': ('orbi-tinkering.png', 800, True), 'sleeping': ('orbi-sleeping.png', 480, False)}


def key(bgr):
    f = bgr.astype(np.float32)
    b, g, r = f[..., 0], f[..., 1], f[..., 2]
    d = g - np.maximum(r, b)                      # green dominance
    H, W = d.shape
    greenish = (d > 25).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(greenish, 4)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(border))
    # Row profile of the background's green dominance (handles vertical gradients)
    dm = np.where(bg, d, np.nan)
    with np.errstate(all='ignore'):
        prof = np.nanmedian(dm, axis=1)
    idx = np.arange(H); ok = ~np.isnan(prof)
    prof = np.interp(idx, idx[ok], prof[ok])
    prof = cv2.GaussianBlur(prof.reshape(-1, 1).astype(np.float32), (1, 0), 25).ravel()
    # Row profile of the backdrop colour, to test enclosed green regions against
    cprof = []
    for c in range(3):
        cm = np.where(bg, f[..., c], np.nan)
        with np.errstate(all='ignore'):
            pc = np.nanmedian(cm, axis=1)
        cprof.append(np.interp(idx, idx[ok], pc[ok]))
    cprof = np.stack(cprof, 1)
    # Enclosed green holes (gaps between arm and body) are background when they match the backdrop
    # colour on those rows; shamrock pins and costume greens differ from it and stay
    for i in range(1, n):
        if i in border or st[i, cv2.CC_STAT_AREA] < 30:
            continue
        m = lab == i
        rows = np.nonzero(m)[0]
        dist = np.linalg.norm(np.median(f[m], axis=0) - np.median(cprof[rows], axis=0))
        if dist < 32:
            bg |= m
    rel = d / np.maximum(prof, 30)[:, None]
    soft = 1 - np.clip((rel - 0.22) / 0.5, 0, 1)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    bgu = bg.astype(np.uint8)
    band = (cv2.dilate(bgu, k) - cv2.erode(bgu, k)) > 0
    alpha = np.where(bg, 0.0, 1.0)
    alpha[band] = soft[band]
    alpha = cv2.GaussianBlur(alpha.astype(np.float32), (0, 0), 0.6)
    # Despill only around the edge so costume greens survive
    spill = cv2.dilate(band.astype(np.uint8), k, iterations=2) > 0
    g2 = np.minimum(g, np.maximum(r, b) * 1.04)
    out = f.copy(); out[..., 1] = np.where(spill, g2, g)
    return out.clip(0, 255).astype(np.uint8), alpha


def clean(alpha):
    """Drop Gemini's ghost leftovers: keep the body and props near it."""
    m = (alpha > 0.5).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
    main = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    x, y, w, h = st[main, :4]
    keep = np.zeros(n, bool); keep[main] = True
    ex = 0.3 * w
    for i in range(1, n):
        cx = st[i, 0] + st[i, 2] / 2.0; cy = st[i, 1] + st[i, 3] / 2.0
        if st[i, cv2.CC_STAT_AREA] >= 400 and x - ex <= cx <= x + w + ex and y - 0.1 * h <= cy <= y + 1.1 * h:
            keep[i] = True
    km = keep[lab].astype(np.uint8)
    km = cv2.dilate(km, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    return alpha * km, [(int(i), int(st[i, 4]), bool(keep[i])) for i in range(1, n) if st[i, 4] >= 400]


sift = cv2.SIFT_create(nfeatures=6000)


def register(ref_rgba, img, alpha):
    """Similarity transform (scale + translation) mapping img coords -> ref coords."""
    rg = cv2.cvtColor(ref_rgba[..., :3], cv2.COLOR_BGR2GRAY)
    rm = (ref_rgba[..., 3] > 230).astype(np.uint8) * 255
    ig = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    im = (alpha > 0.9).astype(np.uint8) * 255
    k1, d1 = sift.detectAndCompute(ig, im)
    k2, d2 = sift.detectAndCompute(rg, rm)
    matches = cv2.BFMatcher().knnMatch(d1, d2, k=2)
    good = [m for m, n2 in matches if m.distance < 0.75 * n2.distance]
    src = np.float32([k1[m.queryIdx].pt for m in good]); dst = np.float32([k2[m.trainIdx].pt for m in good])
    M, inl = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC, ransacReprojThreshold=4, maxIters=20000, confidence=0.999)
    inl = inl.ravel().astype(bool)
    s = float(np.hypot(M[0, 0], M[1, 0])); ang = float(np.degrees(np.arctan2(M[1, 0], M[0, 0])))
    # Refit with rotation fixed at zero
    t = np.median(dst[inl] - s * src[inl], axis=0)
    resid = np.median(np.linalg.norm(dst[inl] - (s * src[inl] + t), axis=1))
    return s, t, ang, int(inl.sum()), len(good), float(resid)


manifest = {}
for raw_id, tid in THEMES.items():
    if ONLY and raw_id not in ONLY and tid not in ONLY:
        continue
    for pose, (cut, H_out, flop) in POSES.items():
        ref = cv2.imread(os.path.join(CUT, cut), cv2.IMREAD_UNCHANGED)
        Hr, Wr = ref.shape[:2]
        img = cv2.imread(os.path.join(RAW, raw_id, pose + '.jpg'))
        rgb, alpha = key(img)
        alpha, comps = clean(alpha)
        s, t, ang, ninl, ngood, resid = register(ref, rgb, alpha)
        f = H_out / float(Hr)                        # ref px -> webp px
        S = s * f
        # Content bbox in raw coords
        ys, xs = np.nonzero(alpha > 0.02)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        pm = np.dstack([rgb.astype(np.float32) * alpha[..., None], alpha * 255])  # premultiplied
        crop = pm[y0:y1, x0:x1]
        # Place the crop: its raw origin (x0,y0) maps to S*(x0,y0)+t*f in webp px; snap the origin to whole px
        ox = S * x0 + t[0] * f; oy = S * y0 + t[1] * f
        oxi, oyi = int(np.floor(ox)), int(np.floor(oy))
        w = int(np.ceil(ox + S * (x1 - x0))) - oxi; h = int(np.ceil(oy + S * (y1 - y0))) - oyi
        small = cv2.resize(crop, None, fx=S, fy=S, interpolation=cv2.INTER_AREA)
        Mx = np.float32([[1, 0, ox - oxi], [0, 1, oy - oyi]])
        warped = cv2.warpAffine(small, Mx, (w, h), flags=cv2.INTER_LINEAR, borderValue=0)
        a = warped[..., 3:4] / 255.0
        col = np.where(a > 0, warped[..., :3] / np.maximum(a, 1e-6), 0)
        outimg = np.dstack([col, a * 255]).clip(0, 255).astype(np.uint8)
        W0 = Wr * f  # default webp width
        left = oxi
        if flop:
            outimg = outimg[:, ::-1]
            left = W0 - (oxi + w)
        # Trim any fully transparent margin
        ys2, xs2 = np.nonzero(outimg[..., 3] > 2)
        tx0, tx1, ty0, ty1 = xs2.min(), xs2.max() + 1, ys2.min(), ys2.max() + 1
        outimg = outimg[ty0:ty1, tx0:tx1]
        left += tx0; top = oyi + ty0; w, h = tx1 - tx0, ty1 - ty0
        d = os.path.join(OUT, tid); os.makedirs(d, exist_ok=True)
        png = os.path.join(d, pose + '.png')
        cv2.imwrite(png, outimg)
        os.makedirs(os.path.join(WEBP, tid), exist_ok=True)
        subprocess.check_call(['magick', png, '-quality', '90' if pose == 'sitting' else '88',
                               '-define', 'webp:alpha-quality=95', os.path.join(WEBP, tid, pose + '.webp')])
        # All in units of the default image's height, so the page can scale from its CSS height
        manifest.setdefault(tid, {})[pose] = [round(left / H_out, 4), round(top / H_out, 4),
                                              round(w / H_out, 4), round(h / H_out, 4)]
        print('%-10s %-9s scale=%.3f rot=%+.1f inl=%d/%d resid=%.1f  box=(%d,%d %dx%d) of default %dx%d  comps=%s' % (
            tid, pose, s, ang, ninl, ngood, resid, left, top, w, h, round(W0), H_out,
            [c for c in comps if c[1] > 1500 or not c[2]][:8]))
old = {}
mp = os.path.join(OUT, 'manifest.json')
if ONLY and os.path.exists(mp):
    old = json.load(open(mp))
old.update(manifest)
json.dump(old, open(mp, 'w'), indent=1, sort_keys=True)

lines = ['/* Generated by launcher/design/tools/seasonal_convert.py; do not edit by hand.',
         '   Where each seasonal image sits relative to the normal Orbi of the same pose:',
         "   [left, top, width, height] in units of the normal image's height. */",
         'window.SEASONAL_ART = {']
ids = sorted(old)
for i, t in enumerate(ids):
    poses = ', '.join('%s: %s' % (p, json.dumps(v)) for p, v in sorted(old[t].items()))
    lines.append('  %s: { %s }%s' % (t, poses, ',' if i < len(ids) - 1 else ''))
lines.append('};')
open(ARTJS, 'w').write('\n'.join(lines) + '\n')

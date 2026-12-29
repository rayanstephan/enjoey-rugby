# Tidies img/joey-close.png after face_fit.py: takes away the ends of the fringe that lie over the brows, softens the dark
# corners of the moustache and closes the mouth (the gap between the lips gets lip colour, dark in the middle).
# python3 tools/face_clean.py <fitted.png> img/joey-close.png
import sys, numpy as np, cv2
a = cv2.imread(sys.argv[1], cv2.IMREAD_UNCHANGED).astype(np.float32); X0, Y0 = 285, 379
yy, xx = np.mgrid[0:1024, 0:1024].astype(np.float32); u, v = (xx - X0) * 2, (yy - Y0) * 2
line = np.interp(u, [150, 225, 262, 285, 330, 400, 450, 500, 530, 590, 640, 680, 720, 800], [180, 150, 130, 108, 95, 97, 92, 100, 104, 95, 103, 130, 170, 190])
a[..., 3] *= np.clip((v - line + 4) / 12, 0, 1) # everything over the brows
sm = cv2.GaussianBlur(a[..., :3] * (a[..., 3:] / 255), (0, 0), 14) / (cv2.GaussianBlur(a[..., 3], (0, 0), 14)[..., None] / 255 + 1e-3)
for cx in (352, 552):
    w = 0.6 * np.exp(-(((u - cx) / 34) ** 2 + ((v - 742) / 62) ** 2))[..., None]; a[..., :3] = a[..., :3] * (1 - w) + (sm * 0.55 + np.float32([118, 146, 190]) * 0.45) * w
hole = ((a[..., 3] < 250) & (u > 365) & (u < 535) & (v > 725) & (v < 840)).astype(np.uint8); hole = cv2.dilate(hole, np.ones((3, 3), np.uint8))
fill = cv2.inpaint(np.clip(a[..., :3], 0, 255).astype(np.uint8), hole, 5, cv2.INPAINT_TELEA).astype(np.float32); d = cv2.distanceTransform(hole, cv2.DIST_L2, 5)[..., None]; dark = 1 - 0.62 * np.clip((d - 2) / 9, 0, 1)
m = hole[..., None].astype(np.float32); a[..., :3] = a[..., :3] * (1 - m) + fill * dark * m; a[..., 3] = np.where(hole > 0, 255, a[..., 3])
cv2.imwrite(sys.argv[2], np.clip(a, 0, 255).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 9])

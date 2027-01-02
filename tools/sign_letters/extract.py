import io
import sys
import zipfile
from collections import Counter

import numpy as np
from PIL import Image
import mediapipe as mp
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision

ZIP, MODEL, OUT = sys.argv[1:4]

options = vision.HandLandmarkerOptions(
    base_options=mp_python.BaseOptions(model_asset_path=MODEL),
    num_hands=1,
    min_hand_detection_confidence=0.15,
    min_hand_presence_confidence=0.15,
)
detector = vision.HandLandmarker.create_from_options(options)


def normalize(points, handedness):
    pts = np.array([[p.x, p.y, p.z] for p in points], dtype=np.float32)
    if handedness == 'Left':
        pts[:, 0] = -pts[:, 0]
    pts -= pts[0]
    scale = np.linalg.norm(pts[9] - pts[0])
    if scale < 1e-6:
        return None
    pts /= scale
    return pts.reshape(-1)


features, labels, skipped = [], [], Counter()
with zipfile.ZipFile(ZIP) as z:
    names = [n for n in z.namelist() if n.count('/') == 2 and n.lower().endswith(('.jpg', '.jpeg', '.png'))]
    for name in sorted(names):
        label = name.split('/')[1]
        data = z.read(name)
        rgb = np.array(Image.open(io.BytesIO(data)).convert('RGB'))
        image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        result = detector.detect(image)
        if not result.hand_landmarks:
            skipped[label] += 1
            continue
        feat = normalize(result.hand_landmarks[0], result.handedness[0][0].category_name)
        if feat is None:
            skipped[label] += 1
            continue
        features.append(feat)
        labels.append(label)

X = np.stack(features)
y = np.array(labels)
np.savez(OUT, X=X, y=y)
print('kept', len(y), 'features', X.shape)
print('skipped total', sum(skipped.values()), dict(skipped))
print('per label', sorted(Counter(labels).items()))

# Sign letter model

Trains the static fingerspelling classifier bundled at `mobile/assets/sign/letters.json`.

Data: "American Sign Language Dataset" by Ayush Thakur, Kaggle (`ayuraj/asl-dataset`), licensed CC0 1.0. The archive contains the image set twice (`asl_dataset/<label>/` and `asl_dataset/asl_dataset/<label>/`); only the top-level copy is used.

Steps (Python 3.11, `pip install mediapipe numpy scikit-learn pillow`, and the MediaPipe hand landmarker model `hand_landmarker.task`):

```bash
python extract.py asl.zip hand_landmarker.task features.npz
python train.py features.npz ../../mobile/assets/sign
```

Results at time of training: 2,011 of 2,515 images yielded a hand (the rest are skipped). Held-out accuracy on a random 20% split is 88.3%. That split is not signer-independent, so expect lower accuracy on new users. Letters j and z involve motion and are classified from a single frame, so they are unreliable. Labels are digits 0-9 and letters a-z.

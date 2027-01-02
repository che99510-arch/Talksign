import json
import sys

import numpy as np
from sklearn.metrics import classification_report
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier

FEATURES, OUT_DIR = sys.argv[1:3]
data = np.load(FEATURES)
X, y = data['X'], data['y']
labels = sorted(set(y.tolist()))
label_index = {label: i for i, label in enumerate(labels)}
Y = np.array([label_index[v] for v in y])

X_train, X_test, y_train, y_test = train_test_split(X, Y, test_size=0.2, stratify=Y, random_state=0)

model = MLPClassifier(
    hidden_layer_sizes=(128, 64),
    activation='relu',
    alpha=1e-4,
    max_iter=600,
    early_stopping=True,
    validation_fraction=0.1,
    n_iter_no_change=25,
    random_state=0,
)
model.fit(X_train, y_train)

pred = model.predict(X_test)
accuracy = float((pred == y_test).mean())
print('samples', len(Y), 'classes', len(labels))
print('held-out accuracy', round(accuracy, 4))
print(classification_report(y_test, pred, target_names=labels, digits=3, zero_division=0))

payload = {
    'version': 1,
    'labels': labels,
    'input': 'wrist-centred 21 hand landmarks (x, y, z), left hand mirrored on x, divided by wrist-to-middle-MCP distance; 63 values',
    'layers': [],
    'heldOutAccuracy': round(accuracy, 4),
}
for W, b in zip(model.coefs_, model.intercepts_):
    payload['layers'].append({
        'weights': np.round(W, 6).tolist(),
        'bias': np.round(b, 6).tolist(),
    })
payload['activation'] = 'relu'
with open(f'{OUT_DIR}/letters.json', 'w') as f:
    json.dump(payload, f, separators=(',', ':'))

reference_inputs = X_test[:5]
reference_probs = model.predict_proba(reference_inputs)
with open(f'{OUT_DIR}/reference.json', 'w') as f:
    json.dump({
        'inputs': np.round(reference_inputs, 6).tolist(),
        'probs': np.round(reference_probs, 6).tolist(),
        'labels': labels,
    }, f)
print('exported')

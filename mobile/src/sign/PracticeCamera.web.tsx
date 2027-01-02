import { useEffect, useRef } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

import type { PracticeCameraProps } from './PracticeCamera';
import type { HandFrame } from './practice';

export const PRACTICE_CAMERA_SUPPORTED = true;

let landmarkerPromise: Promise<HandLandmarker> | null = null;

function loadLandmarker(): Promise<HandLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = FilesetResolver.forVisionTasks('/mediapipe/wasm')
      .then((files) =>
        HandLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: '/mediapipe/hand_landmarker.task' },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.15,
          minHandPresenceConfidence: 0.15,
        }),
      )
      .catch((error: unknown) => {
        landmarkerPromise = null;
        throw error;
      });
  }
  return landmarkerPromise;
}

function cameraProblem(error: unknown): string {
  if (error instanceof DOMException && error.name === 'NotAllowedError') {
    return 'Allow camera access in your browser to practise.';
  }
  return 'Camera practice could not start on this device.';
}

export function PracticeCamera({ onFrame, onStatus }: PracticeCameraProps) {
  const video = useRef<HTMLVideoElement>(null);
  const frameHandler = useRef(onFrame);
  const statusHandler = useRef(onStatus);
  frameHandler.current = onFrame;
  statusHandler.current = onStatus;

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    let frame = 0;

    statusHandler.current({ kind: 'loading' });
    (async () => {
      try {
        const landmarker = await loadLandmarker();
        const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        if (cancelled) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = media;
        const element = video.current;
        if (!element) return;
        element.srcObject = media;
        await element.play();
        statusHandler.current({ kind: 'ready' });

        let lastTime = -1;
        const tick = () => {
          if (cancelled) return;
          if (element.readyState >= 2 && element.currentTime !== lastTime) {
            lastTime = element.currentTime;
            const result = landmarker.detectForVideo(element, performance.now());
            const points = result.landmarks[0];
            const handedness = result.handedness[0]?.[0]?.categoryName;
            const hand: HandFrame | null =
              points && (handedness === 'Left' || handedness === 'Right') ? { points, handedness } : null;
            frameHandler.current(hand);
          }
          frame = requestAnimationFrame(tick);
        };
        tick();
      } catch (error) {
        if (!cancelled) statusHandler.current({ kind: 'error', message: cameraProblem(error) });
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <video
      ref={video}
      autoPlay
      muted
      playsInline
      aria-label="Your camera, for practice"
      style={{ width: '100%', borderRadius: 12, background: '#000', transform: 'scaleX(-1)' }}
    />
  );
}

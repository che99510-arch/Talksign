import type { CameraStatus, HandFrame } from './practice';

export const PRACTICE_CAMERA_SUPPORTED = false;

export type PracticeCameraProps = {
  onFrame: (frame: HandFrame | null) => void;
  onStatus: (status: CameraStatus) => void;
};

export function PracticeCamera(_props: PracticeCameraProps): null {
  return null;
}

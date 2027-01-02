import type { Capability } from '../api/types';

export function tierLabel(capability: Pick<Capability, 'tier' | 'available'>): string {
  if (!capability.available) return 'Not available now';
  switch (capability.tier) {
    case 'verified':
      return 'Reviewed by Deaf reviewers';
    case 'human':
      return 'Human interpreter';
    case 'automatic':
      return 'Automatic';
    case 'unavailable':
      return 'Not available';
  }
}

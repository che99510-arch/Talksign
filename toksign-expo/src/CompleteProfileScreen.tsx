import React from 'react';

import { AuthFrame, LinkButton } from './authUi';
import { ProfileIdentityForm, ProfilePhotoEditor } from './ProfileEditor';
import type { User } from './types';

type Props = {
  user: User;
  onDone: () => void;
};

export default function CompleteProfileScreen({ user, onDone }: Props) {
  return (
    <AuthFrame
      title="Set up your profile"
      subtitle="Add a photo, the name others see, and a username. You can change these any time in Profile."
    >
      <ProfilePhotoEditor user={user} />
      <ProfileIdentityForm user={user} onSaved={onDone} />
      <LinkButton label="Skip for now" onPress={onDone} />
    </AuthFrame>
  );
}

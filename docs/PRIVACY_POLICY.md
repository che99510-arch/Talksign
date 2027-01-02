# Privacy Policy — BridgeSign

**Last updated:** 28 December 2026 (draft — review before publishing)

BridgeSign helps Deaf, hard-of-hearing, and speaking people communicate through
text chat, voice and video calls with live captions, and sign-language features.
This policy explains what BridgeSign stores, what it sends, who receives it, and
what you control.

**Contact:** che44367@gmail.com
**Developer:** Group 7, BridgeSign class project

## 1. What we collect

**Account**
- Full name and email address (required to create an account).
- Password, stored only as a salted hash. We cannot read it.
- Optional: phone number, username, display name, and a profile photo.

**Profile and preferences**
- Whether you can be found by search (off by default).
- Communication mode, preferred language, sign system.
- Accessibility settings: caption size, high contrast, auto-play sign clips,
  auto-speak typed messages, your quick phrases, and the spoken voice you chose.

**Messages**
- Text messages you send in conversations. Recipients in that conversation can
  read them.
- Voice notes and sign clips you send: the audio or video file, its length, and
  any caption you add. They are stored on our server and shared with the other
  people in that conversation.

**Calls**
- Call records: who called whom (for group calls, which members joined and when), audio or video, status, and start and end times.
- Interpreter requests: for a 1:1 call, who asked for a sign language interpreter,
  whether the other person agreed, and when it was connected or closed. Only the
  two people on the call and the staff who arrange interpreters can see these
  records.
- Call audio and video are carried by LiveKit media servers while the call is
  active. BridgeSign does not record calls.

**Captions**
- When captions are on during a call, the call's speech is converted to text by
  a speech-recognition model that runs on our server. Captions are sent to people
  in the call. They are not saved.
- Everyone in the call can see that captions are running. Each person can turn
  off sharing their own speech in captions at any time; their speech is then not
  transcribed for anyone.

**Notifications**
- A push token for your device, so we can send you notifications.
- Notifications say only "New message" or "Incoming call", with a conversation or
  call number. They never include message text.

**Sign feedback**
- In the Sign library you can mark a sign translation as "was right" or "was
  wrong". Each feedback item stores the phrase you typed, the sign output the app
  showed, the model version, your account, and the time.
- The first time you send feedback, the app asks whether you want to share it to
  help improve sign translations. This is optional and off until you agree. If you
  agree, the phrase, the sign output, and your answer are used to review and improve
  the sign translations. If you decline, your feedback stays in your account only.
- You can change this at any time in Settings > Privacy > Share sign feedback.
  Turning it off stops future sharing and stops sharing feedback you already gave.
- Feedback never includes camera images or landmarks.
- You can delete your sign feedback by deleting your account.

**Camera and sign recognition**
- The camera is used for video calls and to record sign clips you choose to send.
  A sign clip is uploaded only when you send it.
- BridgeSign does not currently recognise signing from your camera, and no camera
  landmarks are collected.

**Device and session**
- Your sign-in session is kept in secure device storage (Keychain on iOS,
  Keystore on Android).
- Server logs record events such as sign-in, account creation, and call creation,
  with account and call numbers. We do not intentionally log message text, email
  addresses, or phone numbers.

**Device permissions**
- Camera: for video calls and recording sign clips.
- Microphone: for calls, live captions, and voice notes.
- Notifications: optional, for message and call alerts.

## 2. How we use it

We use your information to:
- create and secure your account and keep you signed in;
- deliver messages, calls, captions, and notifications;
- apply your accessibility and communication settings;
- keep the service running and investigate faults.

We do not use your messages or calls to train AI models.

## 3. Who receives your information

- **Sign language interpreters:** an interpreter joins a call only after both
  people agree to it. The interpreter can see and hear the call while they are
  connected. Either person can end the interpreter at any time. Interpreters are
  arranged by BridgeSign staff; no outside interpreter company receives your call.
- **Infrastructure providers:** Render, which hosts our server and database;
  Cloudflare R2, which stores profile photos, message media, and sign clips; and
  LiveKit Cloud, which carries call audio and video.
- **Notification delivery:** the Expo push service sends notifications through
  Google (Android) and Apple (iOS). They receive your push token and the short
  notification text above.
- **Other people:** your profile details and messages are visible to the people
  in your conversations. Search finds you only if you turn on "Discoverable" and
  someone searches your exact email, username, or phone number.

We do not sell your personal information, share it with advertisers, or include
advertising or analytics SDKs in the app.

## 4. Keeping and deleting your data

- Messages, call records, and profile information are kept until you delete them
  or delete your account.
- Calls that nobody answers within 45 seconds are marked as missed.
- A group call ends after 3 minutes when you are the only person still in it.
- You can delete a message you sent by long pressing it in the chat and
  confirming. It is removed for everyone in the conversation, along with any voice
  note or sign clip attached to it.
- **Delete your account:** Settings → Delete account. You confirm with your
  password. This permanently removes your account, your profile and profile photo,
  your push tokens, the messages you sent (and their files), call records that
  involve you, and any sign feedback you submitted. Your sessions are signed out.
  You can also delete your account from a web page, without the app, at
  `<API host>/delete-account/`, using your email and password.
- Backups: copies of the database are kept for up to 7 days before they are
  overwritten. Deleted data stays in those backups until then.

## 5. Security

- In production, data travels over encrypted connections (HTTPS and WSS).
- Passwords are stored as salted hashes.
- Sign-in tokens are short-lived, rotated on use, and revoked when you sign out or
  delete your account.
- Private files, such as message attachments and sign clips, are kept outside the
  public file path.

No system is perfectly secure. If we learn of a breach affecting your data, we will
tell you as the law requires.

## 6. AI features

BridgeSign uses automated speech recognition for captions and a sign library for
text-to-sign. Only verified sign clips are played. A clip is verified only after
two Deaf reviewers approve it and no reviewer rejects it. The approving reviewers'
display names are shown as credit on that clip. Reviewer status is granted by staff
only. Words without a verified clip are not translated.

Spoken text uses the voices installed on your device. The Settings screen lets you
pick one. The app does not send the text you speak to a separate voice service.

Automated results can be wrong. BridgeSign is an aid, not a qualified human
interpreter. Do not rely on it for medical, legal, or emergency situations. The
app shows this warning in the sign library and in the live captions panel.

## 7. Children

BridgeSign is intended for people aged 13 and over. We do not knowingly collect
personal information from children under 13. If you believe a child under 13 has
given us information, contact us and we will delete it.

## 8. Your rights

You can:
- view and change your profile and preferences in the app;
- download a copy of your data in Settings, after entering your password. The
  copy is a JSON file and includes your account, profile, conversations, messages
  you sent, call records, and sign feedback. It does not include photos, sign
  clips, or voice notes themselves, which are listed by name only;
- delete your account in Settings;
- ask us to correct or delete your data, using the contact above.

Depending on where you live, you may have further rights under data-protection law,
including the right to complain to your local data-protection authority.

## 9. Changes

If we make material changes, we will show the new policy in the app and, where the
law requires, ask you to agree to it again. The "Last updated" date will change.

import '../models/models.dart';

/// Seed dataset used whenever the app runs without a backend (blueprint
/// personas from Section 3.1, so demos match the product's users).
abstract final class MockData {
  static const me = Person(
    id: 'me',
    name: 'You',
    initials: 'TS',
    communicationMode: CommunicationMode.sign,
    isMe: true,
  );

  static const amara = Person(
    id: 'amara',
    name: 'Amara Okoye',
    initials: 'AO',
    communicationMode: CommunicationMode.sign,
  );

  static const tunde = Person(
    id: 'tunde',
    name: 'Tunde Ekwe',
    initials: 'TE',
    communicationMode: CommunicationMode.voice,
  );

  static const grace = Person(
    id: 'grace',
    name: 'Grace Mbah',
    initials: 'GM',
    communicationMode: CommunicationMode.speakForMe,
  );

  static const people = [amara, tunde, grace, me];

  static Person byId(String id) =>
      people.firstWhere((p) => p.id == id, orElse: () => people.first);

  /// MVP BSL vocabulary (blueprint: 50–100 isolated signs; entries here are
  /// seeded examples, each one must carry validator sign-off before a real
  /// clip ships behind it).
  static final List<SignEntry> vocabulary = const [
    SignEntry(
      id: 'sg-hello',
      gloss: 'HELLO',
      word: 'hello',
      language: 'bsl',
      validatorSignedOff: true,
    ),
    SignEntry(
      id: 'sg-thankyou',
      gloss: 'THANK YOU',
      word: 'thank you',
      language: 'bsl',
      validatorSignedOff: true,
    ),
    SignEntry(
      id: 'sg-yes',
      gloss: 'YES',
      word: 'yes',
      language: 'bsl',
      validatorSignedOff: true,
    ),
    SignEntry(
      id: 'sg-no',
      gloss: 'NO',
      word: 'no',
      language: 'bsl',
      validatorSignedOff: true,
    ),
    SignEntry(
      id: 'sg-howareyou',
      gloss: 'HOW YOU',
      word: 'how are you',
      language: 'bsl',
      validatorSignedOff: true,
    ),
    SignEntry(
      id: 'sg-help',
      gloss: 'HELP',
      word: 'help',
      language: 'bsl',
      validatorSignedOff: true,
    ),
    SignEntry(
      id: 'sg-good',
      gloss: 'GOOD',
      word: 'good',
      language: 'bsl',
      validatorSignedOff: true,
    ),
    SignEntry(
      id: 'sg-bad',
      gloss: 'BAD',
      word: 'bad',
      language: 'bsl',
      validatorSignedOff: false,
    ),
    SignEntry(
      id: 'sg-name',
      gloss: 'NAME',
      word: 'name',
      language: 'bsl',
      validatorSignedOff: true,
    ),
    SignEntry(
      id: 'sg-please',
      gloss: 'PLEASE',
      word: 'please',
      language: 'bsl',
      validatorSignedOff: false,
    ),
    // ---- Curriculum additions (see curriculum.dart) -------------------------
    SignEntry(id: 'sg-goodbye', gloss: 'GOODBYE', word: 'goodbye', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-sorry', gloss: 'SORRY', word: 'sorry', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-morning', gloss: 'MORNING', word: 'morning', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-my', gloss: 'MY', word: 'my', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-you', gloss: 'YOU', word: 'you', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-how', gloss: 'HOW', word: 'how', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-thank', gloss: 'THANK', word: 'thank', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-one', gloss: 'ONE', word: 'one', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-two', gloss: 'TWO', word: 'two', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-three', gloss: 'THREE', word: 'three', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-four', gloss: 'FOUR', word: 'four', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-five', gloss: 'FIVE', word: 'five', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-six', gloss: 'SIX', word: 'six', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-seven', gloss: 'SEVEN', word: 'seven', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-eight', gloss: 'EIGHT', word: 'eight', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-nine', gloss: 'NINE', word: 'nine', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-ten', gloss: 'TEN', word: 'ten', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-mother', gloss: 'MOTHER', word: 'mother', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-father', gloss: 'FATHER', word: 'father', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-sister', gloss: 'SISTER', word: 'sister', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-brother', gloss: 'BROTHER', word: 'brother', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-family', gloss: 'FAMILY', word: 'family', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-friend', gloss: 'FRIEND', word: 'friend', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-teacher', gloss: 'TEACHER', word: 'teacher', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-student', gloss: 'STUDENT', word: 'student', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-happy', gloss: 'HAPPY', word: 'happy', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-sad', gloss: 'SAD', word: 'sad', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-tired', gloss: 'TIRED', word: 'tired', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-hungry', gloss: 'HUNGRY', word: 'hungry', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-ok', gloss: 'OK', word: 'ok', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-what', gloss: 'WHAT', word: 'what', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-where', gloss: 'WHERE', word: 'where', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-who', gloss: 'WHO', word: 'who', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-why', gloss: 'WHY', word: 'why', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-when', gloss: 'WHEN', word: 'when', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-i', gloss: 'I', word: 'i', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-not', gloss: 'NOT', word: 'not', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-understand', gloss: 'UNDERSTAND', word: 'understand', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-again', gloss: 'AGAIN', word: 'again', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-slow', gloss: 'SLOW', word: 'slow', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-need', gloss: 'NEED', word: 'need', language: 'bsl', validatorSignedOff: true),
    SignEntry(id: 'sg-toilet', gloss: 'TOILET', word: 'toilet', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-big', gloss: 'BIG', word: 'big', language: 'bsl', validatorSignedOff: false),
    SignEntry(id: 'sg-stop', gloss: 'STOP', word: 'stop', language: 'bsl', validatorSignedOff: true),
  ];

  static const List<Phrase> quickPhrases = [
    Phrase(text: 'Hello!', glossSeq: ['HELLO']),
    Phrase(text: 'How are you?', glossSeq: ['HOW', 'YOU']),
    Phrase(text: 'Are you ok?', glossSeq: ['YOU', 'OK']),
    Phrase(text: 'Please slow down', glossSeq: ['PLEASE', 'SLOW']),
    Phrase(text: 'Thank you so much', glossSeq: ['THANK', 'YOU', 'BIG']),
  ];

  static const List<Phrase> phrasebook = [
    Phrase(text: 'Good morning', glossSeq: ['GOOD', 'MORNING']),
    Phrase(text: 'My name is …', glossSeq: ['MY', 'NAME']),
    Phrase(text: 'How are you?', glossSeq: ['HOW', 'YOU']),
    Phrase(text: 'Thank you', glossSeq: ['THANK', 'YOU']),
    Phrase(text: 'I need help', glossSeq: ['I', 'NEED', 'HELP']),
    Phrase(text: 'Where is the toilet?', glossSeq: ['TOILET', 'WHERE']),
    Phrase(text: 'I do not understand', glossSeq: ['I', 'NOT', 'UNDERSTAND']),
    Phrase(text: 'Can you repeat that?', glossSeq: ['AGAIN', 'PLEASE']),
  ];

  /// Scripted captions replayed by the demo speech service so the caption
  /// panel behaves like a real stream (partials → finals).
  static const List<(String, String)> captionScript = [
    ('hey, good morning — did the call start okay?', 'Tunde'),
    ('i can see you perfectly now', 'Tunde'),
    ('that sounds great, thank you for showing me', 'Tunde'),
    ('one moment, I will type that instead', 'Tunde'),
  ];

  static const String responsibleAi =
      'TokSign uses AI to help with communication. It can make mistakes and '
      'does not replace a qualified human interpreter. Do not rely on it for '
      'medical, legal or emergency situations.';

  static const String policyVersion = '2026-10-25.1';
}

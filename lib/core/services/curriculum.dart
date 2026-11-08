/// Step-by-step learning curriculum distilled from the six community
/// sign-language courses the team is studying:
///
/// 1. Learn How to Sign ASL (All Videos)
/// 2. Beginner American Sign Language (ASL) Course
/// 3. Conversational Sign Language
/// 4. ASL Basics - All Lessons (Chris Gorges)
/// 5. International Sign Language (ISL) (Marco Pohl)
/// 6. ASL University Playlist (Dr. Bill Vicars / Lifeprint, 610 videos)
///
/// TokSign links out to each source course (attribution + licensing) rather
/// than re-hosting the videos. Every lesson's `steps` are BSL glosses that
/// MUST resolve to an entry in `MockData.vocabulary` — enforced by
/// `test/curriculum_test.dart`, so no lesson can promise a clip the library
/// does not carry.
class LearningUnit {
  const LearningUnit({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.sourceLabel,
    required this.sourceUrl,
    required this.lessons,
    this.fingerspelling = false,
  });

  final String id;
  final String title;
  final String subtitle;
  final String sourceLabel;
  final String sourceUrl;
  final List<Lesson> lessons;

  /// The alphabet unit shows the A–Z fingerspelling grid instead of clips.
  final bool fingerspelling;
}

class Lesson {
  const Lesson({
    required this.title,
    required this.goal,
    required this.steps,
    this.tip,
    this.isAlphabet = false,
  });

  /// Short lesson name.
  final String title;

  /// What you will be able to communicate by the end.
  final String goal;

  /// Ordered BSL glosses — each must exist in the vocabulary library.
  final List<String> steps;

  /// Culture/grammar note (sign languages are not English-on-hands).
  final String? tip;

  /// Special lesson: renders the A–Z fingerspelling practice.
  final bool isAlphabet;
}

abstract final class Curriculum {
  static const List<LearningUnit> units = [
    LearningUnit(
      id: 'alphabet',
      title: 'Fingerspelling alphabet',
      subtitle:
          'The A–Z two-handed BSL alphabet — spell names, places and words '
          'the library has no sign for yet.',
      sourceLabel: 'ASL University · Dr. Bill Vicars',
      sourceUrl:
          'https://www.youtube.com/playlist?list=PL6akqFwEeSpiLwRFA3ZvuOWMwPXwI7NqA',
      fingerspelling: true,
      lessons: [
        Lesson(
          title: 'Letters A–Z',
          goal: 'Read and produce every letter of the fingerspelling alphabet.',
          steps: [],
          isAlphabet: true,
          tip: 'Fingerspelling is not a crutch — it is a real part of BSL used '
              'for names and rare words. Keep letters on a steady beat.',
        ),
      ],
    ),
    LearningUnit(
      id: 'greetings',
      title: 'Greetings & introductions',
      subtitle: 'Open and close a conversation politely — the first lesson in '
          'every beginner course.',
      sourceLabel: 'Beginner ASL Course',
      sourceUrl:
          'https://www.youtube.com/playlist?list=PLM5LuP9jQ6Yx3hQYftTyvpbKexAa_85Wv',
      lessons: [
        Lesson(
          title: 'Say hello',
          goal: 'Greet someone at the start of a chat or call.',
          steps: ['HELLO'],
          tip: 'A raised open hand with a small wave reads as hello in BSL — '
              'eye contact carries the greeting as much as the hand.',
        ),
        Lesson(
          title: 'Good morning',
          goal: 'Time-aware greetings for daytime conversations.',
          steps: ['GOOD', 'MORNING'],
        ),
        Lesson(
          title: 'My name is …',
          goal: 'Introduce yourself; fingerspell your name after NAME.',
          steps: ['MY', 'NAME'],
          tip: 'Point to yourself for MY, then tap two flat hands for NAME, '
              'then fingerspell your name letter by letter.',
        ),
        Lesson(
          title: 'Thank you, please, sorry',
          goal: 'The three politeness markers that keep conversations warm.',
          steps: ['THANK', 'YOU'],
        ),
        Lesson(
          title: 'Goodbye',
          goal: 'Close a conversation naturally.',
          steps: ['GOODBYE'],
        ),
      ],
    ),
    LearningUnit(
      id: 'numbers',
      title: 'Numbers 1–10',
      subtitle: 'Count, confirm quantities, and share phone numbers digit by '
          'digit.',
      sourceLabel: 'ASL Basics · Chris Gorges',
      sourceUrl:
          'https://www.youtube.com/playlist?list=PL2rZQvyPycXJPaPuFSvtlyQxmb6GfNUP_',
      lessons: [
        Lesson(
          title: 'One to five',
          goal: 'Count the first five numbers cleanly.',
          steps: ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'],
          tip: 'Numbers happen near the shoulder — keep them in one place so '
              'the reader can follow a sequence.',
        ),
        Lesson(
          title: 'Six to ten',
          goal: 'Finish the first decade.',
          steps: ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN'],
        ),
      ],
    ),
    LearningUnit(
      id: 'people',
      title: 'People & family',
      subtitle: 'Talk about the people around you — family, friends, school.',
      sourceLabel: 'Learn How to Sign',
      sourceUrl:
          'https://www.youtube.com/playlist?list=PLMN7QCuj6dfaUwmtdkdKhINGZzyGwp7Q1',
      lessons: [
        Lesson(
          title: 'Mother & father',
          goal: 'Name your parents.',
          steps: ['MOTHER', 'FATHER'],
        ),
        Lesson(
          title: 'Sister & brother',
          goal: 'Name your siblings.',
          steps: ['SISTER', 'BROTHER'],
        ),
        Lesson(
          title: 'Family & friend',
          goal: 'Talk about your circle.',
          steps: ['FAMILY', 'FRIEND'],
          tip: 'FAMILY circles both hands forward from the chest — the shape '
              'of the sign itself means the group.',
        ),
        Lesson(
          title: 'Teacher & student',
          goal: 'School and workplace roles.',
          steps: ['TEACHER', 'STUDENT'],
        ),
      ],
    ),
    LearningUnit(
      id: 'feelings',
      title: 'Feelings & states',
      subtitle: 'Say how you are — the most-asked question in any language.',
      sourceLabel: 'Learn How to Sign',
      sourceUrl:
          'https://www.youtube.com/playlist?list=PLMN7QCuj6dfaUwmtdkdKhINGZzyGwp7Q1',
      lessons: [
        Lesson(
          title: 'Happy & sad',
          goal: 'Report your mood in one sign.',
          steps: ['HAPPY', 'SAD'],
          tip: 'Your face is grammar: a happy sign with a flat face reads as '
              'sarcasm, not joy.',
        ),
        Lesson(
          title: 'Tired & hungry',
          goal: 'State physical needs so plans can adjust.',
          steps: ['TIRED', 'HUNGRY'],
        ),
        Lesson(
          title: 'Good, ok, bad',
          goal: 'Quick status checks mid-conversation.',
          steps: ['GOOD', 'OK', 'BAD'],
        ),
      ],
    ),
    LearningUnit(
      id: 'questions',
      title: 'Asking questions',
      subtitle: 'Question words with the raised eyebrows that make them BSL.',
      sourceLabel: 'Conversational Sign Language',
      sourceUrl:
          'https://www.youtube.com/playlist?list=PLMN7QCuj6dfbb9kIdD8ZA298AKl4xKkHX',
      lessons: [
        Lesson(
          title: 'What',
          goal: 'Ask for content you missed.',
          steps: ['WHAT'],
        ),
        Lesson(
          title: 'Where',
          goal: 'Ask for locations.',
          steps: ['WHERE'],
        ),
        Lesson(
          title: 'Who',
          goal: 'Ask about people.',
          steps: ['WHO'],
        ),
        Lesson(
          title: 'Why & when',
          goal: 'Ask about reasons and time.',
          steps: ['WHY', 'WHEN'],
          tip: 'WH-questions carry furrowed brows; yes/no questions raise '
              'them. The face is the question mark.',
        ),
        Lesson(
          title: 'How are you?',
          goal: 'The standard conversation opener.',
          steps: ['HOW', 'YOU'],
        ),
      ],
    ),
    LearningUnit(
      id: 'repair',
      title: 'Keeping the conversation going',
      subtitle: 'Repair phrases — when understanding breaks down, these keep '
          'the chat alive.',
      sourceLabel: 'Conversational Sign Language',
      sourceUrl:
          'https://www.youtube.com/playlist?list=PLMN7QCuj6dfbb9kIdD8ZA298AKl4xKkHX',
      lessons: [
        Lesson(
          title: 'I do not understand',
          goal: 'Signal a breakdown honestly instead of nodding along.',
          steps: ['I', 'NOT', 'UNDERSTAND'],
        ),
        Lesson(
          title: 'Please repeat that',
          goal: 'Ask for a replay of the last signing.',
          steps: ['AGAIN', 'PLEASE'],
        ),
        Lesson(
          title: 'Please slow down',
          goal: 'Control the pace of the conversation.',
          steps: ['PLEASE', 'SLOW'],
        ),
        Lesson(
          title: 'I need help',
          goal: 'Ask for assistance.',
          steps: ['NEED', 'HELP'],
        ),
        Lesson(
          title: 'Stop',
          goal: 'Halt an action or conversation immediately.',
          steps: ['STOP'],
        ),
      ],
    ),
    LearningUnit(
      id: 'international',
      title: 'International Sign',
      subtitle: 'Sign languages differ by country — ISL is a contact language '
          'for international communication, not a universal code.',
      sourceLabel: 'International Sign Language · Marco Pohl',
      sourceUrl:
          'https://www.youtube.com/playlist?list=PLAaLbVyN6pr63Zid_5ZW-epBr7dHpCYJm',
      lessons: [
        Lesson(
          title: 'One language per country',
          goal:
              'Understand why BSL ≠ ASL ≠ ISL, and why TokSign states its '
              'language on every clip.',
          steps: ['HELLO'],
          tip: 'BSL and ASL are different languages with different grammar — '
              'recognising a few ASL signs does not mean you understand BSL. '
              'TokSign ships BSL and labels everything accordingly.',
        ),
      ],
    ),
  ];

  static LearningUnit? byId(String? id) {
    for (final u in units) {
      if (u.id == id) return u;
    }
    return null;
  }

  /// Stable practice-card ids (`unitId/lessonNumber`) shared by the quiz
  /// screen and every due-count badge, so scheduling always agrees.
  static List<String> cardIds({String? unitId}) => [
        for (final u in units)
          if (unitId == null || u.id == unitId)
            for (var i = 1; i <= u.lessons.length; i++) '${u.id}/$i',
      ];
}

/// ---- People ------------------------------------------------------------
class Person {
  const Person({
    required this.id,
    required this.name,
    required this.initials,
    required this.communicationMode,
    this.isMe = false,
  });
  final String id;
  final String name;
  final String initials;
  final CommunicationMode communicationMode;
  final bool isMe;
}

enum CommunicationMode { sign, voice, speakForMe }

/// ---- Conversations & messages -------------------------------------------
class Conversation {
  const Conversation({
    required this.id,
    required this.peer,
    required this.title,
    required this.lastPreview,
    required this.lastAt,
    this.unread = 0,
    this.isGroup = false,
  });
  final String id;
  final Person peer;
  final String title;
  final String lastPreview;
  final DateTime lastAt;
  final int unread;
  final bool isGroup;
}

enum DeliveryState { queued, sending, sent, delivered, read, failed }

class Message {
  const Message({
    required this.id,
    required this.conversationId,
    required this.senderId,
    required this.text,
    required this.at,
    required this.delivery,
    this.isMine = false,
  });
  final String id;
  final String conversationId;
  final String senderId;
  final String text;
  final DateTime at;
  final DeliveryState delivery;
  final bool isMine;

  Message copyWith({DeliveryState? delivery}) => Message(
        id: id,
        conversationId: conversationId,
        senderId: senderId,
        text: text,
        at: at,
        delivery: delivery ?? this.delivery,
        isMine: isMine,
      );
}

/// ---- Signs & clips ------------------------------------------------------
class SignEntry {
  const SignEntry({
    required this.id,
    required this.gloss,
    required this.word,
    required this.language,
    required this.validatorSignedOff,
    this.description,
  });
  final String id;
  final String gloss;
  final String word;
  final String language;
  final bool validatorSignedOff;
  final String? description;
}

/// ---- Captions (speech-to-text) ------------------------------------------
class CaptionSegment {
  const CaptionSegment({
    required this.id,
    required this.text,
    required this.isFinal,
    required this.speaker,
    required this.at,
  });
  final String id;
  final String text;
  final bool isFinal;
  final String speaker;
  final DateTime at;
}

/// ---- Sign recognition (sign-to-text) ------------------------------------
enum ConfidenceTier { high, medium, low, unknown }

class SignCandidate {
  const SignCandidate({required this.word, required this.probability});
  final String word;
  final double probability;
}

class SignResult {
  const SignResult({
    required this.topChoice,
    required this.alternatives,
    required this.tier,
    required this.landmarkQuality,
    required this.modelVersion,
    required this.at,
  });
  final SignCandidate topChoice;
  final List<SignCandidate> alternatives;
  final ConfidenceTier tier;
  final double landmarkQuality;
  final String modelVersion;
  final DateTime at;

  /// The shared confidence policy (document 4.3 Flow B), applied by every
  /// recognition provider so the UI can never show an uncertain result as
  /// certain.
  static ConfidenceTier tierFor(double p) {
    if (p >= 0.85) return ConfidenceTier.high;
    if (p >= 0.60) return ConfidenceTier.medium;
    if (p >= 0.35) return ConfidenceTier.low;
    return ConfidenceTier.unknown;
  }
}

/// ---- Feedback -----------------------------------------------------------
enum FeedbackKind { wasWrong, wasRight }

class FeedbackReport {
  const FeedbackReport({
    required this.id,
    required this.referenceText,
    required this.predictedText,
    required this.kind,
    required this.at,
    required this.modelVersion,
    required this.includeLandmarks,
  });
  final String id;
  final String referenceText;
  final String predictedText;
  final FeedbackKind kind;
  final DateTime at;
  final String modelVersion;
  final bool includeLandmarks;

  Map<String, dynamic> toJson() => {
    'id': id,
    'referenceText': referenceText,
    'predictedText': predictedText,
    'kind': kind.name,
    'at': at.toUtc().toIso8601String(),
    'modelVersion': modelVersion,
    'includeLandmarks': includeLandmarks,
  };
}

/// ---- Consent ------------------------------------------------------------
enum ConsentKind { dataContribution, recording }

class ConsentRecord {
  const ConsentRecord({
    required this.kind,
    required this.granted,
    required this.at,
    required this.policyVersion,
  });
  final ConsentKind kind;
  final bool granted;
  final DateTime at;
  final String policyVersion;
}

/// ---- Phrases (quick replies / phrasebook) --------------------------------
class Phrase {
  const Phrase({required this.text, required this.glossSeq});
  final String text;
  final List<String> glossSeq;
}

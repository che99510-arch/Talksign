// The embedded playlist player exists only on the web (an iframe platform
// view); every other platform gets a card that opens the same playlist in
// the native browser via url_launcher.
export 'playlist_player_stub.dart'
    if (dart.library.html) 'playlist_player_web.dart';

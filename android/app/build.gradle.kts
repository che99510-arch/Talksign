import java.io.FileInputStream
import java.util.Properties

plugins {
    id("com.android.application")
    id("kotlin-android")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Release signing. `android/key.properties` + the upload keystore are
// generated for Play Console uploads and must NEVER be committed — see
// .gitignore. If the file is absent (fresh clone), release builds fall back
// to debug signing so `flutter run --release` still works.
val keystorePropertiesFile = rootProject.file("key.properties")
val keystoreProperties = Properties().apply {
    if (keystorePropertiesFile.exists()) {
        FileInputStream(keystorePropertiesFile).use { load(it) }
    }
}

android {
    // Play Store package name — must be unique and cannot be changed after
    // the first upload. (Replaces the template's com.example.toksign.)
    // Note: pinned to an NDK that is already installed in this SDK
    // (the Flutter template's `flutter.ndkVersion` = 28.2 forces a multi-GB
    // download; AGP 8.11 accepts any recent NDK for its C++/strip tasks).
    namespace = "com.toksign.app"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = "27.1.12297006"

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = JavaVersion.VERSION_17.toString()
    }

    defaultConfig {
        applicationId = "com.toksign.app"
        // Android 8.0+ — covers Play's minimum-SDK policy with margin and
        // lets the vector adaptive icon serve every device (mipmap-anydpi-v26).
        minSdk = 26
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        if (keystorePropertiesFile.exists()) {
            create("release") {
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
                storeFile = file(keystoreProperties.getProperty("storeFile"))
                storePassword = keystoreProperties.getProperty("storePassword")
            }
        }
    }

    buildTypes {
        release {
            signingConfig = if (keystorePropertiesFile.exists()) {
                signingConfigs.getByName("release")
            } else {
                // Placeholder for local dev; Play requires the upload key.
                signingConfigs.getByName("debug")
            }
        }
    }
}

flutter {
    source = "../.."
}

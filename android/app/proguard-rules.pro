# NityaM / Habit Tracker — R8 & ProGuard Keep Rules

# Preserve our native Android AlarmManager JS bridge methods called from WebView
-keepclassmembers class dirgha.nityam.MainActivity$NityaNativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
-keepattributes *Annotation*

# Preserve BroadcastReceivers declared in AndroidManifest.xml
-keep public class dirgha.nityam.AlarmReceiver { *; }
-keep public class dirgha.nityam.NotificationActionReceiver { *; }
-keep public class dirgha.nityam.BootReceiver { *; }

# Kotlinx Serialization
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class dirgha.nityam.**$$serializer { *; }
-keepclassmembers class dirgha.nityam.** {
    *** Companion;
}
-keepclasseswithmembers class dirgha.nityam.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# Room Database
-keep class * extends androidx.room.RoomDatabase
-keep @androidx.room.Entity class *
-dontwarn androidx.room.paging.**

# Firebase & Google Play Services
-keepattributes Signature
-keepattributes EnclosingMethod
-keep class com.google.firebase.** { *; }
-dontwarn com.google.firebase.**
-keep class com.google.android.gms.** { *; }
-dontwarn com.google.android.gms.**

# Networking (OkHttp / Retrofit / Gson)
-dontwarn okhttp3.**
-dontwarn okio.**
-keepattributes Signature
-keepattributes Exceptions
-keep class retrofit2.** { *; }
-keepclasseswithmembers class * {
    @retrofit2.http.* <methods>;
}
-keep class com.google.gson.** { *; }

# PDF Generation (Android PdfDocument / iText / OpenPDF if added)
-keep class android.graphics.pdf.** { *; }
-dontwarn com.itextpdf.**
-dontwarn org.apache.pdfbox.**
-dontwarn com.lowagie.**

# Coroutines & Jetpack Compose
-keepnames class kotlinx.coroutines.internal.MainDispatcherFactory {}
-keepnames class kotlinx.coroutines.CoroutineExceptionHandler {}
-keepclassmembers class * extends androidx.compose.runtime.State { *; }

# Strip verbose debug logs from release builds
-assumenosideeffects class android.util.Log {
    public static int d(...);
    public static int v(...);
}

# Aturan ProGuard untuk build release (tidak dipakai pada APK uji debug).
-keep class id.posisikapal.ujidarat.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

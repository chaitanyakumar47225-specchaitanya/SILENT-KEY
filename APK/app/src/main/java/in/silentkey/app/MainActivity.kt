package `in`.silentkey.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Bundle
import android.os.Message
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.DownloadListener
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import `in`.silentkey.app.ui.theme.SilentKeyBg
import `in`.silentkey.app.ui.theme.SilentKeyMuted
import `in`.silentkey.app.ui.theme.SilentKeyPrimary
import `in`.silentkey.app.ui.theme.SilentKeySurface
import `in`.silentkey.app.ui.theme.SilentKeyText
import `in`.silentkey.app.ui.theme.SilentKeyTheme

class MainActivity : ComponentActivity() {

    companion object {
        const val APP_VERSION = "1.0.0"
        const val WEB_VERSION = "8.5.4"
        const val AD_PLACEMENT_LABEL = "📲 Mobile Application (Android APK)"
        const val DEFAULT_URL = "https://silent-key.in/app.html"
        const val PREFS_NAME = "silent_key_native_prefs"
        const val KEY_AD_TARGET_MODE = "ad_target_mode" // "both" | "mobile" | "website"
    }

    private var mainWebView: WebView? = null
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private lateinit var prefs: SharedPreferences

    // Reactive UI state for Mixed Native Jetpack Compose layers
    private var isSplashVisible by mutableStateOf(true)
    private var isOfflineError by mutableStateOf(false)
    private var oauthPopupWebView by mutableStateOf<WebView?>(null)
    private var adTargetModeState by mutableStateOf("both")

    // Runtime permission launcher for Hardware Microphone (RECORD_AUDIO) & Camera (CAMERA)
    private val mediaPermissionsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { permissions ->
        val audioGranted = permissions[Manifest.permission.RECORD_AUDIO] == true ||
            hasPermission(Manifest.permission.RECORD_AUDIO)
        val cameraGranted = permissions[Manifest.permission.CAMERA] == true ||
            hasPermission(Manifest.permission.CAMERA)

        pendingWebPermissionRequest?.let { req ->
            val grantedList = mutableListOf<String>()
            for (res in req.resources) {
                if (res == PermissionRequest.RESOURCE_AUDIO_CAPTURE && audioGranted) {
                    grantedList.add(res)
                } else if (res == PermissionRequest.RESOURCE_VIDEO_CAPTURE && cameraGranted) {
                    grantedList.add(res)
                } else if (res == PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID) {
                    grantedList.add(res)
                }
            }
            if (grantedList.isNotEmpty()) {
                req.grant(grantedList.toTypedArray())
            } else {
                req.deny()
            }
        }
        pendingWebPermissionRequest = null
    }

    // File & Photo Capture Chooser (<input type="file" accept="image/*,audio/*">)
    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == RESULT_OK) {
            val data = result.data
            val uris: Array<Uri>? = when {
                data?.data != null -> arrayOf(data.data!!)
                data?.clipData != null -> {
                    val clip = data.clipData!!
                    Array(clip.itemCount) { idx -> clip.getItemAt(idx).uri }
                }
                else -> null
            }
            fileUploadCallback?.onReceiveValue(uris)
        } else {
            fileUploadCallback?.onReceiveValue(null)
        }
        fileUploadCallback = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        // Lock status bar and navigation bar icons to light-on-dark (#0f1115)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        adTargetModeState = prefs.getString(KEY_AD_TARGET_MODE, "both") ?: "both"

        // Proactively request Microphone & Camera permissions if needed
        ensureHardwareMediaPermissions()

        // Hardware back button navigation
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (oauthPopupWebView != null) {
                    closeOauthPopup()
                    return
                }
                val wv = mainWebView
                if (wv != null && wv.canGoBack()) {
                    wv.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        val initialUrl = intent?.dataString ?: DEFAULT_URL

        setContent {
            SilentKeyTheme {
                MixedNativeAppScreen(initialUrl = initialUrl)
            }
        }
    }

    @Composable
    private fun MixedNativeAppScreen(initialUrl: String) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(SilentKeyBg)
                .systemBarsPadding()
                .imePadding()
        ) {
            // 1. Hardware-Accelerated WebView Layer
            AndroidView(
                modifier = Modifier
                    .fillMaxSize()
                    .background(SilentKeyBg),
                factory = { ctx ->
                    createConfiguredWebView(ctx).also { wv ->
                        mainWebView = wv
                        if (isNetworkAvailable()) {
                            wv.loadUrl(initialUrl)
                        } else {
                            isOfflineError = true
                            isSplashVisible = false
                        }
                    }
                }
            )

            // 2. Native Offline Connection Recovery Layer (#0f1115)
            AnimatedVisibility(
                visible = isOfflineError,
                enter = fadeIn(),
                exit = fadeOut()
            ) {
                NativeOfflineScreen(
                    onRetry = {
                        if (isNetworkAvailable()) {
                            isOfflineError = false
                            isSplashVisible = true
                            mainWebView?.reload() ?: mainWebView?.loadUrl(initialUrl)
                        } else {
                            Toast.makeText(
                                this@MainActivity,
                                "Still offline. Please check your Wi-Fi or mobile data.",
                                Toast.LENGTH_SHORT
                            ).show()
                        }
                    }
                )
            }

            // 3. Native Dark Splash Screen Layer (#0f1115 + /assets/brand/silent-key-mark-160.png)
            AnimatedVisibility(
                visible = isSplashVisible,
                enter = fadeIn(),
                exit = fadeOut()
            ) {
                NativeDarkSplashScreen()
            }

            // 4. Native Google Sign-In Popup Modal Dialog (Prevents WebView 403 & preserves opener session)
            oauthPopupWebView?.let { popupWv ->
                Dialog(
                    onDismissRequest = { closeOauthPopup() },
                    properties = DialogProperties(
                        usePlatformDefaultWidth = false,
                        dismissOnBackPress = true,
                        dismissOnClickOutside = false
                    )
                ) {
                    Surface(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(12.dp)
                            .clip(RoundedCornerShape(16.dp))
                            .border(1.dp, Color(0xFF30363D), RoundedCornerShape(16.dp)),
                        color = SilentKeyBg
                    ) {
                        Column(modifier = Modifier.fillMaxSize()) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(SilentKeySurface)
                                    .padding(horizontal = 16.dp, vertical = 12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Google Sign-In • Silent Key",
                                    color = SilentKeyText,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                                Text(
                                    text = "✕ Close",
                                    color = SilentKeyPrimary,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Medium,
                                    modifier = Modifier.clickable { closeOauthPopup() }
                                )
                            }
                            AndroidView(
                                modifier = Modifier.fillMaxSize(),
                                factory = { popupWv }
                            )
                        }
                    }
                }
            }
        }
    }

    @Composable
    private fun NativeDarkSplashScreen() {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(SilentKeyBg),
            contentAlignment = Alignment.Center
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
                modifier = Modifier.padding(32.dp)
            ) {
                Image(
                    painter = painterResource(id = R.drawable.silent_key_logo),
                    contentDescription = "Silent Key Logo",
                    modifier = Modifier
                        .size(112.dp)
                        .clip(RoundedCornerShape(24.dp))
                )
                Spacer(modifier = Modifier.height(20.dp))
                Text(
                    text = "Silent Key",
                    color = SilentKeyText,
                    fontSize = 24.sp,
                    fontWeight = FontWeight.Bold
                )
                Spacer(modifier = Modifier.height(6.dp))
                Text(
                    text = "Private SK-ID Ephemeral Messaging • v$APP_VERSION",
                    color = SilentKeyMuted,
                    fontSize = 13.sp,
                    textAlign = TextAlign.Center
                )
                Spacer(modifier = Modifier.height(28.dp))
                CircularProgressIndicator(
                    color = SilentKeyPrimary,
                    strokeWidth = 2.5.dp,
                    modifier = Modifier.size(28.dp)
                )
            }
        }
    }

    @Composable
    private fun NativeOfflineScreen(onRetry: () -> Unit) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(SilentKeyBg),
            contentAlignment = Alignment.Center
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier
                    .padding(28.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(SilentKeySurface)
                    .border(1.dp, Color(0xFF30363D), RoundedCornerShape(16.dp))
                    .padding(28.dp)
            ) {
                Image(
                    painter = painterResource(id = R.drawable.silent_key_logo),
                    contentDescription = "Silent Key",
                    modifier = Modifier.size(72.dp)
                )
                Spacer(modifier = Modifier.height(16.dp))
                Text(
                    text = "Connection Unavailable",
                    color = SilentKeyText,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold
                )
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = "Silent Key requires an active HTTPS connection to sync your encrypted SK-ID conversations.",
                    color = SilentKeyMuted,
                    fontSize = 14.sp,
                    textAlign = TextAlign.Center
                )
                Spacer(modifier = Modifier.height(20.dp))
                Button(
                    onClick = onRetry,
                    colors = ButtonDefaults.buttonColors(containerColor = SilentKeyPrimary)
                ) {
                    Text(
                        text = "Retry Connection",
                        color = SilentKeyBg,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createConfiguredWebView(context: Context): WebView {
        return WebView(context).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(android.graphics.Color.parseColor("#0F1115"))

            // Enable 1st and 3rd party cookies so Firebase Auth & Firestore persistence work seamlessly
            val cookieManager = CookieManager.getInstance()
            cookieManager.setAcceptCookie(true)
            cookieManager.setAcceptThirdPartyCookies(this, true)

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                javaScriptCanOpenWindowsAutomatically = true
                setSupportMultipleWindows(true)
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = true
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                cacheMode = WebSettings.LOAD_DEFAULT
                setSupportZoom(false)

                // Strip "; wv" and "Version/4.0" so Google OAuth never blocks with 403 disallowed_useragent,
                // while appending SilentKeyAPK/1.0.0 for standalone native detection
                val cleanChromeUa = userAgentString
                    .replace("; wv)", ")")
                    .replace(Regex("Version/\\d+\\.\\d+\\s+"), "")
                userAgentString = "$cleanChromeUa SilentKeyAPK/$APP_VERSION (Android; Standalone)"
            }

            // Register Native JavaScript Interfaces BEFORE any URL loads (available at T=0)
            val bridge = SilentKeyNativeBridge(context)
            addJavascriptInterface(bridge, "SilentKeyNative")
            addJavascriptInterface(bridge, "AndroidBridge")
            addJavascriptInterface(bridge, "Android")

            // Handle file downloads (e.g. exported keys or media)
            setDownloadListener(DownloadListener { url, _, _, _, _ ->
                try {
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                    startActivity(intent)
                } catch (_: Exception) {}
            })

            webViewClient = object : WebViewClient() {
                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    super.onPageStarted(view, url, favicon)
                    injectStandaloneAndAdControlBridge(view)
                }

                override fun onPageCommitVisible(view: WebView?, url: String?) {
                    super.onPageCommitVisible(view, url)
                    injectStandaloneAndAdControlBridge(view)
                    isSplashVisible = false
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    injectStandaloneAndAdControlBridge(view)
                    CookieManager.getInstance().flush()
                    isSplashVisible = false
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    super.onReceivedError(view, request, error)
                    if (request?.isForMainFrame == true && !isNetworkAvailable()) {
                        isOfflineError = true
                        isSplashVisible = false
                    }
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return false
                    val scheme = uri.scheme?.lowercase() ?: ""
                    val host = uri.host?.lowercase() ?: ""

                    if (scheme == "mailto" || scheme == "tel") {
                        return try {
                            startActivity(Intent(Intent.ACTION_VIEW, uri))
                            true
                        } catch (_: Exception) {
                            true
                        }
                    }

                    // Keep Silent Key domains & Firebase Google Auth flows inside our managed WebView
                    if (isInternalOrAuthHost(host)) {
                        return false
                    }

                    // External links (e.g. TwinCraft sponsor ads, external websites) open in system browser
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        true
                    } catch (_: Exception) {
                        false
                    }
                }
            }

            webChromeClient = createCustomWebChromeClient()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createCustomWebChromeClient(): WebChromeClient {
        return object : WebChromeClient() {

            // Bridge WebRTC getUserMedia({ audio: true, video: true }) to Android Hardware Permissions
            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                val resources = request.resources
                val missingPermissions = mutableListOf<String>()

                if (resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) &&
                    !hasPermission(Manifest.permission.RECORD_AUDIO)
                ) {
                    missingPermissions.add(Manifest.permission.RECORD_AUDIO)
                }
                if (resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE) &&
                    !hasPermission(Manifest.permission.CAMERA)
                ) {
                    missingPermissions.add(Manifest.permission.CAMERA)
                }

                if (missingPermissions.isEmpty()) {
                    request.grant(resources)
                } else {
                    pendingWebPermissionRequest = request
                    mediaPermissionsLauncher.launch(missingPermissions.toTypedArray())
                }
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest?) {
                if (pendingWebPermissionRequest == request) {
                    pendingWebPermissionRequest = null
                }
            }

            // Handle <input type="file"> for photo uploads & voice files
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileUploadCallback?.onReceiveValue(null)
                fileUploadCallback = filePathCallback

                val intent = try {
                    fileChooserParams?.createIntent()
                } catch (_: Exception) {
                    null
                } ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                    type = "*/*"
                    addCategory(Intent.CATEGORY_OPENABLE)
                }

                return try {
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    fileUploadCallback = null
                    false
                }
            }

            // Support Firebase signInWithPopup() via a child WebView sharing cookies & window.opener
            override fun onCreateWindow(
                view: WebView?,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message?
            ): Boolean {
                val context = view?.context ?: return false
                val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false

                val popup = WebView(context).apply {
                    layoutParams = ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                    setBackgroundColor(android.graphics.Color.parseColor("#0F1115"))

                    val cm = CookieManager.getInstance()
                    cm.setAcceptCookie(true)
                    cm.setAcceptThirdPartyCookies(this, true)

                    settings.apply {
                        javaScriptEnabled = true
                        domStorageEnabled = true
                        databaseEnabled = true
                        javaScriptCanOpenWindowsAutomatically = true
                        setSupportMultipleWindows(true)
                        mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                        val cleanChromeUa = userAgentString
                            .replace("; wv)", ")")
                            .replace(Regex("Version/\\d+\\.\\d+\\s+"), "")
                        userAgentString = cleanChromeUa
                    }

                    webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(
                            v: WebView?,
                            req: WebResourceRequest?
                        ): Boolean {
                            val u = req?.url ?: return false
                            val h = u.host?.lowercase() ?: ""
                            // If user clicked an external sponsor ad target=_blank link, open in external browser
                            if (!isInternalOrAuthHost(h)) {
                                try {
                                    startActivity(Intent(Intent.ACTION_VIEW, u))
                                } catch (_: Exception) {}
                                closeOauthPopup()
                                return true
                            }
                            return false
                        }
                    }

                    webChromeClient = object : WebChromeClient() {
                        override fun onCloseWindow(window: WebView?) {
                            closeOauthPopup()
                        }
                    }
                }

                oauthPopupWebView = popup
                transport.webView = popup
                resultMsg.sendToTarget()
                return true
            }

            override fun onCloseWindow(window: WebView?) {
                closeOauthPopup()
            }
        }
    }

    private fun closeOauthPopup() {
        oauthPopupWebView?.destroy()
        oauthPopupWebView = null
    }

    private fun isInternalOrAuthHost(host: String): Boolean {
        return host == "silent-key.in" ||
            host.endsWith(".silent-key.in") ||
            host == "silent-key.netlify.app" ||
            host.endsWith(".firebaseapp.com") ||
            host.endsWith(".web.app") ||
            host == "accounts.google.com" ||
            host.endsWith(".google.com") ||
            host.endsWith(".googleapis.com") ||
            host.endsWith(".gstatic.com")
    }

    /**
     * Injects:
     * 1. Standalone PWA + Native APK detection (`📲 Mobile Application (Android APK)`)
     * 2. Real-time Ad Target Platform Controller ("website" vs "mobile" vs "both")
     * 3. Admin Panel Target Platform selector (Website Only / Mobile APK Only / Both)
     */
    private fun injectStandaloneAndAdControlBridge(view: WebView?) {
        val currentLocalTarget = prefs.getString(KEY_AD_TARGET_MODE, "both") ?: "both"
        val script = """
            (function() {
                try {
                    // 1. Native Standalone & Placement Flags
                    window.isNativeApp = true;
                    window.isSilentKeyNative = true;
                    window.isApk = true;
                    window.SILENT_KEY_PLATFORM = 'android-apk';
                    window.SILENT_KEY_VERSION = '$APP_VERSION';
                    window.SILENT_KEY_WEB_VERSION = '$WEB_VERSION';
                    window.SILENT_KEY_AD_PLACEMENT = '$AD_PLACEMENT_LABEL';
                    window.__SILENT_KEY_NATIVE_TARGET_DEFAULT__ = '$currentLocalTarget';

                    // Shim navigator.standalone & Capacitor for universal wrapper detection
                    try {
                        Object.defineProperty(window.navigator, 'standalone', {
                            get: function() { return true; },
                            configurable: true
                        });
                    } catch (e) {}

                    if (!window.Capacitor) {
                        window.Capacitor = {
                            isNative: true,
                            isNativePlatform: function() { return true; },
                            getPlatform: function() { return 'android'; },
                            platform: 'android'
                        };
                    }

                    // Shim window.matchMedia so '(display-mode: standalone)' always matches in APK
                    if (!window.__skMatchMediaShimmed && window.matchMedia) {
                        window.__skMatchMediaShimmed = true;
                        const origMatchMedia = window.matchMedia.bind(window);
                        window.matchMedia = function(query) {
                            const q = String(query || '').toLowerCase();
                            if (q.includes('display-mode: standalone') ||
                                q.includes('display-mode:standalone') ||
                                q.includes('display-mode: fullscreen') ||
                                q.includes('display-mode: minimal-ui')) {
                                return {
                                    matches: true,
                                    media: query,
                                    onchange: null,
                                    addListener: function() {},
                                    removeListener: function() {},
                                    addEventListener: function() {},
                                    removeEventListener: function() {},
                                    dispatchEvent: function() { return false; }
                                };
                            }
                            return origMatchMedia(query);
                        };
                    }

                    if (document && document.documentElement) {
                        document.documentElement.classList.add('is-native-apk', 'is-android-standalone');
                        document.documentElement.setAttribute('data-app-platform', 'android-apk');
                        document.documentElement.setAttribute('data-ad-placement', '$AD_PLACEMENT_LABEL');
                    }

                    // 2. Advertisement Platform Targeting Enforcement Engine
                    // Evaluates whether an ad is set to "website", "mobile", or "both"
                    window.__skEvaluateAdTarget = function(targetPlatform, adEnabled) {
                        const norm = String(targetPlatform || 'both').toLowerCase().trim();
                        const isBoth = (norm === 'both' || norm.includes('both'));
                        const isWebsiteOnly = !isBoth && (
                            norm === 'website' ||
                            norm === 'web' ||
                            norm === 'website-only' ||
                            norm.includes('only website') ||
                            norm.includes('website only')
                        );
                        // Inside Android APK: allow ads if target is "mobile" or "both" (and adEnabled !== false)
                        const shouldShowOnMobileApk = (adEnabled !== false) && !isWebsiteOnly;

                        let styleEl = document.getElementById('sk-native-ad-shield');
                        if (!shouldShowOnMobileApk) {
                            try {
                                localStorage.setItem('silentkey_ads_disabled', 'true');
                                localStorage.setItem('silentkey_twincraft_ad_disabled', 'true');
                            } catch (e) {}
                            if (!styleEl && document.head) {
                                styleEl = document.createElement('style');
                                styleEl.id = 'sk-native-ad-shield';
                                styleEl.textContent = '.timed-ad-overlay, .sidebar-ad-card, .sidebar-ad-slot, [data-twincraft-ad], .twincraft-ad-slot { display: none !important; }';
                                document.head.appendChild(styleEl);
                            }
                        } else {
                            try {
                                localStorage.setItem('silentkey_ads_disabled', 'false');
                                localStorage.setItem('silentkey_twincraft_ad_disabled', 'false');
                            } catch (e) {}
                            if (styleEl && styleEl.parentNode) {
                                styleEl.parentNode.removeChild(styleEl);
                            }
                        }
                        return shouldShowOnMobileApk;
                    };

                    // Sync ad targeting from Firestore REST endpoint & native storage
                    window.__skSyncFirestoreAdControl = function() {
                        fetch('https://firestore.googleapis.com/v1/projects/silent-key-a92a9/databases/(default)/documents/advertisements/twincraft', {
                            method: 'GET',
                            cache: 'no-store'
                        })
                        .then(function(r) { return r.ok ? r.json() : null; })
                        .then(function(doc) {
                            if (!doc || !doc.fields) return;
                            const f = doc.fields;
                            const enabled = !(f.enabled && f.enabled.booleanValue === false);
                            var cr0 = '';
                            if (f.creatives && f.creatives.arrayValue && f.creatives.arrayValue.values && f.creatives.arrayValue.values[0]) {
                                cr0 = String(f.creatives.arrayValue.values[0].stringValue || '').toLowerCase();
                            }
                            var targetPlatform = (f.targetPlatform && f.targetPlatform.stringValue) ||
                                                 (f.placement && f.placement.stringValue) ||
                                                 (window.SilentKeyNative ? window.SilentKeyNative.getAdTargetMode() : 'both');
                            if (cr0.indexOf('target=website') !== -1) targetPlatform = 'website';
                            else if (cr0.indexOf('target=mobile') !== -1) targetPlatform = 'mobile';
                            window.__skCurrentAdTarget = targetPlatform;
                            window.__skEvaluateAdTarget(targetPlatform, enabled);
                        })
                        .catch(function() {});
                    };

                    if (!window.__skAdControlInitialized) {
                        window.__skAdControlInitialized = true;
                        window.__skSyncFirestoreAdControl();
                        window.addEventListener('silentkey:ad-updated', function() {
                            setTimeout(window.__skSyncFirestoreAdControl, 400);
                        });
                        setInterval(window.__skSyncFirestoreAdControl, 15000);
                    }

                    // 3. Admin Panel Enhancement: Inject Target Platform Selector (Website Only / Mobile Only / Both)
                    // if the Admin opens the Create/Edit Advertisement modal
                    if (!window.__skAdminObserverAttached && typeof MutationObserver !== 'undefined') {
                        window.__skAdminObserverAttached = true;
                        const observer = new MutationObserver(function() {
                            const modal = document.querySelector('.admin-ad-modal');
                            if (modal && !modal.querySelector('#form-ad-target-platform') && !modal.querySelector('#sk-admin-target-platform-group')) {
                                const intervalInput = modal.querySelector('#form-ad-interval');
                                const parentRow = intervalInput ? intervalInput.closest('.admin-form-row') : null;
                                if (parentRow && parentRow.parentNode) {
                                    const currentTarget = window.__skCurrentAdTarget ||
                                        (window.SilentKeyNative ? window.SilentKeyNative.getAdTargetMode() : 'both');
                                    const wrapper = document.createElement('div');
                                    wrapper.id = 'sk-admin-target-platform-group';
                                    wrapper.className = 'admin-form-group';
                                    wrapper.style.marginTop = '12px';
                                    wrapper.innerHTML = '<label for="form-ad-target-platform" style="display:block;margin-bottom:6px;font-weight:600;color:#f0f6fc;">Target Platform / Placement *</label>' +
                                        '<select id="form-ad-target-platform" style="width:100%;padding:10px 12px;border-radius:8px;background:#0f1115;border:1px solid #30363d;color:#f0f6fc;font-size:0.92rem;">' +
                                        '<option value="both">🌍 Both (Website &amp; 📲 Mobile Application APK)</option>' +
                                        '<option value="mobile">📲 Only Mobile Application (Android APK)</option>' +
                                        '<option value="website">🌐 Only Website (Desktop &amp; Mobile Web Browsers)</option>' +
                                        '</select>' +
                                        '<span class="admin-field-hint" style="display:block;margin-top:4px;font-size:0.8rem;color:#8b949e;">Controls whether this campaign displays on the Website only, inside the Android APK only, or on both platforms.</span>';
                                    parentRow.parentNode.insertBefore(wrapper, parentRow.nextSibling);

                                    const selectEl = wrapper.querySelector('#form-ad-target-platform');
                                    if (selectEl) {
                                        const norm = String(currentTarget).toLowerCase();
                                        if (norm.includes('mobile') || norm.includes('apk')) selectEl.value = 'mobile';
                                        else if (norm.includes('web')) selectEl.value = 'website';
                                        else selectEl.value = 'both';

                                        selectEl.addEventListener('change', function(e) {
                                            const val = e.target.value;
                                            window.__skCurrentAdTarget = val;
                                            if (window.SilentKeyNative && window.SilentKeyNative.setAdTargetMode) {
                                                window.SilentKeyNative.setAdTargetMode(val);
                                            }
                                            window.__skEvaluateAdTarget(val, true);
                                        });
                                    }
                                }
                            }
                        });
                        if (document.body) {
                            observer.observe(document.body, { childList: true, subtree: true });
                        } else {
                            document.addEventListener('DOMContentLoaded', function() {
                                if (document.body) observer.observe(document.body, { childList: true, subtree: true });
                            });
                        }
                    }
                } catch (err) {}
            })();
        """.trimIndent()
        view?.evaluateJavascript(script, null)
    }

    private fun hasPermission(permission: String): Boolean {
        return ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED
    }

    private fun ensureHardwareMediaPermissions() {
        val needed = mutableListOf<String>()
        if (!hasPermission(Manifest.permission.RECORD_AUDIO)) {
            needed.add(Manifest.permission.RECORD_AUDIO)
        }
        if (!hasPermission(Manifest.permission.CAMERA)) {
            needed.add(Manifest.permission.CAMERA)
        }
        if (needed.isNotEmpty()) {
            mediaPermissionsLauncher.launch(needed.toTypedArray())
        }
    }

    private fun isNetworkAvailable(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return true
        val net = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(net) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    /**
     * Native JavaScript Interface accessible via `window.SilentKeyNative`, `window.AndroidBridge`, and `window.Android`
     */
    inner class SilentKeyNativeBridge(private val context: Context) {

        @JavascriptInterface
        fun isNativeApp(): Boolean = true

        @JavascriptInterface
        fun isStandalone(): Boolean = true

        @JavascriptInterface
        fun isApk(): Boolean = true

        @JavascriptInterface
        fun getPlatform(): String = "android-apk"

        @JavascriptInterface
        fun getAdPlacement(): String = AD_PLACEMENT_LABEL

        @JavascriptInterface
        fun getPlacement(): String = AD_PLACEMENT_LABEL

        @JavascriptInterface
        fun getAppVersion(): String = APP_VERSION

        @JavascriptInterface
        fun getWebVersion(): String = WEB_VERSION

        @JavascriptInterface
        fun getAdTargetMode(): String {
            return prefs.getString(KEY_AD_TARGET_MODE, "both") ?: "both"
        }

        @JavascriptInterface
        fun setAdTargetMode(mode: String) {
            val clean = when (mode.lowercase().trim()) {
                "mobile", "apk", "only-mobile" -> "mobile"
                "website", "web", "only-website" -> "website"
                else -> "both"
            }
            prefs.edit().putString(KEY_AD_TARGET_MODE, clean).apply()
            adTargetModeState = clean
            runOnUiThread {
                val label = when (clean) {
                    "mobile" -> "📲 Only Mobile Application (Android APK)"
                    "website" -> "🌐 Only Website"
                    else -> "🌍 Both (Website & Mobile APK)"
                }
                Toast.makeText(context, "Ad Target updated: $label", Toast.LENGTH_SHORT).show()
            }
        }

        @JavascriptInterface
        fun hasMicrophonePermission(): Boolean = hasPermission(Manifest.permission.RECORD_AUDIO)

        @JavascriptInterface
        fun hasCameraPermission(): Boolean = hasPermission(Manifest.permission.CAMERA)

        @JavascriptInterface
        fun requestMediaPermissions() {
            runOnUiThread { ensureHardwareMediaPermissions() }
        }

        @JavascriptInterface
        fun showToast(message: String) {
            runOnUiThread {
                Toast.makeText(context, message, Toast.LENGTH_SHORT).show()
            }
        }
    }

    override fun onResume() {
        super.onResume()
        mainWebView?.onResume()
    }

    override fun onPause() {
        mainWebView?.onPause()
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onDestroy() {
        closeOauthPopup()
        mainWebView?.destroy()
        mainWebView = null
        super.onDestroy()
    }
}

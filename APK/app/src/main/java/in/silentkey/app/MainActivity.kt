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
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import `in`.silentkey.app.ui.theme.SilentKeyBg
import `in`.silentkey.app.ui.theme.SilentKeyMuted
import `in`.silentkey.app.ui.theme.SilentKeyPrimary
import `in`.silentkey.app.ui.theme.SilentKeySurface
import `in`.silentkey.app.ui.theme.SilentKeyText
import `in`.silentkey.app.ui.theme.SilentKeyTheme
import org.json.JSONObject

class MainActivity : ComponentActivity() {

    companion object {
        const val APP_VERSION = "1.3.4"
        const val WEB_VERSION = "8.5.4"
        const val AD_PLACEMENT_LABEL = "📲 Mobile Application (Android APK)"
        const val DEFAULT_URL = "https://silent-key.in/app.html"
        const val EXTERNAL_BROWSER_AUTH_URL = "https://silent-key.in/login?apk_auth=1"
        const val PREFS_NAME = "silent_key_native_prefs"
        const val KEY_AD_TARGET_MODE = "ad_target_mode"
    }

    private var mainWebView: WebView? = null
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private lateinit var prefs: SharedPreferences

    // Holds OAuth (idToken, accessToken) returned via silentkey://auth from the phone's Default Browser
    private var pendingBrowserOAuthTokens: Pair<String, String>? = null

    private var isSplashVisible by mutableStateOf(true)
    private var isOfflineError by mutableStateOf(false)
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

        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        adTargetModeState = prefs.getString(KEY_AD_TARGET_MODE, "both") ?: "both"

        ensureHardwareMediaPermissions()

        // Check if activity was launched or resumed via silentkey://auth?idToken=...&accessToken=...
        handleIncomingAuthIntent(intent)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val wv = mainWebView
                if (wv != null && wv.canGoBack()) {
                    wv.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        setContent {
            SilentKeyTheme {
                MixedNativeAppScreen(initialUrl = DEFAULT_URL)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingAuthIntent(intent)
    }

    /**
     * Captures the OAuth tokens returned from the phone's Default Browser via silentkey://auth?idToken=...&accessToken=...
     */
    private fun handleIncomingAuthIntent(incomingIntent: Intent?) {
        val uri = incomingIntent?.data ?: return
        if (uri.scheme?.lowercase() == "silentkey" && uri.host?.lowercase() == "auth") {
            val idToken = uri.getQueryParameter("idToken") ?: ""
            val accessToken = uri.getQueryParameter("accessToken") ?: ""
            if (idToken.isNotEmpty() || accessToken.isNotEmpty()) {
                pendingBrowserOAuthTokens = Pair(idToken, accessToken)
                Toast.makeText(this, "Signing in to Silent Key…", Toast.LENGTH_SHORT).show()
                mainWebView?.let { wv ->
                    deliverBrowserOAuthTokensToFirebase(wv, idToken, accessToken)
                }
            }
        }
    }

    /**
     * Opens the mobile device's Default External Browser (Chrome, Brave, Mi Browser, Samsung Internet, etc.)
     * where the user's Google accounts are already logged in, avoiding any password prompt.
     */
    private fun openDefaultBrowserForGoogleSignIn() {
        try {
            val authUri = Uri.parse(EXTERNAL_BROWSER_AUTH_URL)
            val browserIntent = Intent(Intent.ACTION_VIEW, authUri).apply {
                addCategory(Intent.CATEGORY_BROWSABLE)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK
            }

            // Detect the user's installed external browser package so it always opens in the browser
            val probeIntent = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com"))
            val resolveList = packageManager.queryIntentActivities(probeIntent, PackageManager.MATCH_ALL)
            val preferredBrowsers = listOf(
                "com.android.chrome",
                "com.brave.browser",
                "com.mi.globalbrowser",
                "com.sec.android.app.sbrowser",
                "org.mozilla.firefox",
                "com.microsoft.emmx",
                "com.opera.browser"
            )

            var chosenPackage: String? = null
            for (pkg in preferredBrowsers) {
                if (resolveList.any { it.activityInfo?.packageName == pkg }) {
                    chosenPackage = pkg
                    break
                }
            }
            if (chosenPackage == null) {
                chosenPackage = resolveList.firstOrNull {
                    val pkg = it.activityInfo?.packageName ?: ""
                    pkg.isNotEmpty() && pkg != packageName
                }?.activityInfo?.packageName
            }

            if (chosenPackage != null) {
                browserIntent.setPackage(chosenPackage)
            }

            startActivity(browserIntent)
        } catch (e: Exception) {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(EXTERNAL_BROWSER_AUTH_URL)))
            } catch (_: Exception) {
                Toast.makeText(this, "Could not open default browser.", Toast.LENGTH_SHORT).show()
            }
        }
    }

    /**
     * Signs into Firebase inside the APK's WebView using the (idToken, accessToken) returned from the Default Browser.
     */
    private fun deliverBrowserOAuthTokensToFirebase(view: WebView?, idToken: String, accessToken: String) {
        val safeIdToken = JSONObject.quote(idToken)
        val safeAccessToken = JSONObject.quote(accessToken)
        val js = """
            (async function() {
                try {
                    const btn = document.querySelector("button.auth-submit");
                    if (btn) {
                        btn.disabled = true;
                        btn.textContent = "Opening your chats…";
                    }
                    const authMod = await import("https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js");
                    const auth = authMod.getAuth();
                    const idTok = $safeIdToken || null;
                    const accTok = $safeAccessToken || null;
                    const cred = authMod.GoogleAuthProvider.credential(idTok, accTok);
                    const res = await authMod.signInWithCredential(auth, cred);
                    if (res && res.user && window.SilentKeyNative) {
                        window.SilentKeyNative.clearPendingAuthTokens();
                    }
                    setTimeout(function() {
                        if (window.location.pathname === "/login" || window.location.pathname === "/app.html") {
                            window.location.href = "/chat";
                        }
                    }, 1200);
                } catch (err) {
                    console.error("Browser token sign-in error:", err);
                    const btn = document.querySelector("button.auth-submit");
                    if (btn) {
                        btn.disabled = false;
                        btn.textContent = "Continue with Google";
                    }
                }
            })();
        """.trimIndent()
        view?.evaluateJavascript(js, null)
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

            AnimatedVisibility(
                visible = isSplashVisible,
                enter = fadeIn(),
                exit = fadeOut()
            ) {
                NativeDarkSplashScreen()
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

            val cookieManager = CookieManager.getInstance()
            cookieManager.setAcceptCookie(true)
            cookieManager.setAcceptThirdPartyCookies(this, true)

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = true
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                cacheMode = WebSettings.LOAD_DEFAULT
                setSupportZoom(false)

                val cleanChromeUa = userAgentString
                    .replace("; wv)", ")")
                    .replace(Regex("Version/\\d+\\.\\d+\\s+"), "")
                userAgentString = "$cleanChromeUa SilentKeyAPK/$APP_VERSION (Android; Standalone)"
            }

            val bridge = SilentKeyNativeBridge(context)
            addJavascriptInterface(bridge, "SilentKeyNative")
            addJavascriptInterface(bridge, "AndroidBridge")
            addJavascriptInterface(bridge, "Android")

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

                    // If we returned from the Default Browser with OAuth tokens, sign in immediately
                    pendingBrowserOAuthTokens?.let { (idTok, accTok) ->
                        deliverBrowserOAuthTokensToFirebase(view, idTok, accTok)
                    }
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

                    if (scheme == "silentkey" && host == "auth") {
                        handleIncomingAuthIntent(Intent(Intent.ACTION_VIEW, uri))
                        return true
                    }

                    if (scheme == "mailto" || scheme == "tel") {
                        return try {
                            startActivity(Intent(Intent.ACTION_VIEW, uri))
                            true
                        } catch (_: Exception) {
                            true
                        }
                    }

                    // Route any direct accounts.google.com navigation to the phone's Default Browser
                    if (host == "accounts.google.com") {
                        openDefaultBrowserForGoogleSignIn()
                        return true
                    }

                    if (host == "silent-key.in" || host.endsWith(".silent-key.in") || host == "silent-key.netlify.app") {
                        return false
                    }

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
        }
    }

    private fun injectStandaloneAndAdControlBridge(view: WebView?) {
        val currentLocalTarget = prefs.getString(KEY_AD_TARGET_MODE, "both") ?: "both"
        val script = """
            (function() {
                try {
                    window.isNativeApp = true;
                    window.isSilentKeyNative = true;
                    window.isApk = true;
                    window.SILENT_KEY_PLATFORM = 'android-apk';
                    window.SILENT_KEY_VERSION = '$APP_VERSION';
                    window.SILENT_KEY_WEB_VERSION = '$WEB_VERSION';
                    window.SILENT_KEY_AD_PLACEMENT = '$AD_PLACEMENT_LABEL';
                    window.__SILENT_KEY_NATIVE_TARGET_DEFAULT__ = '$currentLocalTarget';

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

                    // Intercept "Continue with Google" (.auth-submit) inside APK to open the phone's Default Browser
                    if (!window.__skGoogleAuthInterceptorAttached) {
                        window.__skGoogleAuthInterceptorAttached = true;
                        document.addEventListener('click', function(e) {
                            const btn = e.target && e.target.closest ? e.target.closest('button.auth-submit') : null;
                            if (btn && window.SilentKeyNative && typeof window.SilentKeyNative.signInWithDeviceGoogleAccount === 'function') {
                                e.preventDefault();
                                e.stopPropagation();
                                btn.textContent = 'Continuing in Browser…';
                                setTimeout(function() {
                                    if (btn) {
                                        btn.disabled = false;
                                        btn.textContent = 'Continue with Google';
                                    }
                                }, 4000);
                                window.SilentKeyNative.signInWithDeviceGoogleAccount();
                            }
                        }, true);
                    }

                    // Advertisement Platform Targeting Enforcement Engine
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
                                styleEl.textContent = '.timed-ad-overlay, .sidebar-ad-card, .sidebar-ad-slot, .sidebar-ad-container, .sk-live-ad-sidebar-card, .sk-live-ad-banner-card, [data-twincraft-ad], .twincraft-ad-slot { display: none !important; }';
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
        fun signInWithDeviceGoogleAccount() {
            runOnUiThread {
                openDefaultBrowserForGoogleSignIn()
            }
        }

        @JavascriptInterface
        fun openDefaultBrowserLogin() {
            runOnUiThread {
                openDefaultBrowserForGoogleSignIn()
            }
        }

        @JavascriptInterface
        fun clearPendingAuthTokens() {
            pendingBrowserOAuthTokens = null
        }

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
        pendingBrowserOAuthTokens?.let { (idTok, accTok) ->
            mainWebView?.let { wv ->
                deliverBrowserOAuthTokensToFirebase(wv, idTok, accTok)
            }
        }
    }

    override fun onPause() {
        mainWebView?.onPause()
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onDestroy() {
        mainWebView?.destroy()
        mainWebView = null
        super.onDestroy()
    }
}

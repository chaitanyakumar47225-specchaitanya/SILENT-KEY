package app.silentkey.`in`

import android.app.Dialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Message
import android.util.Log
import android.view.ViewGroup
import android.webkit.WebResourceResponse
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.io.ByteArrayInputStream

class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private var authPopup: WebView? = null
    private var authPopupDialog: Dialog? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (isDebugBuild()) WebView.setWebContentsDebuggingEnabled(true)
        WindowCompat.setDecorFitsSystemWindows(window, true)
        window.statusBarColor = android.graphics.Color.rgb(15, 17, 21)
        window.navigationBarColor = android.graphics.Color.rgb(15, 17, 21)
        WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightStatusBars = false
        WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightNavigationBars = false

        webView = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(android.graphics.Color.rgb(15, 17, 21))
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                loadsImagesAutomatically = true
                javaScriptCanOpenWindowsAutomatically = true
                setSupportMultipleWindows(true)
                cacheMode = WebSettings.LOAD_DEFAULT
                mediaPlaybackRequiresUserGesture = true
                userAgentString = WebSettings.getDefaultUserAgent(this@MainActivity)
            }
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
            webViewClient = SilentKeyWebViewClient()
            webChromeClient = SilentKeyChromeClient()
        }
        setContentView(FrameLayout(this).apply { addView(webView) })

        if (savedInstanceState == null) {
            webView.loadUrl(HOME_URL)
        } else {
            webView.restoreState(savedInstanceState)
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (authPopupDialog?.isShowing == true) {
                    closeAuthPopup()
                } else if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })
    }

    override fun onSaveInstanceState(outState: Bundle) {
        webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) webView.onResume()
    }

    override fun onPause() {
        if (::webView.isInitialized) webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        closeAuthPopup()
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.destroy()
        }
        super.onDestroy()
    }

    private inner class SilentKeyChromeClient : WebChromeClient() {
        override fun onConsoleMessage(consoleMessage: android.webkit.ConsoleMessage): Boolean {
            if (isDebugBuild()) {
                Log.d(
                    "SilentKeyWeb",
                    "JS ${consoleMessage.messageLevel()}: ${consoleMessage.message()} " +
                        "(${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})"
                )
            }
            return true
        }

        override fun onCreateWindow(
            view: WebView,
            isDialog: Boolean,
            isUserGesture: Boolean,
            resultMsg: Message
        ): Boolean {
            closeAuthPopup()

            val popup = WebView(this@MainActivity).apply {
                setBackgroundColor(android.graphics.Color.rgb(15, 17, 21))
                settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    javaScriptCanOpenWindowsAutomatically = true
                    setSupportMultipleWindows(false)
                    mediaPlaybackRequiresUserGesture = true
                }
                CookieManager.getInstance().setAcceptCookie(true)
                CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(
                        view: WebView,
                        request: WebResourceRequest
                    ): Boolean {
                        val scheme = request.url.scheme?.lowercase()
                        return scheme != "http" && scheme != "https"
                    }
                }
                webChromeClient = object : WebChromeClient() {
                    override fun onCloseWindow(window: WebView) {
                        if (window === authPopup) closeAuthPopup()
                    }
                }
            }
            val dialog = Dialog(this@MainActivity)
            dialog.setContentView(popup)
            dialog.setOnDismissListener {
                if (authPopup === popup) {
                    authPopup = null
                    authPopupDialog = null
                    popup.stopLoading()
                    popup.destroy()
                }
            }

            authPopup = popup
            authPopupDialog = dialog
            dialog.show()
            dialog.window?.setLayout(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )

            val transport = resultMsg.obj as? WebView.WebViewTransport ?: run {
                closeAuthPopup()
                return false
            }
            transport.webView = popup
            resultMsg.sendToTarget()
            return true
        }
    }

    private fun closeAuthPopup() {
        val popup = authPopup ?: return
        val dialog = authPopupDialog
        if (dialog?.isShowing == true) {
            dialog.dismiss()
        } else {
            authPopup = null
            authPopupDialog = null
            popup.stopLoading()
            popup.destroy()
        }
    }

    private fun isDebugBuild(): Boolean =
        applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE != 0

    private inner class SilentKeyWebViewClient : WebViewClient() {
        override fun shouldInterceptRequest(
            view: WebView,
            request: WebResourceRequest
        ): WebResourceResponse? {
            if (request.url.host == "silent-key.in" &&
                request.url.path == "/app/components/forcedadoverlay.js"
            ) {
                val module = "export default function ForcedAdOverlay() { return null; }"
                if (isDebugBuild()) Log.w("SilentKeyWeb", "Using local fallback for missing ForcedAdOverlay module")
                return WebResourceResponse(
                    "text/javascript",
                    "UTF-8",
                    ByteArrayInputStream(module.toByteArray(Charsets.UTF_8))
                )
            }
            return super.shouldInterceptRequest(view, request)
        }

        override fun onPageFinished(view: WebView, url: String) {
            if (isDebugBuild()) {
                view.evaluateJavascript(
                    "JSON.stringify({ready:document.readyState,title:document.title,url:location.href," +
                        "root:document.getElementById('root')?.innerHTML?.slice(0,400)," +
                        "body:document.body?.innerText?.slice(0,200)})"
                ) { result -> Log.d("SilentKeyWeb", "Page state: $result") }
            }
        }

        override fun onReceivedError(
            view: WebView,
            request: WebResourceRequest,
            error: android.webkit.WebResourceError
        ) {
            if (isDebugBuild() && request.isForMainFrame) {
                Log.e("SilentKeyWeb", "Main frame load failed: ${request.url}: ${error.description}")
            }
        }

        override fun onReceivedHttpError(
            view: WebView,
            request: WebResourceRequest,
            errorResponse: android.webkit.WebResourceResponse
        ) {
            if (isDebugBuild() && (request.isForMainFrame || errorResponse.statusCode >= 400)) {
                Log.e("SilentKeyWeb", "HTTP ${errorResponse.statusCode}: ${request.url}")
            }
        }

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val uri = request.url
            val scheme = uri.scheme?.lowercase()
            if (scheme != "http" && scheme != "https") {
                return openExternal(uri)
            }
            val host = uri.host?.lowercase().orEmpty()
            if (isSilentKeyHost(host) || isAuthHost(host)) return false
            return openExternal(uri)
        }

        private fun isSilentKeyHost(host: String) = host == "silent-key.in" || host.endsWith(".silent-key.in")
        private fun isAuthHost(host: String) = host == "silent-key-a92a9.firebaseapp.com" ||
            host == "accounts.google.com" || host.endsWith(".google.com") ||
            host.endsWith(".googleapis.com") || host.endsWith(".gstatic.com")

        private fun openExternal(uri: Uri): Boolean {
            return try {
                startActivity(Intent(Intent.ACTION_VIEW, uri))
                true
            } catch (_: ActivityNotFoundException) {
                false
            }
        }
    }

    companion object {
        private const val HOME_URL = "https://silent-key.in/"
    }
}


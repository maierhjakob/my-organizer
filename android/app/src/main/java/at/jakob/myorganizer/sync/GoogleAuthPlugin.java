package at.jakob.myorganizer.sync;

import android.app.PendingIntent;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationClient;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import java.util.Arrays;

/**
 * Access token for Google Drive sync (drive.appdata for the private sync, drive.file for shared
 * lists in normal Drive folders), via Google Play services'
 * AuthorizationClient. Needs an OAuth client of type "Android" for this package + signing SHA-1
 * in the Google Cloud project; no client id in the app. See src/sync/googleAuth.ts.
 */
@CapacitorPlugin(name = "GoogleAuth")
public class GoogleAuthPlugin extends Plugin {

    private static final String DRIVE_APPDATA = "https://www.googleapis.com/auth/drive.appdata";
    private static final String DRIVE_FILE = "https://www.googleapis.com/auth/drive.file";

    private ActivityResultLauncher<IntentSenderRequest> consentLauncher;
    private PluginCall pendingCall;

    @Override
    public void load() {
        // Must be registered while the activity is being created.
        consentLauncher = getActivity()
            .registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), result -> {
                PluginCall call = pendingCall;
                pendingCall = null;
                if (call == null) return;
                try {
                    AuthorizationResult auth = client().getAuthorizationResultFromIntent(result.getData());
                    resolveToken(call, auth);
                } catch (ApiException e) {
                    rejectApi(call, e);
                }
            });
    }

    private AuthorizationClient client() {
        return Identity.getAuthorizationClient(getActivity());
    }

    /**
     * authorize({ interactive, invalidToken? }) → { accessToken }.
     * Not interactive: rejects with AUTH_REQUIRED instead of showing the consent screen.
     */
    @PluginMethod
    public void authorize(PluginCall call) {
        boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", false));
        String invalidToken = call.getString("invalidToken");
        if (invalidToken != null) {
            // Drop the cached (expired/revoked) token, so authorize() fetches a fresh one.
            client()
                .clearToken(ClearTokenRequest.builder().setToken(invalidToken).build())
                .addOnCompleteListener(task -> requestToken(call, interactive));
        } else {
            requestToken(call, interactive);
        }
    }

    private void requestToken(PluginCall call, boolean interactive) {
        AuthorizationRequest request = AuthorizationRequest.builder()
            .setRequestedScopes(Arrays.asList(new Scope(DRIVE_APPDATA), new Scope(DRIVE_FILE)))
            .build();
        client()
            .authorize(request)
            .addOnSuccessListener(result -> {
                if (!result.hasResolution()) {
                    resolveToken(call, result);
                    return;
                }
                PendingIntent consent = result.getPendingIntent();
                if (!interactive || consent == null) {
                    call.reject("Google sign-in required", "AUTH_REQUIRED");
                    return;
                }
                if (pendingCall != null) pendingCall.reject("Superseded", "AUTH_CANCELLED");
                pendingCall = call;
                consentLauncher.launch(new IntentSenderRequest.Builder(consent.getIntentSender()).build());
            })
            .addOnFailureListener(e -> {
                if (e instanceof ApiException) rejectApi(call, (ApiException) e);
                else call.reject("Google authorization failed: " + e.getMessage(), "AUTH_FAILED", e);
            });
    }

    /** CANCELED = the user closed the dialog; anything else is a real error. */
    private void rejectApi(PluginCall call, ApiException e) {
        int status = e.getStatusCode();
        if (status == CommonStatusCodes.CANCELED) {
            call.reject("Google sign-in was cancelled", "AUTH_CANCELLED", e);
            return;
        }
        JSObject data = new JSObject();
        data.put("statusCode", status);
        String message = "Google sign-in failed: " + CommonStatusCodes.getStatusCodeString(status) + " (" + status + ")";
        // No OAuth client for this package + signing SHA-1 in Google Cloud: DEVELOPER_ERROR (10), or
        // INTERNAL_ERROR (8) with status UNREGISTERED_ON_API_CONSOLE.
        String detail = String.valueOf(e.getMessage());
        boolean notConfigured = status == CommonStatusCodes.DEVELOPER_ERROR || detail.contains("UNREGISTERED_ON_API_CONSOLE");
        call.reject(message, notConfigured ? "AUTH_NOT_CONFIGURED" : "AUTH_FAILED", e, data);
    }

    private void resolveToken(PluginCall call, AuthorizationResult auth) {
        String token = auth.getAccessToken();
        if (token == null) {
            call.reject("No access token", "AUTH_REQUIRED");
            return;
        }
        JSObject out = new JSObject();
        out.put("accessToken", token);
        call.resolve(out);
    }

    /** signOut({ token? }): forgets the cached token on this device. */
    @PluginMethod
    public void signOut(PluginCall call) {
        String token = call.getString("token");
        if (token == null) {
            call.resolve();
            return;
        }
        client()
            .clearToken(ClearTokenRequest.builder().setToken(token).build())
            .addOnCompleteListener(task -> call.resolve());
    }
}

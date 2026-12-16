import type { ConfigContext, ExpoConfig } from "expo/config";
import { withMainActivity } from "expo/config-plugins";

const CLASS_START = "class MainActivity : ReactActivity() {";
const ON_CREATE = "super.onCreate(null)";

// Android restores a killed activity with the intent of its first launch and then delivers the new one.
// expo-notifications reports the old tap again, and Expo drops the new one while expo-updates is loading the app.
const FORWARD_NEW_TAP = `
  override fun onNewIntent(intent: android.content.Intent) {
    super.onNewIntent(intent)
    val extras = intent.extras ?: return
    val appLoading = (application as com.facebook.react.ReactApplication).reactHost?.currentReactContext == null
    if (appLoading && extras.containsKey("google.message_id")) {
      expo.modules.notifications.notifications.NotificationManager.onNotificationResponseFromExtras(extras)
    }
  }
`;
const DROP_OLD_TAP = "if (savedInstanceState != null) intent.replaceExtras(Bundle())";

function withLatestNotificationTap(config: ExpoConfig) {
  return withMainActivity(config, ({ modResults, ...rest }) => {
    for (const anchor of [CLASS_START, ON_CREATE]) {
      if (!modResults.contents.includes(anchor)) throw new Error(`MainActivity no longer contains "${anchor}"`);
    }
    const contents = modResults.contents
      .replace(CLASS_START, `${CLASS_START}${FORWARD_NEW_TAP}`)
      .replace(ON_CREATE, `${DROP_OLD_TAP}\n    ${ON_CREATE}`);
    return { ...rest, modResults: { ...modResults, contents } };
  });
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const { name, slug } = config;
  if (!name || !slug) throw new Error("app.json must set expo.name and expo.slug");
  return withLatestNotificationTap({
    ...config,
    name,
    slug,
    android: {
      ...config.android,
      config: { ...config.android?.config, googleMaps: { apiKey: process.env.GOOGLE_MAPS_API_KEY } },
    },
  });
};

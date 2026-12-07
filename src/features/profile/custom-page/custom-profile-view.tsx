import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { Platform, StyleSheet } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { to } from '../../navigation/links';
import { linkTarget } from './render-page';

/** Shows a profile's own design. JavaScript is off; taps on links are routed by the app, never loaded in place. */
export function CustomProfileView({ html, origin, background }: { html: string; origin: string; background: string }) {
  const onRequest = (req: WebViewNavigation & { isTopFrame?: boolean }) => {
    // The document itself and the owner's sandboxed HTML elements (srcdoc frames).
    if (req.url.startsWith('about:') || req.url.startsWith('data:')) return true;
    if (req.isTopFrame === false) return false;
    // Only a tap may leave the page; never a refresh or redirect the markup set up. (iOS reports this;
    // on Android the stripped markup and disabled JavaScript leave nothing else that can navigate.)
    if (Platform.OS === 'ios' && req.navigationType !== 'click') return false;
    const target = linkTarget(req.url, origin);
    if (target.kind === 'app') router.push(to(target.path));
    else if (target.kind === 'external') void Linking.openURL(target.url);
    return false;
  };
  return (
    <WebView
      source={{ html }}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={onRequest}
      javaScriptEnabled={false}
      incognito
      setSupportMultipleWindows={false}
      allowsLinkPreview={false}
      mediaPlaybackRequiresUserAction
      style={[styles.web, { backgroundColor: background }]}
    />
  );
}

const styles = StyleSheet.create({ web: { flex: 1 } });

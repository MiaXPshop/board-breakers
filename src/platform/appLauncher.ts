import { registerPlugin } from '@capacitor/core';
import { isNativeApp } from './device';

export const ALLNOTE_PACKAGE_NAME = 'com.allnote.app';

export interface AppLaunchResult {
  launched: boolean;
  reason?: 'not_found' | 'web_unsupported' | 'launch_failed' | 'context_unavailable';
}

export interface AppLauncherNativePlugin {
  isAppInstalled(options: { packageName: string }): Promise<{ installed: boolean }>;
  launchApp(options: { packageName: string }): Promise<AppLaunchResult>;
}

const NativeAppLauncher = registerPlugin<AppLauncherNativePlugin>('AppLauncher');

export interface LaunchExternalAppDeps {
  isNative?: boolean;
  nativePlugin?: Pick<AppLauncherNativePlugin, 'launchApp'>;
}

/**
 * Attempts to launch an installed Android application by package name via our local
 * Capacitor 8 AppLauncherPlugin. On Web or if the package is missing, returns a clean
 * non-throwing result (`launched: false`).
 */
export async function launchExternalApp(
  packageName: string,
  deps?: LaunchExternalAppDeps
): Promise<AppLaunchResult> {
  const native = deps?.isNative ?? isNativeApp();
  if (!native) {
    return { launched: false, reason: 'web_unsupported' };
  }

  const plugin = deps?.nativePlugin ?? NativeAppLauncher;
  try {
    const res = await plugin.launchApp({ packageName });
    if (res && typeof res.launched === 'boolean') {
      return res;
    }
    return { launched: false, reason: 'not_found' };
  } catch {
    return { launched: false, reason: 'launch_failed' };
  }
}

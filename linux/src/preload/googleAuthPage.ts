/**
 * Sandboxed preload for Google's sign-in pages.
 *
 * The main process rewrites the User-Agent *header* for requests to
 * accounts.google.com (see `src/browser/googleSignIn.ts`), but the page's own
 * JavaScript still reads the native Electron User-Agent from
 * `navigator.userAgent`. Google cross-checks that value against the header and
 * falls back to its reduced "lite" sign-in flow otherwise.
 *
 * This script runs only in frames matching `https://accounts.google.com/*` and
 * aligns `navigator.userAgent` / `navigator.appVersion` with the same
 * Chrome-shaped identity. Every other site keeps the untouched Electron
 * identity.
 */
import { contextBridge } from "electron";
import { googleSignInUserAgent, isGoogleSignInUrl } from "../browser/googleSignIn";

/**
 * Runs in the page's main world. It is serialized, so it must not reference
 * anything outside its own body.
 */
function installGoogleSignInIdentity(userAgent: string): void {
  const scope: object = typeof Navigator === "function" && Navigator.prototype
    ? Navigator.prototype
    : navigator;
  const values: Record<string, string> = {
    userAgent,
    appVersion: userAgent.replace(/^Mozilla\//, "")
  };
  for (const name of ["userAgent", "appVersion"]) {
    const descriptor = Object.getOwnPropertyDescriptor(scope, name);
    Object.defineProperty(scope, name, {
      configurable: true,
      enumerable: descriptor ? descriptor.enumerable : true,
      get: () => values[name]
    });
  }
}

if (isGoogleSignInUrl(location.href)) {
  const userAgent = googleSignInUserAgent(navigator.userAgent);
  if (userAgent) {
    contextBridge.executeInMainWorld({
      func: installGoogleSignInIdentity,
      args: [userAgent]
    });
  }
}

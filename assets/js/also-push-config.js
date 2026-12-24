// ALSO Project Assistant: settings for notifications when the app is closed (docs/PUSH_NOTIFICATIONS_SETUP.md).
// Both values are pasted here by the owner. While either is empty, the app works exactly as before:
// notifications show only while ALSO is open.
export const PUSH_CONFIG = {
  // Firebase console > Project settings > Cloud Messaging > Web Push certificates > Key pair (the public key; it is public by design).
  vapidKey: "BBKhKjVngKCDUUv2y-cKjcT3HazGsSinT77_wO8ZHZWowYhBuRa08jj6rLXtjM7tv4PuaY6mRpDJNsGXvRaEIhY",
  // Apps Script > Deploy > Manage deployments > Web app URL (ends in /exec).
  senderUrl: "https://script.google.com/macros/s/AKfycby_ZeBaQs_siOkkXH0gD8H4NH7Ww0iE6G3wKLkcB9ioOtcUJqycpDoUVegD0m-q0oW9/exec"
};

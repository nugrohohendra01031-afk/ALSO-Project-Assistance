// ALSO Project Assistant: settings for notifications when the app is closed (docs/PUSH_NOTIFICATIONS_SETUP.md).
// Both values are pasted here by the owner. While either is empty, the app works exactly as before:
// notifications show only while ALSO is open.
export const PUSH_CONFIG = {
  // Firebase console > Project settings > Cloud Messaging > Web Push certificates > Key pair (the public key; it is public by design).
  vapidKey: "",
  // Apps Script > Deploy > Manage deployments > Web app URL (ends in /exec).
  senderUrl: ""
};

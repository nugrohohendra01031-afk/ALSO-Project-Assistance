// Google Drive settings for ALSO Project Assistant (ADR-0002, docs/GOOGLE_DRIVE_SETUP.md).
// These values are public by design: Google only accepts them from ALSO's own web addresses,
// set in Google Cloud for project "also-project-assistance".

// OAuth client (Google Cloud → Google Auth Platform → Clients → "Web client (auto created by Google Service)").
export const GOOGLE_CLIENT_ID = "553775068834-0jf4pv1mqee3th7ubpp6dtiom08fh22c.apps.googleusercontent.com";

// Project number, needed by Google's file picker.
export const GOOGLE_APP_ID = "553775068834";

// Google Picker API key ("ALSO Picker key", restricted to ALSO's web address and the Picker API).
// Paste the key between the two quotes. While it is empty, ALSO still creates and shares project
// folders, but picking files from the folder shows a plain "not switched on yet" message.
export const PICKER_API_KEY = "AIzaSyBib-2jh_8aU0M3rz_AuJqcnqO7-JN_d-s";

// Google's picker shows an "Upload" tab that saves a file from this device straight into the project folder
// (owner's choice: files from a phone, tablet or laptop go into the project folder, never stay only on the device).
// Uploaded files land in the project folder, so the folder check still applies. Set to false to hide the tab.
export const PICKER_UPLOAD_INTO_FOLDER = true;

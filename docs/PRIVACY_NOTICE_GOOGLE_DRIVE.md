# ALSO Project Assistance — Privacy Notice (Google Drive)

## Data accessed

When a user enables the private **My Google Drive** panel, ALSO requests the restricted Google OAuth scope `drive.metadata.readonly` to list that signed-in user's file and folder metadata: names, hierarchy, MIME type, size and modified time. The separate `drive.file` scope supports project files and files explicitly selected by the user.

## Processing and storage boundary

Personal Drive metadata is requested by the browser using the signed-in user's Google access token. It is used to render the user's private Drive browser. It must remain in that browser session and must not be sent to ALSO backend services, stored in Firestore/project records, indexed, logged, or made available to another project member or ALSO personnel.

The metadata-only scope does not authorize access to file content. ALSO must not download, preview, export, copy or inspect personal file contents while the user browses their Drive.

## Explicit submission

If the user deliberately selects and submits one document, that specific document may be processed by the project document workflow under the separate file-specific permission and the project's access rules. This action does not expose the user's other personal files or folders.

## Access and revocation

The user controls their Google account and may disconnect the Drive connection in ALSO or revoke the app's access in Google Account security settings. ALSO does not receive the user's Google password.

## Important rollout condition

The `drive.metadata.readonly` scope is classified by Google as restricted. The production app must not request it from general users until the required Google restricted-scope verification and any applicable security assessment are completed. The live Privacy Policy must be published at the domain configured in Google's OAuth consent screen before public rollout.

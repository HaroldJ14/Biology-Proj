# Biology-Proj Online Accounts — Firebase Setup

The account screen uses Firebase Authentication for email/password credentials and Cloud Firestore for public usernames.

## 1. Create the Firebase project

Ask a parent or guardian to help create and manage the cloud project and review the provider's terms and privacy settings.

In the Firebase Console:
1. Create a Firebase project for Biology-Proj.
2. Add a Web app to the project and copy its Firebase web configuration.
3. Under Authentication, enable the **Email/Password** sign-in provider.
4. Under Authentication settings, add `haroldj14.github.io` to the authorized domains.
5. Create a Cloud Firestore database.

Firebase's no-cost Starter Tier can include Firebase Authentication and Firestore without requiring a payment method, subject to eligibility and usage limits. Check the current Firebase/Google terms and quotas before inviting other players.

## 2. Publish the database security rules

Open Firestore Database → Rules, replace the starter rules with the contents of the repository's `firestore.rules`, and click **Publish**.

These rules:
- Allow public reads of individual username/profile documents.
- Do not allow public listing of all users.
- Require a signed-in user to claim their own username and profile together in one transaction.
- Prevent users from changing or deleting someone else's profile or username claim.
- Never store email addresses or passwords in Firestore.

## 3. Connect the web app

Open `code/main/firebase-config.js` and copy the values from Firebase Console → Project settings → Your apps into:
- `apiKey`
- `authDomain`
- `projectId`
- `appId`

These are Firebase web-app configuration values. Do not paste a service-account private key, Admin SDK credential, or other server secret into this public file.

## 4. Test

Open the Biology-Proj website, choose Online Ecosystems, and create a test account. Usernames are 3–20 lowercase letters, numbers, or underscores. Passwords must be at least 8 characters. Firebase sends a verification email after registration and provides password-reset emails from the sign-in screen.

Account sign-in is only the first online feature. Creating/joining worlds and live multiplayer still need their own server-side world logic and access rules.

## Important

Do not use real passwords in code, GitHub issues, screenshots, or chat messages. Do not share account credentials. The Firebase web config is visible to visitors by design; database security comes from the published Firestore rules and Firebase Authentication, not from hiding the config.

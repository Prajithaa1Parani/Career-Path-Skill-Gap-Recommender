# Turning on Google login and saved history (Firebase)

Everything is done in one website: https://console.firebase.google.com
Sign in with your Google account. It takes about 5 minutes and is free (Spark plan, no card).

1. **Create a project**: Create a project, name it `careerlens`, turn Google Analytics **off**, then Create.
2. **Turn on Google login**: Build → Authentication → Get started → **Google** → Enable → choose your email → Save.
   Then the **Settings** tab → Authorized domains → Add domain → `careerlens-seven.vercel.app`.
3. **Create the database**: Build → Firestore Database → Create database → **Production mode** → Create.
   Then the **Rules** tab → replace everything with the contents of [`firestore.rules`](../firestore.rules) → Publish.
4. **Get the config**: click the ⚙️ gear → Project settings → scroll to "Your apps" → the **</>** (Web) icon → name `careerlens` → Register app.
   Copy the `firebaseConfig = { ... }` block it shows and send it to Claude (or paste the values into `frontend/src/firebase.js`). These values are public, so they are safe to share.

Then redeploy. The **Sign in with Google** button appears at the top right.

## What gets saved (Firestore database)

```
users/{uid}/analyses/{id}              each analysis: skills, matched roles, gaps, date
users/{uid}/analyses/{id}/messages/*   AI Career Advisor questions and answers
users/{uid}/analyses/{id}/resume/{n}   the uploaded resume PDF, stored in pieces
```

- **Login:** Firebase Authentication with Google
- **Database:** Cloud Firestore (NoSQL document database)
- **Security:** Firestore rules let each user read and write only their own `users/{uid}` folder

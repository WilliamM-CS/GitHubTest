# Workout Builder

A phone workout app for two training partners: a simple program (Full body or Push Pull Legs) with photos of every exercise, warm-ups, stretches, cardio that builds up, weight suggestions, and partner sync.

Live at: https://williamm-cs.github.io/GitHubTest/ (after GitHub Pages is turned on for the `workout-app` branch)

## Turn on partner sync (one time)
1. Create a free Firebase project at console.firebase.google.com (Analytics can be off).
2. Build > Firestore Database > Create database (production mode, any US location).
3. Firestore > Rules: replace everything with the contents of `firestore.rules`, then Publish.
4. Project settings > General > Your apps > Web (</>) > register an app > copy the `firebaseConfig` values into `firebase-config.js`.

Until step 4 is done, the app still works and saves to each phone only.

Exercise photos and instructions: public-domain Free Exercise DB (github.com/yuhonas/free-exercise-db).


## Credits

- Exercise photos and instructions: Free Exercise DB (public domain).
- Muscle map shapes: [Body Muscles](https://github.com/vulovix/body-muscles), Copyright 2024 Ivan Vulović, Apache License 2.0. Recoloured and adapted (women's variant).

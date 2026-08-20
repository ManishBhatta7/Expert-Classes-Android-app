# Expert Classes Rourkela - Agent Rules

## Project Identity
- **App Name**: Expert Classes Rourkela
- **Package**: `com.expertclasses.rourkela`
- **Tagline**: "Learn Today. Lead Tomorrow"
- **Brand Colors**: Deep Blue (#1A3C6E), Orange (#F58220)

## Tech Stack
- **Language**: Kotlin
- **UI**: Jetpack Compose + Material 3
- **Backend**: Firebase (Auth, Firestore, FCM) + Google Drive / Apps Script (File Storage)
- **Admin Panel**: Vanilla HTML/CSS/JS + Firebase JS SDK
- **Min SDK**: 24 (Android 7.0)
- **Target SDK**: 35

## Architecture Rules
- Use MVVM pattern (ViewModel + StateFlow)
- Keep data models in `data/model/`
- Keep repositories in `data/repository/`
- Keep ViewModels co-located with their screens in `ui/`
- Use `callbackFlow` for Firestore realtime listeners
- Collect flows as Compose state with `collectAsState()`

## Coding Standards
- Use Kotlin data classes for all Firestore models
- Default all model fields for Firestore deserialization
- No hardcoded strings in UI — use `strings.xml`
- Use Material 3 theming exclusively (no raw color values in composables)
- Keep composables small and focused
- Use `LazyColumn` for all lists (never `Column` with `forEach`)

## Firestore Collections
- `batches` — Class/grade groupings
- `tests` — Test metadata and config
- `study` — PDF study materials
- `videos` — YouTube video links
- `resources` — Notices and announcements

## Firebase & Storage Constraints
- Stay within Spark (free) tier limits
- Do NOT use Firebase Storage. Use Google Drive (`GoogleDriveUploader` / Apps Script web app endpoint) for all file uploads (study materials, PDFs, student answer sheets, chat attachments).
- 15-20 students max — design for small scale
- Use snapshot listeners for realtime UI updates

## File Organization
```
app/src/main/java/com/example/expertclasses/
├── data/
│   ├── model/        # Firestore data classes
│   └── repository/   # Data access layer
├── theme/            # Colors, Typography, Theme
└── ui/
    ├── auth/         # Login, ForgotPassword
    ├── home/         # Main scaffold + tabs
    └── tabs/         # Individual tab screens

admin-panel/
└── public/           # Static HTML/JS dashboard
    ├── index.html
    ├── style.css
    └── app.js
```

## Don'ts
- Don't add paid dependencies or services
- Don't use Hilt/Dagger (overkill for this scale — use manual DI)
- Don't create abstract layers that aren't needed yet
- Don't use Gradle version catalogs for admin-panel (it's plain HTML/JS)
- Don't suggest deploying to Play Store yet — distribute via APK

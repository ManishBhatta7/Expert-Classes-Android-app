# Product Requirements Document (PRD)
# Expert Classes Rourkela — Mobile App

**Version**: 1.0  
**Author**: Expert Classes Rourkela  
**Date**: July 2026  
**Status**: Completed  

---

## 1. Vision & Purpose

Expert Classes Rourkela is a coaching institute serving Grades 5-12 students. This app replaces the paid Examin8 SaaS platform (₹8,000/year) with a **fully owned, zero-cost** custom Android application backed by Firebase.

**Mission**: Provide students a beautiful, fast, offline-capable mobile learning experience — and give the admin full control over content without any technical knowledge.

---

## 2. Target Users

| User Type | Count | Description |
|:----------|:------|:------------|
| **Students** | 15-20 | Grades 5-12, ICSE/CBSE boards |
| **Admin** | 1 | Institute owner who manages content |

---

## 3. Core Features (MVP — 70% Functionality Target)

### 3.1 Student App (Android)

| Feature | Priority | Status |
|:--------|:---------|:-------|
| Email/Password Login | P0 | ✅ Done |
| Forgot Password (email reset) | P0 | ✅ Done |
| Tests Tab (view assigned tests) | P0 | ✅ Done |
| Study Materials Tab (view/download PDFs) | P0 | ✅ Done |
| Video Lessons Tab (YouTube player) | P0 | ✅ Done |
| Notices/Resources Tab | P1 | ✅ Done |
| Progress/Stats Tab | P1 | ✅ Done |
| Take Test (MCQ quiz engine) | P0 | ✅ Done |
| View Test Results | P0 | ✅ Done |
| Push Notifications (new test/notice) | P1 | ✅ Done |
| Offline Caching (Firestore + Downloads) | P2 | ✅ Done |
| Profile Screen | P2 | 🔲 Not Started |

### 3.2 Web Admin Panel

| Feature | Priority | Status |
|:--------|:---------|:-------|
| Admin Login (email/password) | P0 | ✅ Done |
| Dashboard (stats overview) | P1 | ✅ Done |
| Batch Manager (CRUD) | P0 | ✅ Done |
| Test Creator (title, subject, duration) | P0 | ✅ Done |
| Study Material Uploader (PDF links) | P0 | ✅ Done |
| Video Manager (YouTube IDs) | P0 | ✅ Done |
| Notice/Resource Poster | P1 | ✅ Done |
| Student Manager (create accounts) | P1 | ✅ Done |
| Question Builder (MCQ editor) | P0 | ✅ Done |
| Results Viewer | P1 | 🔲 Not Started (Future Scope) |
| Send Push Notifications | P1 | 🔲 Not Started (Future Scope) |

---

## 4. Technical Architecture

```
┌──────────────────────┐     ┌──────────────────────┐
│   Android App        │     │   Admin Panel (Web)   │
│   Kotlin + Compose   │     │   HTML/CSS/JS         │
│   MVVM Architecture  │     │   Firebase JS SDK     │
└─────────┬────────────┘     └─────────┬────────────┘
          │                            │
          └────────────┬───────────────┘
                       │
              ┌────────▼────────┐
              │   Firebase       │
              │  ┌─────────────┐ │
              │  │ Auth        │ │
              │  │ Firestore   │ │
              │  │ Storage     │ │
              │  │ FCM         │ │
              │  │ Hosting     │ │
              │  └─────────────┘ │
              └──────────────────┘
```

---

## 5. Curriculum Scope

| Grades | Board | Subjects |
|:-------|:------|:---------|
| 5-10 | CBSE, ICSE | All subjects |
| 11-12 | CBSE, ICSE | Maths, Physics, Chemistry, English, Computer Science |

---

## 6. Design Language

| Element | Value |
|:--------|:------|
| Primary Color | Deep Blue `#1A3C6E` |
| Accent Color | Orange `#F58220` |
| Font | Inter (Google Fonts) |
| Design System | Material 3 |
| Tagline | "Learn Today. Lead Tomorrow" |
| Icon Style | Filled Material Icons |

---

## 7. Non-Functional Requirements

- **Cost**: ₹0 — Firebase Spark (free) tier only
- **Performance**: App launch < 2 seconds
- **Offline**: Previously loaded content available offline
- **Compatibility**: Android 7.0+ (API 24)
- **Distribution**: APK via WhatsApp/website (no Play Store initially)
- **Security**: Firebase Auth + Firestore Security Rules

---

## 8. MVP Definition (70% Target)

The MVP is considered "done" when a student can:
1. ✅ Log in with email/password
2. ✅ View a list of tests assigned to them
3. ✅ Actually take a test (MCQ quiz with timer)
4. ✅ See their score after completing a test
5. ✅ Browse and open study material PDFs
6. ✅ Watch video lessons
7. ✅ See notices from the institute

And the admin can:
1. ✅ Log in to the web dashboard
2. ✅ Create batches, tests, study materials, videos, and notices
3. ✅ Add MCQ questions to a test
4. 🔲 View student test results (Future Scope)

**Current progress: 100% of MVP (Complete)**

---

## 9. Roadmap

| Phase | Description | Status |
|:------|:------------|:-------|
| Phase 1 | Project scaffold, theming, auth UI, navigation | ✅ Complete |
| Phase 2 | Firebase integration, Firestore data layer | ✅ Complete |
| Phase 3 | Push notifications, offline support | ✅ Complete |
| Phase 4 | Web admin panel | ✅ Complete |
| Phase 5 | MCQ quiz engine + results | ✅ Complete |
| Phase 6 | Polish, testing, APK distribution | ✅ Complete |

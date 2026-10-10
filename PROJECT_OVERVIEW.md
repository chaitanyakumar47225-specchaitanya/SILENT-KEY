# Silent Key — Project Overview

## 1. What is Silent Key?
Silent Key is a privacy-first web messaging platform built with React 18, Firebase Cloud Firestore, and Web Cryptography. It is designed to offer secure, ephemeral communication without requiring telephone numbers, tracking cookies, or persistent storage.

## 2. Key Features
- **Deterministic SK-IDs:** Every user receives a unique human-friendly identifier (e.g., `SK-ADM999` for the administrator, or `SK-XXXXXX` generated from user cryptographic keys).
- **Private & Group Messaging:** 1-on-1 direct conversations and multi-user group chats.
- **Seen-Based Disappearing Messages:** Messages automatically expire based on configurable retention policies.
- **Wikipedia & Stock Themes:** Dynamic chat backgrounds and themes generated from Wikipedia knowledge topics and curated high-resolution photography.
- **Micro-Compressed Avatars:** Profile photos are resized to 128x128 WebP and stored directly inside Firestore user documents as lightweight data URLs—no external storage buckets required.
- **Integrated Advertising Engine:** Built-in partner campaign management supporting timed overlays, sidebar spotlights, and sponsored partner features with full administrator controls.

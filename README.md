# Let's Chat

A private, end-to-end encrypted peer-to-peer chat application for two users, built as a Progressive Web App.

## 🎯 Features

- **Serverless P2P Architecture**: WebRTC for direct peer-to-peer communication
- **End-to-End Encryption**: AES-GCM encryption for all messages at rest
- **Biometric Security**: WebAuthn PRF for key derivation (with PIN fallback)
- **Local Storage**: SQLite WASM with OPFS for high-performance message history
- **Full-Text Search**: Built-in FTS5 for searching message history
- **PWA**: Installable on mobile and desktop with offline support
- **Access Control**: Whitelisted access via Supabase Row Level Security
- **Zero Maintenance**: Automated keep-alive for Supabase free tier

## 🏗️ Tech Stack

| Component | Technology |
|-----------|-----------|
| Frontend | React + Vite + TypeScript |
| Authentication | Supabase Auth (Google OAuth) |
| Signaling | Supabase Realtime |
| P2P Transport | WebRTC (Data Channels + Media) |
| Serialization | Flatbuffers |
| Local Storage | SQLite WASM (OPFS) |
| Encryption | WebCrypto API (AES-GCM) |
| Styling | Tailwind CSS |
| Hosting | GitHub Pages |

## 📋 Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Supabase

1. Create a Supabase project at https://supabase.com
2. Run the SQL from `SUPABASE_SETUP.md` in the SQL Editor
3. Enable Google OAuth in Authentication > Providers
4. Create `.env.local` file:

```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

### 3. Update Allowed Emails

Edit `src/config.ts` and replace with your two email addresses:

```typescript
allowedEmails: ['user1@gmail.com', 'user2@gmail.com']
```

### 4. Run Development Server

```bash
npm run dev
```

### 5. Build for Production

```bash
npm run build
```

## 🚀 Deployment

### GitHub Pages

1. **Update `vite.config.ts`**: Change `base: '/chat-app/'` to match your repository name
2. **Update Supabase OAuth**: Add `https://yourusername.github.io/repo-name` to Supabase redirect URLs
3. **Configure GitHub Secrets** (in Settings > Secrets > Actions):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_URL` (for keep-alive)
   - `SUPABASE_ANON_KEY` (for keep-alive)
4. **Enable GitHub Pages**: Go to Settings > Pages > Source: **GitHub Actions**
5. **Push to GitHub**: The workflow will automatically build and deploy

Your app will be live at: `https://yourusername.github.io/repo-name/`

See `GITHUB_PAGES_SETUP.md` for detailed instructions.

### GitHub Actions Keep-Alive

The workflow automatically runs every 5 days to keep Supabase active on the free tier.

## 🔒 Security

- **Authentication**: Only whitelisted Google accounts can access
- **In Transit**: WebRTC DTLS/SRTP encryption (automatic)
- **At Rest**: AES-GCM encryption with WebAuthn PRF or PBKDF2
- **Access Control**: Supabase Row Level Security enforces whitelist server-side
- **No Backend**: Minimizes attack surface

## 📱 PWA Features

- **Installable**: Add to home screen on mobile/desktop
- **Offline Support**: Service worker caches assets
- **Share Target**: Share photos/videos from gallery directly into chat
- **Biometric Auth**: WebAuthn for seamless encryption key access

## 🔧 Architecture

```
┌─────────────┐         ┌─────────────┐
│   User 1    │◄───────►│   User 2    │
│   Browser   │  WebRTC │   Browser   │
└──────┬──────┘         └──────┬──────┘
       │                       │
       │    Signaling Only     │
       └───────►┌─────────┐◄───┘
                │ Supabase│
                │Realtime │
                └─────────┘
```

1. Users authenticate via Google OAuth (Supabase)
2. Signaling messages exchanged via Supabase Realtime
3. Direct P2P connection established via WebRTC
4. All chat data flows P2P (encrypted)
5. Messages stored locally (SQLite WASM + OPFS)

## 📝 License

MIT

## 🤝 Contributing

This is a private two-user application. Fork and customize for your needs!

# 🎙️ WaveTalk

WaveTalk is a full-stack, real-time community communication platform inspired by Discord. It allows users to build communities (Servers), organize them into dedicated text, audio, or video channels, exchange direct messages, upload file attachments, and participate in low-latency WebRTC-based audio and video calls.

---

## ✨ Features

- **🛡️ Secure Authentication**: Integration with **Clerk** supporting login, signup, social logins, and secure route protection.
- **💬 Real-Time Text Chat**: Powered by **Socket.io** for instant messaging, complete with:
  - Message creation, live editing, and soft-deletion.
  - Image and file attachments (PDFs, docs, etc.).
  - Emoji picker support.
  - Real-time message status updates.
- **🔊 Low-Latency Voice & Video**: WebRTC streaming powered by **LiveKit** enabling:
  - Crystal-clear 48kHz stereo audio channels.
  - Low-latency HD video call rooms.
  - Speaker detection and active volume indicator states.
- **👥 Direct Messaging (DMs)**: Establish 1-on-1 conversations between server members with full direct messaging support.
- **🎨 Server & Channel Organization**:
  - Create, customize, edit, and delete servers with custom icons.
  - Organize servers into **Text**, **Audio**, and **Video** channels.
  - Interactive server discovery and search filters.
- **🔑 Member Role & Access Control**:
  - Server invitation system via secure, unique invite links.
  - Role-based permissions (`ADMIN`, `MODERATOR`, `GUEST`).
  - Member management panel (Kick, Change Roles) for Admins.
- **📁 Secure Media Uploads**: Built-in integration with **Uploadthing** for avatar, server icon, and chat attachment storage.
- **✨ Clean UI & UX**: Modern desktop-inspired layout using a refined, responsive design, responsive sidebars, skeleton loaders, and modern animations.

---

## 🛠️ Tech Stack

### Frontend
- **Framework**: [Next.js 16 (App Router)](https://nextjs.org/) & [React 19](https://react.dev/)
- **State Management**: [Zustand](https://zustand-demo.pmnd.rs/) (Client state) & [TanStack React Query v5](https://tanstack.com/query/latest) (Server state & caching)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/) & [Radix UI Primitives](https://www.radix-ui.com/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Forms**: [React Hook Form](https://react-hook-form.com/) with [Zod Validation](https://zod.dev/)

### Backend & Real-Time
- **Server**: Next.js Server Actions & API Routes
- **WebSockets**: [Socket.io](https://socket.io/) (via Next.js custom Socket routing)
- **WebRTC**: [LiveKit React Components](https://livekit.io/) & LiveKit Server SDK

### Database & Storage
- **ORM**: [Prisma Client](https://www.prisma.io/)
- **Database**: Serverless PostgreSQL via [Neon DB](https://neon.tech/)
- **Storage**: [Uploadthing API](https://uploadthing.com/)

---

## 📂 Database Schema Overview

The database models are designed using Prisma to represent servers, channels, direct communication, and roles:

```mermaid
erDiagram
    Profile ||--o{ Server : "creates"
    Profile ||--o{ Channel : "joins"
    Profile ||--o{ Member : "represented as"
    Server ||--o{ Member : "contains"
    Server ||--o{ Channel : "groups"
    Member ||--o{ Message : "sends"
    Member ||--o{ DirectMessage : "sends"
    Member ||--o{ Conversation : "initiates/receives"
    Channel ||--o{ Message : "stores"
    Conversation ||--o{ DirectMessage : "groups"
```

- **`Profile`**: Links to authenticated Clerk users; contains general user metadata.
- **`Server`**: Groups channels and members together. Owned by a Profile creator.
- **`Member`**: Ties a `Profile` to a `Server` with a specific `MemberRole` (`ADMIN`, `MODERATOR`, `GUEST`).
- **`Channel`**: A community stream belonging to a `Server` with a `ChannelType` (`TEXT`, `AUDIO`, `VIDEO`).
- **`Message`**: Text chats sent in a text channel, supports attachments and soft deletes.
- **`Conversation`**: Links two members in a direct messaging relationship.
- **`DirectMessage`**: Messages sent inside private conversations.

---

## 🚀 Getting Started

### 📋 Prerequisites
Use [Node.js](https://nodejs.org/) 22 LTS and npm to match the Docker image. Set up a PostgreSQL database for local development.

### ⚙️ Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/your-username/wave-talk.git
   cd wave-talk
   ```

2. **Install dependencies:**
   ```bash
   npm ci
   ```

3. **Configure environment variables in `.env`:**

   | Variable | Purpose |
   | --- | --- |
   | `DATABASE_URL` | PostgreSQL connection string for the app and Prisma CLI. |
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key for the browser. |
   | `CLERK_SECRET_KEY` | Matching Clerk server secret. |
   | `UPLOADTHING_TOKEN` | UploadThing token for file uploads. |
   | `NEXT_PUBLIC_LIVEKIT_URL` | Public LiveKit WebSocket URL, such as `wss://your-livekit-host`. |
   | `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | LiveKit server credentials for issuing room grants. |
   | `NEXT_PUBLIC_SITE_URL` | Optional public app origin for Socket.IO. By default the browser uses its current origin. |

   Keep `.env` local and supply server secrets through the deployment environment.

4. **Initialize an empty development database:**
   Generate the Prisma client and apply the checked-in migrations:
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   ```

5. **Start the Development Server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser to view the application.

---

## 📦 Production & Deployment

### Build the Application
To compile an optimized production build:
```bash
npm run build
```

For Docker builds, provide Clerk’s publishable key and the public LiveKit WebSocket URL at build time:
```bash
docker build --build-arg NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_... --build-arg NEXT_PUBLIC_LIVEKIT_URL=wss://your-livekit-host -t wave-talk .
```
Configure both build arguments in your deployment platform. Set `DATABASE_URL`, `CLERK_SECRET_KEY`, `UPLOADTHING_TOKEN`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` at runtime.

### Start the Server
The build copies public assets and Next.js static files beside the generated standalone server. The Docker image and local production startup use the same command.
```bash
npm run start
```

### Release checks

1. Start a disposable PostgreSQL instance listening on `127.0.0.1:55439` with `createdb` available on your PATH. From the repository root, use a PostgreSQL role that can create databases on that instance. The example uses `qa_owner`. Adjust the role in the URLs for your instance and add a URL-encoded password locally if required.

   ```powershell
   $env:MESSAGE_DELIVERY_DATABASE_URL = 'postgresql://qa_owner@127.0.0.1:55439/wavetalk_message_delivery'
   $env:MEMBERSHIP_LIFECYCLE_DATABASE_URL = 'postgresql://qa_owner@127.0.0.1:55439/wavetalk_membership_lifecycle'
   $env:ATTACHMENT_AND_INPUT_DATABASE_URL = 'postgresql://qa_owner@127.0.0.1:55439/wavetalk_attachment_and_input'

   foreach ($fixtureUrl in @(
       $env:MESSAGE_DELIVERY_DATABASE_URL
       $env:MEMBERSHIP_LIFECYCLE_DATABASE_URL
       $env:ATTACHMENT_AND_INPUT_DATABASE_URL
   )) {
       $fixture = [uri]$fixtureUrl
       $databaseName = $fixture.AbsolutePath.TrimStart('/')
       createdb --maintenance-db ($fixtureUrl -replace '/[^/]+$', '/postgres') $databaseName
       if ($LASTEXITCODE -ne 0) { throw "Could not create $databaseName" }

       $env:DATABASE_URL = $fixtureUrl
       npx prisma migrate deploy
       if ($LASTEXITCODE -ne 0) { throw "Could not migrate $databaseName" }
   }
   ```

2. In the same PowerShell session, with the test deployment settings from the configuration section available for the build, run the release checks. `DATABASE_URL` still points to a migrated local fixture.

   ```powershell
   npx prisma generate
   npx next typegen
   npm test
   npx tsc --noEmit --incremental false
   npx prisma validate
   npm run lint
   npm run build
   ```

   Release verification requires all checks to pass and `npm test` to report 0 skipped tests. A missing fixture URL skips its database suite, and each suite checks the host, port, and database name when enabled.

### Upgrade a populated database

Rehearse on an isolated restore of the target database. Verify member and conversation aliases, message history, attachments, and channel references before and after migration. Inventory duplicate or oversized channel names, which the migration can shorten or rename while keeping their IDs. For an older database with `Server.image` and only the initial migration recorded, verify the image values and migration ledger on the restore, then rehearse the guarded rename to `imageUrl` and mark `20251108154614_rename_image_to_image_url` as applied before deploying the remaining migrations. Take a backup and pause legacy writers during the database and code rollout because older leave and kick handlers delete membership records. Apply the database changes before starting the code that reads the new fields.

Release acceptance requires a test deployment with Clerk, UploadThing, and LiveKit, including owner, Moderator, Guest, and outside accounts on desktop and mobile. Check invitation and rejoin, chat history and mutations, attachment upload, media permissions, and access after leave or kick. Verify the Docker build and container startup with the public configuration. LiveKit token requests whose membership check occurs after a leave or kick commits are denied. A request that already passed its membership check can still finish issuing a token. A previously issued join token can remain usable for up to five minutes, and a connected participant can remain in the room and receive LiveKit refresh tokens. Confirm the required behavior in the deployment’s LiveKit environment before release. If an access-control change fails in deployment, use a forward fix or isolate the affected feature until access checks are verified.

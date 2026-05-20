<div align="center">

<img src="https://img.shields.io/badge/.NET-8.0-512BD4?style=for-the-badge&logo=dotnet&logoColor=white"/>
<img src="https://img.shields.io/badge/OpenAI-GPT--4o--mini-412991?style=for-the-badge&logo=openai&logoColor=white"/>
<img src="https://img.shields.io/badge/SignalR-WebRTC-00BCF2?style=for-the-badge&logo=microsoftsignalr&logoColor=white"/>
<img src="https://img.shields.io/badge/SQLite-EF%20Core-003B57?style=for-the-badge&logo=sqlite&logoColor=white"/>
<img src="https://img.shields.io/badge/License-MIT-22c55e?style=for-the-badge"/>

# 🎯 InterviewAI

### AI-Powered Interview Platform built with .NET 8

A full-stack interview management system that uses **OpenAI GPT-4o-mini** to generate tailored questions from candidate CVs, conducts **live video interviews** via WebRTC peer-to-peer video, transcribes answers with **Whisper speech-to-text**, and scores candidates automatically — all in a modern dark-themed single-page UI.

[Features](#-features) · [Demo Mode](#-demo-mode) · [Quick Start](#-quick-start) · [How It Works](#-how-it-works) · [Architecture](#-architecture) · [API Reference](#-api-reference) · [Deployment](#-deployment)

</div>

---

## ✨ Features

| Category | Feature | Technology |
|---|---|---|
| 📄 **CV Processing** | Upload PDF, DOCX, or TXT résumés | PdfPig + OpenXML |
| 🤖 **AI Questions** | Auto-generate questions tailored to the CV + job role | OpenAI GPT-4o-mini |
| 🎥 **Live Video** | Peer-to-peer video between interviewer and candidate | WebRTC + SignalR |
| 🎙️ **Speech-to-Text** | Record candidate answers and transcribe automatically | OpenAI Whisper |
| 📊 **AI Scoring** | Score interviews out of 100 with per-question feedback | GPT-4o-mini |
| 🔗 **Candidate Invite** | Shareable link — candidates join with zero account setup | ASP.NET Core routing |
| 🔔 **Real-time Notifications** | Live admin alerts for new candidates, sessions, scores | SignalR broadcast |
| 📈 **Analytics Dashboard** | Score distribution, pipeline status, top performers | REST API + SVG charts |
| 💬 **In-Room Chat** | Live text chat during the interview session | SignalR groups |
| 📹 **Session Recording** | Record the interview locally as a WebM video | MediaRecorder API |

---

## 🎭 Demo Mode

The platform runs **fully without an OpenAI API key**. In demo mode:

- ✅ All UI pages and navigation work
- ✅ CV upload, candidate management, session scheduling
- ✅ Mock AI questions are generated (realistic examples)
- ✅ Mock scoring returns a sample score + per-question feedback
- ✅ Transcription returns a simulated response
- ✅ WebRTC video works between interviewer and candidate
- ✅ SignalR chat and real-time notifications work

Set your API key whenever you're ready for real AI-powered interviews.

---

## 🚀 Quick Start

### Prerequisites

- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8)
- A modern browser with camera/mic (Chrome, Edge, or Firefox)
- _(Optional)_ OpenAI API key — [get one here](https://platform.openai.com/api-keys)

### 1. Clone the repository

```bash
git clone https://github.com/your-username/InterviewAI.git
cd InterviewAI
```

### 2. Configure your API key _(optional)_

Edit `appsettings.json`:

```json
{
  "OpenAI": {
    "ApiKey": "sk-..."
  }
}
```

Or use an environment variable (recommended):

```bash
# Linux / macOS
export OpenAI__ApiKey=sk-...

# Windows PowerShell
$env:OpenAI__ApiKey = "sk-..."
```

### 3. Run

```bash
dotnet run
```

Open **http://localhost:5000** — sample candidates and sessions are seeded automatically so you can explore right away.

---

## 🔄 How It Works

### Interviewer Flow

```
1. Upload CV  (PDF / DOCX / TXT)
        ↓
2. Schedule Interview
   AI reads CV + job role → generates 8 questions
   (Technical / Behavioral / Situational / HR)
        ↓
3. Copy invite link → send to candidate via email/chat
        ↓
4. Open Interview Room
   Camera/mic starts → session marked Live in DB
   WebRTC offer sent to candidate
        ↓
5. Conduct live interview
   Navigate questions · read live transcripts · chat
        ↓
6. Click "AI Score"
   GPT-4o-mini scores all answers → 0–100 + feedback
   Candidate status updated to Scored
```

### Candidate Flow

```
1. Receive link:  https://yourserver.com/room/ABCD1234
        ↓
2. Enter name + room code (code is pre-filled from URL)
        ↓
3. Lobby: live camera preview + device check
   (camera ✓  microphone ✓  connection ✓)
        ↓
4. Waiting room
   Polls every 3s until interviewer opens room
        ↓
5. Interviewer opens room → WebRTC connection established
        ↓
6. Live interview
   See questions as interviewer navigates
   Type answers OR record voice (Whisper transcribes)
        ↓
7. Session ends → Thank-you screen with summary
```

---

## 🏗️ Architecture

```
InterviewPlatform/
│
├── Controllers/
│   ├── CandidatesController.cs     CV upload, CRUD, status management
│   ├── SessionsController.cs       Scheduling, scoring, transcription, status
│   └── StatsController.cs          Dashboard analytics + notifications
│
├── Hubs/
│   └── InterviewHub.cs             SignalR hub:
│                                     Room membership (ConcurrentDictionary)
│                                     WebRTC offer/answer/ICE relay
│                                     ExistingParticipants on join
│                                     Chat + session status broadcast
│
├── Models/
│   └── Models.cs                   Candidate · InterviewSession
│                                   InterviewQuestion · ChatMessage · Notification
│
├── Data/
│   └── AppDbContext.cs             EF Core DbContext (SQLite / PostgreSQL)
│
├── Services/
│   ├── AiService.cs                OpenAI GPT-4o-mini + Whisper
│   │                               Demo-mode fallback (no API key needed)
│   └── NotificationService.cs      Real-time notification dispatch
│
├── wwwroot/
│   ├── index.html                  Admin SPA
│   │                               (Dashboard / Candidates / Interviews
│   │                                / Schedule / Analytics)
│   ├── room.html                   Candidate room
│   │                               (Enter → Lobby → Waiting → Live → Ended)
│   ├── css/app.css                 Design system — dark theme, all components
│   └── js/app.js                   Admin SPA logic, SignalR, WebRTC
│
├── Program.cs                      Bootstrap + EF migrations + seed data
│                                   /room/{roomId} route → room.html
└── appsettings.json                Connection string + OpenAI key
```

### WebRTC Signaling Flow

```
Interviewer (app.js)          SignalR Hub (/hubs/interview)      Candidate (room.html)
      │                               │                                │
      │── JoinRoom("ROOM","Interviewer") ──────────────────────────►  │
      │                               │◄── JoinRoom("ROOM","Candidate") ──│
      │◄── ParticipantJoined(connId) ─┤                                │
      │                               │── ExistingParticipants ───────►│
      │                               │                                │
      │  createOffer()                │                                │
      │── SendOffer(targetConnId, sdp) ───────────────────────────────►│
      │                               │◄── SendAnswer(sdp) ────────────│
      │◄── ReceiveAnswer(sdp) ────────┤                                │
      │                               │                                │
      │── SendIceCandidate ───────────────────────────────────────────►│
      │◄──────────────────────────────── SendIceCandidate ─────────────│
      │                               │                                │
      └──────────────── P2P Video / Audio established ─────────────────┘
```

> **Key design:** ICE candidates are routed to specific `connectionId` targets — not broadcast to the whole room. The hub tracks room membership in a `ConcurrentDictionary` and sends `ExistingParticipants` to late joiners so both sides always discover each other regardless of join order.

---

## 🔌 API Reference

### Candidates

| Method | Endpoint | Body / Params | Description |
|--------|----------|---------------|-------------|
| `GET` | `/api/candidates` | `?status=&search=` | List all candidates |
| `GET` | `/api/candidates/{id}` | — | Get candidate + all sessions |
| `POST` | `/api/candidates/upload` | `multipart/form-data` | Upload CV + create candidate |
| `PUT` | `/api/candidates/{id}/status` | `{ "status": "Hired" }` | Update pipeline status |
| `DELETE` | `/api/candidates/{id}` | — | Delete candidate |

**Candidate statuses:** `Pending` → `Invited` → `Scoring` → `Scored` → `Hired` / `Rejected`

### Sessions

| Method | Endpoint | Body / Params | Description |
|--------|----------|---------------|-------------|
| `GET` | `/api/sessions` | `?status=` | List all sessions |
| `GET` | `/api/sessions/{id}` | — | Get with questions + chat history |
| `GET` | `/api/sessions/room/{roomId}` | — | Lookup by 8-char room code |
| `POST` | `/api/sessions` | `{ candidateId, jobRole, scheduledAt }` | Create + generate AI questions |
| `PUT` | `/api/sessions/{id}/status` | `{ "status": "Live" }` | Update status directly (used by interviewer on room open) |
| `POST` | `/api/sessions/{id}/score` | — | AI scoring of all answers |
| `POST` | `/api/sessions/{id}/transcribe` | `multipart: questionId + audio` | Whisper speech-to-text |
| `GET` | `/api/sessions/{id}/followup` | `?questionId=` | Generate AI follow-up question |

**Session statuses:** `Scheduled` → `Live` → `Completed` / `Cancelled`

### Stats & Notifications

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/stats` | Totals, avg score, status distribution, top performers |
| `GET` | `/api/notifications` | Latest 50 notifications |
| `PUT` | `/api/notifications/{id}/read` | Mark one read |
| `PUT` | `/api/notifications/read-all` | Mark all read |

### SignalR Hub — `/hubs/interview`

**Client → Server**

| Method | Parameters | Description |
|--------|------------|-------------|
| `JoinRoom` | `roomId, role` | Join room; broadcasts `ParticipantJoined`; sends `ExistingParticipants` to caller |
| `LeaveRoom` | `roomId` | Leave room group |
| `SendOffer` | `roomId, targetId, sdp` | Relay WebRTC offer to specific peer |
| `SendAnswer` | `roomId, targetId, sdp` | Relay WebRTC answer to specific peer |
| `SendIceCandidate` | `roomId, targetId, candidate` | Relay ICE candidate to specific peer |
| `SendMessage` | `roomId, sender, content` | Broadcast chat + persist to DB |
| `NextQuestion` | `roomId, index` | Sync question index |
| `SubmitAnswer` | `roomId, questionId, text` | Save answer + notify room |
| `UpdateSessionStatus` | `roomId, status` | Update DB + broadcast to room |
| `JoinAdmin` | — | Subscribe to admin notification channel |

**Server → Client**

| Event | Payload | When |
|-------|---------|------|
| `ParticipantJoined` | `{ connectionId, role, joinedAt }` | Someone joins the room |
| `ExistingParticipants` | `[{ connectionId, role }]` | Sent to new joiner listing current members |
| `ParticipantLeft` | `connectionId` | Someone disconnects |
| `ReceiveOffer` | `from, sdp` | WebRTC offer relayed |
| `ReceiveAnswer` | `from, sdp` | WebRTC answer relayed |
| `ReceiveIceCandidate` | `from, candidate` | ICE candidate relayed |
| `ReceiveMessage` | `{ sender, content, sentAt }` | Chat message |
| `QuestionChanged` | `index` | Interviewer navigated to a question |
| `AnswerSubmitted` | `questionId` | Candidate submitted answer |
| `SessionStatusChanged` | `status` | Session status changed |
| `NewNotification` | `{ id, title, message, type }` | Admin notification |

---

## ⚙️ Configuration

### `appsettings.json`

```json
{
  "ConnectionStrings": {
    "Default": "Data Source=interview.db"
  },
  "OpenAI": {
    "ApiKey": ""
  },
  "Logging": {
    "LogLevel": {
      "Default": "Information",
      "Microsoft.AspNetCore": "Warning"
    }
  }
}
```

### Switch to PostgreSQL

```bash
dotnet add package Npgsql.EntityFrameworkCore.PostgreSQL
```

In `Program.cs`, replace:
```csharp
o.UseSqlite(connectionString)
// with:
o.UseNpgsql(connectionString)
```

Update the connection string:
```json
"Default": "Host=localhost;Database=interviewai;Username=postgres;Password=secret"
```

---

## 🚢 Deployment

### Linux + NGINX (recommended)

**1. Publish:**
```bash
dotnet publish -c Release -o ./publish
```

**2. systemd service** at `/etc/systemd/system/interviewai.service`:
```ini
[Unit]
Description=InterviewAI
After=network.target

[Service]
WorkingDirectory=/var/www/interviewai
ExecStart=/usr/bin/dotnet /var/www/interviewai/InterviewPlatform.dll
Restart=always
RestartSec=10
Environment=ASPNETCORE_ENVIRONMENT=Production
Environment=ASPNETCORE_URLS=http://localhost:5000
Environment=OpenAI__ApiKey=sk-...

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable interviewai && sudo systemctl start interviewai
```

**3. NGINX config** (WebSocket passthrough required for SignalR):
```nginx
server {
    listen 443 ssl;
    server_name yourdomain.com;

    location / {
        proxy_pass         http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header   Upgrade $http_upgrade;
        proxy_set_header   Connection "upgrade";
        proxy_set_header   Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }
}
```

> ⚠️ **WebRTC requires HTTPS in production.** Use Let's Encrypt:
> ```bash
> sudo certbot --nginx -d yourdomain.com
> ```

### Docker

```dockerfile
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS base
WORKDIR /app
EXPOSE 8080

FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY ["InterviewPlatform.csproj", "."]
RUN dotnet restore
COPY . .
RUN dotnet publish -c Release -o /app/publish

FROM base AS final
WORKDIR /app
COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "InterviewPlatform.dll"]
```

```bash
docker build -t interviewai .
docker run -p 8080:8080 \
  -e OpenAI__ApiKey=sk-... \
  -v $(pwd)/data:/app \
  interviewai
```

### Azure App Service

```bash
dotnet publish -c Release -o ./publish
cd publish && zip -r ../deploy.zip .
az webapp deploy \
  --resource-group myRG \
  --name myInterviewAI \
  --src-path ../deploy.zip
az webapp config appsettings set \
  --resource-group myRG \
  --name myInterviewAI \
  --settings OpenAI__ApiKey=sk-...
```

---

## 🛠️ Extending

### Add Authentication
```bash
dotnet add package Microsoft.AspNetCore.Identity.EntityFrameworkCore
```
Add `[Authorize]` to admin controllers. The candidate `/room/{id}` route stays public.

### Add Email Invitations
Inject `IEmailSender` (SendGrid / SMTP) and call it after creating a session:
```csharp
await _emailSender.SendEmailAsync(
    candidate.Email,
    $"Interview Invitation — {session.JobRole}",
    $"Join your interview here: {baseUrl}/room/{session.RoomId}");
```

### Add TURN Server (for restrictive corporate networks)
Edit `createPeerConnection` in `app.js` and `createPeer` in `room.html`:
```js
iceServers: [
  { urls: 'stun:stun.l.google.com:19302' },
  {
    urls:       'turn:your-turn-server.com:3478',
    username:   'user',
    credential: 'password'
  }
]
```
Free option: [Metered Open Relay](https://www.metered.ca/tools/openrelay/) · Self-host: [coturn](https://github.com/coturn/coturn)

### Switch AI Model
In `AiService.cs`:
```csharp
model = "gpt-4o"       // Most capable
model = "gpt-4o-mini"  // Default — fast + affordable
```

---

## 📦 Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `Microsoft.EntityFrameworkCore.Sqlite` | 8.0.0 | ORM + SQLite driver |
| `Microsoft.EntityFrameworkCore.Design` | 8.0.0 | EF Core CLI tooling |
| `Microsoft.AspNetCore.SignalR` | 1.1.0 | Real-time WebSocket hub |
| `PdfPig` | 0.1.9 | PDF text extraction |
| `DocumentFormat.OpenXml` | 3.0.2 | DOCX text extraction |

OpenAI API calls use `HttpClient` directly — no OpenAI SDK needed.

---

## 🤝 Contributing

1. Fork the repo
2. Create a branch: `git checkout -b feature/your-feature`
3. Commit: `git commit -m "Add your feature"`
4. Push: `git push origin feature/your-feature`
5. Open a Pull Request

### Ideas welcome
- [ ] Email invitations on session creation
- [ ] Google Calendar / Outlook integration
- [ ] Question template library
- [ ] Bulk candidate import from CSV
- [ ] Cloud recording upload (Azure Blob / S3)
- [ ] TURN server config UI
- [ ] Candidate self-scheduling portal
- [ ] Multi-language question generation

---

## 📄 License

MIT — see [LICENSE](LICENSE) for details. Free to use, modify, and deploy.

---

<div align="center">

Built with ❤️ using **.NET 8** · **OpenAI** · **SignalR** · **WebRTC**

⭐ **Star this repo if it helped you!**

</div>

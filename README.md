# 🎯 InterviewAI — .NET AI-Powered Interview Platform

A full-stack .NET 8 interview management platform with AI question generation, live video rooms, speech-to-text transcription, candidate scoring, and real-time notifications.

---

## ✨ Features

| Feature | Technology |
|---|---|
| CV Upload (PDF / DOCX / TXT) | ASP.NET Core + PdfPig + OpenXML |
| AI Question Generation | OpenAI GPT-4o-mini |
| Live Interview Rooms | SignalR + WebRTC |
| Video / Audio Recording | MediaRecorder API |
| Speech-to-Text Transcription | OpenAI Whisper |
| AI Candidate Scoring | GPT-4o-mini structured output |
| Admin Dashboard & Analytics | Recharts-style SVG + REST API |
| Real-time Notifications | SignalR broadcast |
| Persistent Storage | SQLite + EF Core |

---

## 🚀 Quick Start

### Prerequisites
- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8)
- (Optional) OpenAI API Key for full AI features

### 1 — Clone & Run

```bash
cd InterviewPlatform
dotnet run
```

Open: **http://localhost:5000**

### 2 — Add OpenAI API Key (optional but recommended)

Edit `appsettings.json`:

```json
{
  "OpenAI": {
    "ApiKey": "sk-..."
  }
}
```

Or set via environment variable:

```bash
export OpenAI__ApiKey=sk-...
dotnet run
```

> **Without an API key** the platform runs in **demo mode** — mock questions, scores, and transcripts are returned so you can explore the full UI without a key.

---

## 📁 Project Structure

```
InterviewPlatform/
├── Controllers/
│   ├── CandidatesController.cs   # CV upload, CRUD, status management
│   ├── SessionsController.cs     # Scheduling, scoring, transcription
│   └── StatsController.cs        # Dashboard analytics + notifications
├── Hubs/
│   └── InterviewHub.cs           # SignalR: live rooms, WebRTC signaling, chat
├── Models/
│   └── Models.cs                 # Candidate, Session, Question, Chat, Notification
├── Data/
│   └── AppDbContext.cs           # EF Core / SQLite
├── Services/
│   ├── AiService.cs              # OpenAI GPT + Whisper integration
│   └── NotificationService.cs   # Real-time notification dispatch
├── wwwroot/
│   ├── index.html                # Single-page app shell
│   ├── css/app.css               # Full design system (dark theme)
│   └── js/app.js                 # SPA logic, SignalR client, WebRTC, recording
└── Program.cs                    # App startup + demo seed data
```

---

## 🔌 API Reference

### Candidates
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/candidates` | List all (filterable by status/search) |
| GET | `/api/candidates/{id}` | Get with sessions |
| POST | `/api/candidates/upload` | Upload CV + create candidate |
| PUT | `/api/candidates/{id}/status` | Update status |
| DELETE | `/api/candidates/{id}` | Delete candidate |

### Sessions
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/sessions` | List sessions |
| GET | `/api/sessions/{id}` | Get with questions + chat |
| GET | `/api/sessions/room/{roomId}` | Get by room code |
| POST | `/api/sessions` | Create + auto-generate AI questions |
| POST | `/api/sessions/{id}/score` | AI scoring of completed session |
| POST | `/api/sessions/{id}/transcribe` | Whisper speech-to-text |
| GET | `/api/sessions/{id}/followup` | Generate AI follow-up question |

### Stats & Notifications
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/stats` | Dashboard metrics |
| GET | `/api/notifications` | All notifications |
| PUT | `/api/notifications/{id}/read` | Mark one read |
| PUT | `/api/notifications/read-all` | Mark all read |

---

## 🔴 SignalR Hub (`/hubs/interview`)

| Method | Description |
|---|---|
| `JoinRoom(roomId, role)` | Join an interview room |
| `LeaveRoom(roomId)` | Leave room |
| `SendOffer/Answer/IceCandidate` | WebRTC peer-to-peer signaling |
| `SendMessage(roomId, sender, content)` | In-room chat |
| `NextQuestion(roomId, index)` | Sync question navigation |
| `SubmitAnswer(roomId, questionId, text)` | Submit candidate answer |
| `UpdateSessionStatus(roomId, status)` | Change session status |
| `JoinAdmin()` | Subscribe to admin notification channel |

---

## 🎨 UI Pages

- **Dashboard** — Stats cards, recent interviews, candidate pipeline chart
- **Candidates** — Card grid with filters, CV upload, status management
- **Interviews** — Session list with AI scores
- **Schedule** — AI question generation from CV + job role
- **Analytics** — Score distribution, top performers, pipeline breakdown
- **Interview Room** — Video/audio, question navigator, live chat, speech-to-text, AI scoring

---

## ⚙️ Configuration

```json
{
  "ConnectionStrings": {
    "Default": "Data Source=interview.db"
  },
  "OpenAI": {
    "ApiKey": "sk-..."
  }
}
```

To use PostgreSQL instead of SQLite:
1. Add `Npgsql.EntityFrameworkCore.PostgreSQL` package
2. Replace `UseSqlite` with `UseNpgsql` in `Program.cs`

---

## 🛠 Extending

### Add Authentication
Install `Microsoft.AspNetCore.Identity.EntityFrameworkCore` and wrap controllers with `[Authorize]`.

### Add Email Invitations
Inject `IEmailSender` and send room links to candidates after `POST /api/sessions`.

### Production Deployment
```bash
dotnet publish -c Release -o ./publish
```
Use NGINX reverse proxy + PM2 or systemd service.

using Microsoft.AspNetCore.SignalR;
using InterviewPlatform.Data;
using InterviewPlatform.Models;
using Microsoft.EntityFrameworkCore;
using System.Collections.Concurrent;

namespace InterviewPlatform.Hubs;

public class InterviewHub : Hub
{
    private readonly AppDbContext _db;
    private readonly ILogger<InterviewHub> _log;

    // In-memory map: roomId -> list of (connectionId, role)
    private static readonly ConcurrentDictionary<string, List<(string ConnId, string Role)>>
        _rooms = new();

    public InterviewHub(AppDbContext db, ILogger<InterviewHub> log)
    {
        _db = db;
        _log = log;
    }

    public async Task JoinRoom(string roomId, string role)
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, roomId);

        // Track members
        var members = _rooms.GetOrAdd(roomId, _ => new List<(string, string)>());
        lock (members)
        {
            members.RemoveAll(m => m.ConnId == Context.ConnectionId);
            members.Add((Context.ConnectionId, role));
        }

        // Tell everyone else who just joined (include connectionId so they can target WebRTC)
        await Clients.OthersInGroup(roomId).SendAsync("ParticipantJoined", new
        {
            connectionId = Context.ConnectionId,
            role,
            joinedAt = DateTime.UtcNow
        });

        // Tell the new joiner about all existing members so they can initiate WebRTC
        List<(string ConnId, string Role)> existing;
        lock (members) { existing = members.Where(m => m.ConnId != Context.ConnectionId).ToList(); }

        if (existing.Count > 0)
        {
            await Clients.Caller.SendAsync("ExistingParticipants", existing.Select(m => new
            {
                connectionId = m.ConnId,
                role = m.Role
            }));
        }

        _log.LogInformation("{Role} ({ConnId}) joined room {Room}", role, Context.ConnectionId, roomId);
    }

    public async Task LeaveRoom(string roomId)
    {
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, roomId);
        if (_rooms.TryGetValue(roomId, out var members))
            lock (members) { members.RemoveAll(m => m.ConnId == Context.ConnectionId); }
        await Clients.OthersInGroup(roomId).SendAsync("ParticipantLeft", Context.ConnectionId);
    }

    // WebRTC signaling — targetId must be the specific connectionId
    public async Task SendOffer(string roomId, string targetId, string sdp)
        => await Clients.Client(targetId).SendAsync("ReceiveOffer", Context.ConnectionId, sdp);

    public async Task SendAnswer(string roomId, string targetId, string sdp)
        => await Clients.Client(targetId).SendAsync("ReceiveAnswer", Context.ConnectionId, sdp);

    public async Task SendIceCandidate(string roomId, string targetId, string candidate)
        => await Clients.Client(targetId).SendAsync("ReceiveIceCandidate", Context.ConnectionId, candidate);

    // Chat messaging
    public async Task SendMessage(string roomId, string sender, string content)
    {
        var session = await _db.Sessions.FirstOrDefaultAsync(s => s.RoomId == roomId);
        if (session != null)
        {
            var msg = new ChatMessage { SessionId = session.Id, Sender = sender, Content = content };
            _db.ChatMessages.Add(msg);
            await _db.SaveChangesAsync();
        }
        await Clients.Group(roomId).SendAsync("ReceiveMessage", new
        {
            sender,
            content,
            sentAt = DateTime.UtcNow.ToString("HH:mm")
        });
    }

    // Question flow
    public async Task NextQuestion(string roomId, int questionIndex)
        => await Clients.Group(roomId).SendAsync("QuestionChanged", questionIndex);

    public async Task SubmitAnswer(string roomId, int questionId, string answerText)
    {
        var q = await _db.Questions.FindAsync(questionId);
        if (q != null)
        {
            q.CandidateAnswer = answerText;
            await _db.SaveChangesAsync();
        }
        await Clients.Group(roomId).SendAsync("AnswerSubmitted", questionId);
    }

    // Status updates
    public async Task UpdateSessionStatus(string roomId, string status)
    {
        var session = await _db.Sessions.FirstOrDefaultAsync(s => s.RoomId == roomId);
        if (session != null)
        {
            session.Status = status;
            if (status == "Live" && session.StartedAt == null) session.StartedAt = DateTime.UtcNow;
            if (status == "Completed" && session.EndedAt == null) session.EndedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
        }
        await Clients.Group(roomId).SendAsync("SessionStatusChanged", status);
    }

    // Admin notifications channel
    public async Task JoinAdmin()
        => await Groups.AddToGroupAsync(Context.ConnectionId, "admin");

    public override async Task OnDisconnectedAsync(Exception? ex)
    {
        // Clean up from all rooms
        foreach (var kvp in _rooms)
        {
            bool wasInRoom;
            lock (kvp.Value) { wasInRoom = kvp.Value.RemoveAll(m => m.ConnId == Context.ConnectionId) > 0; }
            if (wasInRoom)
                await Clients.Group(kvp.Key).SendAsync("ParticipantLeft", Context.ConnectionId);
        }
        await base.OnDisconnectedAsync(ex);
    }
}

public class NotificationHub : Hub
{
    public async Task JoinAdmin()
        => await Groups.AddToGroupAsync(Context.ConnectionId, "admins");
}

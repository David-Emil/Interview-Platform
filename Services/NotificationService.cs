using Microsoft.AspNetCore.SignalR;
using InterviewPlatform.Data;
using InterviewPlatform.Models;
using InterviewPlatform.Hubs;

namespace InterviewPlatform.Services;

public class NotificationService
{
    private readonly AppDbContext _db;
    private readonly IHubContext<InterviewHub> _hub;

    public NotificationService(AppDbContext db, IHubContext<InterviewHub> hub)
    {
        _db = db;
        _hub = hub;
    }

    public async Task SendAsync(string title, string message, string type = "info", string? link = null)
    {
        var n = new Notification { Title = title, Message = message, Type = type, Link = link };
        _db.Notifications.Add(n);
        await _db.SaveChangesAsync();

        await _hub.Clients.Group("admin").SendAsync("NewNotification", new
        {
            n.Id, n.Title, n.Message, n.Type,
            n.CreatedAt, n.Link
        });
    }
}

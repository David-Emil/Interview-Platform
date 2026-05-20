using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using InterviewPlatform.Data;

namespace InterviewPlatform.Controllers;

[Route("api/notifications")]
[ApiController]
public class NotificationsController : ControllerBase
{
    private readonly AppDbContext _db;
    public NotificationsController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var items = await _db.Notifications
            .OrderByDescending(n => n.CreatedAt)
            .Take(50)
            .ToListAsync();
        return Ok(items);
    }

    [HttpPut("{id}/read")]
    public async Task<IActionResult> MarkRead(int id)
    {
        var n = await _db.Notifications.FindAsync(id);
        if (n == null) return NotFound();
        n.IsRead = true;
        await _db.SaveChangesAsync();
        return Ok();
    }

    [HttpPut("read-all")]
    public async Task<IActionResult> MarkAllRead()
    {
        await _db.Notifications.Where(n => !n.IsRead)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, true));
        return Ok();
    }
}

[Route("api/stats")]
[ApiController]
public class StatsController : ControllerBase
{
    private readonly AppDbContext _db;
    public StatsController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var totalCandidates = await _db.Candidates.CountAsync();
        var totalSessions = await _db.Sessions.CountAsync();
        var liveSessions = await _db.Sessions.CountAsync(s => s.Status == "Live");
        var completedSessions = await _db.Sessions.CountAsync(s => s.Status == "Completed");
        var avgScore = await _db.Sessions
            .Where(s => s.OverallScore.HasValue)
            .AverageAsync(s => (double?)s.OverallScore) ?? 0;

        var statusDist = await _db.Candidates
            .GroupBy(c => c.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync();

        var recentSessions = await _db.Sessions
            .Include(s => s.Candidate)
            .OrderByDescending(s => s.ScheduledAt)
            .Take(5)
            .Select(s => new { s.Id, s.JobRole, s.Status, s.OverallScore, s.ScheduledAt, CandidateName = s.Candidate.FullName })
            .ToListAsync();

        var scoreDist = await _db.Sessions
            .Where(s => s.OverallScore.HasValue)
            .GroupBy(s => s.OverallScore! / 10 * 10)
            .Select(g => new { Range = $"{g.Key}-{g.Key + 9}", Count = g.Count() })
            .ToListAsync();

        return Ok(new
        {
            totalCandidates,
            totalSessions,
            liveSessions,
            completedSessions,
            avgScore = Math.Round(avgScore, 1),
            statusDist,
            recentSessions,
            scoreDist
        });
    }
}

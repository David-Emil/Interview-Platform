using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using InterviewPlatform.Data;
using InterviewPlatform.Models;
using InterviewPlatform.Services;

namespace InterviewPlatform.Controllers;

[Route("api/sessions")]
[ApiController]
public class SessionsController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly AiService _ai;
    private readonly NotificationService _notify;

    public SessionsController(AppDbContext db, AiService ai, NotificationService notify)
    {
        _db = db;
        _ai = ai;
        _notify = notify;
    }

    [HttpGet]
    public async Task<IActionResult> GetAll([FromQuery] string? status)
    {
        var q = _db.Sessions
            .Include(s => s.Candidate)
            .AsQueryable();
        if (!string.IsNullOrEmpty(status)) q = q.Where(s => s.Status == status);
        var list = await q.OrderByDescending(s => s.ScheduledAt)
            .Select(s => new
            {
                s.Id, s.RoomId, s.JobRole, s.Status, s.ScheduledAt,
                s.StartedAt, s.EndedAt, s.OverallScore,
                Candidate = new { s.Candidate.Id, s.Candidate.FullName, s.Candidate.Email }
            }).ToListAsync();
        return Ok(list);
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> Get(int id)
    {
        var s = await _db.Sessions
            .Include(x => x.Candidate)
            .Include(x => x.Questions)
            .Include(x => x.ChatMessages)
            .FirstOrDefaultAsync(x => x.Id == id);
        if (s == null) return NotFound();
        return Ok(s);
    }

    [HttpGet("room/{roomId}")]
    public async Task<IActionResult> GetByRoom(string roomId)
    {
        var s = await _db.Sessions
            .Include(x => x.Candidate)
            .Include(x => x.Questions)
            .FirstOrDefaultAsync(x => x.RoomId == roomId);
        if (s == null) return NotFound();
        return Ok(s);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateSessionDto dto)
    {
        var candidate = await _db.Candidates.FindAsync(dto.CandidateId);
        if (candidate == null) return BadRequest("Candidate not found.");

        var session = new InterviewSession
        {
            CandidateId = dto.CandidateId,
            JobRole = dto.JobRole,
            ScheduledAt = dto.ScheduledAt,
            Status = "Scheduled"
        };
        _db.Sessions.Add(session);
        await _db.SaveChangesAsync();

        // Generate AI questions
        var questions = await _ai.GenerateQuestionsAsync(candidate.CvText, dto.JobRole, session.Id);
        _db.Questions.AddRange(questions);
        await _db.SaveChangesAsync();

        candidate.Status = "Invited";
        await _db.SaveChangesAsync();

        await _notify.SendAsync(
            "Interview Scheduled",
            $"Interview for {candidate.FullName} ({dto.JobRole}) scheduled for {dto.ScheduledAt:g}.",
            "success",
            $"/room/{session.RoomId}");

        return Ok(new { session.Id, session.RoomId, session.Status, QuestionsGenerated = questions.Count });
    }

    [HttpPost("{id}/score")]
    public async Task<IActionResult> Score(int id)
    {
        var session = await _db.Sessions
            .Include(s => s.Candidate)
            .Include(s => s.Questions)
            .FirstOrDefaultAsync(s => s.Id == id);
        if (session == null) return NotFound();

        var (overall, summary, qScores) = await _ai.ScoreInterviewAsync(session);

        session.OverallScore = overall;
        session.ScoringSummary = summary;
        session.Status = "Completed";
        session.EndedAt ??= DateTime.UtcNow;

        for (int i = 0; i < Math.Min(qScores.Count, session.Questions.Count); i++)
        {
            session.Questions[i].Score = qScores[i].score;
            session.Questions[i].AiFeedback = qScores[i].feedback;
        }

        session.Candidate.Status = "Scored";
        await _db.SaveChangesAsync();

        await _notify.SendAsync(
            "Interview Scored",
            $"{session.Candidate.FullName} scored {overall}/100 for {session.JobRole}.",
            overall >= 70 ? "success" : "warning",
            $"/admin#session-{session.Id}");

        return Ok(new { overall, summary });
    }

    [HttpPost("{id}/transcribe")]
    public async Task<IActionResult> Transcribe(int id, [FromForm] TranscribeDto dto)
    {
        var question = await _db.Questions.FindAsync(dto.QuestionId);
        if (question == null) return NotFound();

        if (dto.Audio != null && dto.Audio.Length > 0)
        {
            using var ms = new MemoryStream();
            await dto.Audio.CopyToAsync(ms);
            var text = await _ai.TranscribeAudioAsync(ms.ToArray());
            question.TranscribedAnswer = text;
            await _db.SaveChangesAsync();
            return Ok(new { text });
        }
        return BadRequest("No audio provided.");
    }

    [HttpGet("{id}/followup")]
    public async Task<IActionResult> FollowUp(int id, [FromQuery] int questionId)
    {
        var session = await _db.Sessions.FindAsync(id);
        var question = await _db.Questions.FindAsync(questionId);
        if (session == null || question == null) return NotFound();

        var answer = question.TranscribedAnswer ?? question.CandidateAnswer ?? "";
        var followUp = await _ai.GetFollowUpQuestionAsync(session.JobRole, question.QuestionText, answer);
        return Ok(new { followUp });
    }

    // Direct REST status update — used by interviewer when opening room,
    // ensures the DB is updated so candidate polling always detects Live status.
    [HttpPut("{id}/status")]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] UpdateSessionStatusDto dto)
    {
        var session = await _db.Sessions.FindAsync(id);
        if (session == null) return NotFound();

        session.Status = dto.Status;
        if (dto.Status == "Live" && session.StartedAt == null)
            session.StartedAt = DateTime.UtcNow;
        if (dto.Status == "Completed" && session.EndedAt == null)
            session.EndedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return Ok(new { session.Id, session.Status });
    }
}

public record CreateSessionDto(int CandidateId, string JobRole, DateTime ScheduledAt);
public record TranscribeDto(int QuestionId, IFormFile? Audio);
public record UpdateSessionStatusDto(string Status);

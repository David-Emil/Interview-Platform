namespace InterviewPlatform.Models;

public class Candidate
{
    public int Id { get; set; }
    public string FullName { get; set; } = "";
    public string Email { get; set; } = "";
    public string Phone { get; set; } = "";
    public string CvFileName { get; set; } = "";
    public string CvText { get; set; } = "";
    public DateTime UploadedAt { get; set; } = DateTime.UtcNow;
    public string Status { get; set; } = "Pending"; // Pending, Invited, Interviewing, Scored, Rejected, Hired
    public List<InterviewSession> Sessions { get; set; } = new();
}

public class InterviewSession
{
    public int Id { get; set; }
    public int CandidateId { get; set; }
    public Candidate Candidate { get; set; } = null!;
    public string JobRole { get; set; } = "";
    public string RoomId { get; set; } = Guid.NewGuid().ToString("N")[..8].ToUpper();
    public DateTime ScheduledAt { get; set; }
    public DateTime? StartedAt { get; set; }
    public DateTime? EndedAt { get; set; }
    public string Status { get; set; } = "Scheduled"; // Scheduled, Live, Completed, Cancelled
    public int? OverallScore { get; set; }
    public string? ScoringSummary { get; set; }
    public string? RecordingPath { get; set; }
    public List<InterviewQuestion> Questions { get; set; } = new();
    public List<ChatMessage> ChatMessages { get; set; } = new();
}

public class InterviewQuestion
{
    public int Id { get; set; }
    public int SessionId { get; set; }
    public InterviewSession Session { get; set; } = null!;
    public int OrderIndex { get; set; }
    public string QuestionText { get; set; } = "";
    public string Category { get; set; } = ""; // Technical, Behavioral, Situational, HR
    public string? CandidateAnswer { get; set; }
    public string? TranscribedAnswer { get; set; }
    public int? Score { get; set; } // 1-10
    public string? AiFeedback { get; set; }
}

public class ChatMessage
{
    public int Id { get; set; }
    public int SessionId { get; set; }
    public InterviewSession Session { get; set; } = null!;
    public string Sender { get; set; } = ""; // "Interviewer", "Candidate", "AI"
    public string Content { get; set; } = "";
    public DateTime SentAt { get; set; } = DateTime.UtcNow;
}

public class Notification
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    public string Message { get; set; } = "";
    public string Type { get; set; } = "info"; // info, success, warning, danger
    public bool IsRead { get; set; } = false;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public string? Link { get; set; }
}

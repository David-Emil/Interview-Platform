using Microsoft.EntityFrameworkCore;
using InterviewPlatform.Data;
using InterviewPlatform.Hubs;
using InterviewPlatform.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<AppDbContext>(o =>
    o.UseSqlite(builder.Configuration.GetConnectionString("Default") ?? "Data Source=interview.db"));

builder.Services.AddControllers()
    .AddJsonOptions(o => {
        o.JsonSerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase;
        o.JsonSerializerOptions.ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles;
        o.JsonSerializerOptions.DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull;
    });
builder.Services.AddSignalR();
builder.Services.AddHttpClient("openai");
builder.Services.AddScoped<AiService>();
builder.Services.AddScoped<CvParserService>();
builder.Services.AddScoped<NotificationService>();

builder.Services.AddCors(o => o.AddDefaultPolicy(p =>
    p.AllowAnyOrigin().AllowAnyMethod().AllowAnyHeader()));

var app = builder.Build();

// Auto-migrate
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.EnsureCreated();
    SeedDemoData(db);
}

app.UseCors();
app.UseStaticFiles();
app.MapControllers();
app.MapHub<InterviewHub>("/hubs/interview");

// Candidate room page — served at /room/{roomId}
app.MapGet("/room/{roomId}", async (HttpContext context, IWebHostEnvironment env) =>
{
    var file = Path.Combine(env.WebRootPath, "room.html");
    context.Response.ContentType = "text/html";
    await context.Response.SendFileAsync(file);
});

// Admin SPA fallback
app.MapFallbackToFile("index.html");

app.Run();

static void SeedDemoData(AppDbContext db)
{
    if (db.Candidates.Any()) return;

    var candidates = new[]
    {
        new InterviewPlatform.Models.Candidate { FullName = "Sarah Al-Rashidi", Email = "sarah@example.com", Phone = "+20 100 123 4567", Status = "Scored", CvFileName = "demo.pdf", CvText = "Senior Software Engineer with 7 years experience in .NET, Azure, React. Led teams of 8. Agile champion. Contributions to open-source." },
        new InterviewPlatform.Models.Candidate { FullName = "Mohamed Hassan", Email = "m.hassan@example.com", Phone = "+20 111 987 6543", Status = "Invited", CvFileName = "demo.pdf", CvText = "Full-stack developer, 4 years, proficient in Node.js, Vue.js, PostgreSQL. AWS certified." },
        new InterviewPlatform.Models.Candidate { FullName = "Nour Ibrahim", Email = "nour.ibrahim@example.com", Phone = "+20 122 555 0101", Status = "Pending", CvFileName = "demo.pdf", CvText = "Junior developer fresh from university. Python, Django, React. Good problem-solving skills." },
        new InterviewPlatform.Models.Candidate { FullName = "Ahmed Farouk", Email = "ahmed.f@example.com", Phone = "+20 100 777 8888", Status = "Hired", CvFileName = "demo.pdf", CvText = "10 years backend architect. Java Spring, Microservices, Kubernetes, CI/CD expert." },
        new InterviewPlatform.Models.Candidate { FullName = "Layla Mostafa", Email = "layla.m@example.com", Phone = "+20 115 333 4455", Status = "Scoring", CvFileName = "demo.pdf", CvText = "Data Engineer, 5 years. Python, Spark, Kafka, dbt, BigQuery. Strong analytical skills." },
    };
    db.Candidates.AddRange(candidates);
    db.SaveChanges();

    var session1 = new InterviewPlatform.Models.InterviewSession
    {
        CandidateId = candidates[0].Id,
        JobRole = "Senior .NET Engineer",
        ScheduledAt = DateTime.UtcNow.AddHours(-2),
        StartedAt = DateTime.UtcNow.AddHours(-2),
        EndedAt = DateTime.UtcNow.AddHours(-1),
        Status = "Completed",
        OverallScore = 87,
        ScoringSummary = "Exceptional candidate. Deep .NET knowledge, clear communication, strong leadership examples."
    };
    var session2 = new InterviewPlatform.Models.InterviewSession
    {
        CandidateId = candidates[1].Id,
        JobRole = "Full-Stack Developer",
        ScheduledAt = DateTime.UtcNow.AddHours(1),
        Status = "Scheduled"
    };
    db.Sessions.AddRange(session1, session2);
    db.SaveChanges();

    db.Questions.AddRange(
        new() { SessionId = session1.Id, OrderIndex = 0, QuestionText = "Tell me about your .NET experience.", Category = "Technical", CandidateAnswer = "7 years of deep .NET work, from Framework 4.5 to .NET 8.", Score = 9, AiFeedback = "Excellent depth and breadth demonstrated." },
        new() { SessionId = session1.Id, OrderIndex = 1, QuestionText = "Describe a time you led a team through a critical deadline.", Category = "Behavioral", CandidateAnswer = "Led a 6-person team to deliver a banking system in 3 months.", Score = 8, AiFeedback = "Strong leadership narrative with measurable outcome." }
    );

    db.Notifications.AddRange(
        new() { Title = "Platform Ready", Message = "InterviewAI is configured and ready to use.", Type = "success", CreatedAt = DateTime.UtcNow.AddMinutes(-5) },
        new() { Title = "Demo Data Loaded", Message = "Sample candidates and sessions have been created.", Type = "info", CreatedAt = DateTime.UtcNow.AddMinutes(-4) }
    );
    db.SaveChanges();
}

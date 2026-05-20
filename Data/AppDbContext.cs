using Microsoft.EntityFrameworkCore;
using InterviewPlatform.Models;

namespace InterviewPlatform.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<Candidate> Candidates => Set<Candidate>();
    public DbSet<InterviewSession> Sessions => Set<InterviewSession>();
    public DbSet<InterviewQuestion> Questions => Set<InterviewQuestion>();
    public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();
    public DbSet<Notification> Notifications => Set<Notification>();

    protected override void OnModelCreating(ModelBuilder mb)
    {
        mb.Entity<Candidate>().HasIndex(c => c.Email).IsUnique();
        mb.Entity<InterviewSession>().HasIndex(s => s.RoomId).IsUnique();
    }
}

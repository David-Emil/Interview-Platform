using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using InterviewPlatform.Data;
using InterviewPlatform.Models;
using InterviewPlatform.Services;

namespace InterviewPlatform.Controllers;

[Route("api/candidates")]
[ApiController]
public class CandidatesController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly CvParserService _parser;
    private readonly NotificationService _notify;
    private readonly IWebHostEnvironment _env;

    public CandidatesController(AppDbContext db, CvParserService parser,
        NotificationService notify, IWebHostEnvironment env)
    {
        _db = db;
        _parser = parser;
        _notify = notify;
        _env = env;
    }

    [HttpGet]
    public async Task<IActionResult> GetAll([FromQuery] string? status, [FromQuery] string? search)
    {
        var q = _db.Candidates.AsQueryable();
        if (!string.IsNullOrEmpty(status)) q = q.Where(c => c.Status == status);
        if (!string.IsNullOrEmpty(search)) q = q.Where(c => c.FullName.Contains(search) || c.Email.Contains(search));
        var items = await q.OrderByDescending(c => c.UploadedAt)
            .Select(c => new { c.Id, c.FullName, c.Email, c.Phone, c.Status, c.UploadedAt, c.CvFileName })
            .ToListAsync();
        return Ok(items);
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> Get(int id)
    {
        var c = await _db.Candidates
            .Include(x => x.Sessions).ThenInclude(s => s.Questions)
            .FirstOrDefaultAsync(x => x.Id == id);
        if (c == null) return NotFound();
        return Ok(c);
    }

    [HttpPost("upload")]
    public async Task<IActionResult> Upload([FromForm] UploadCvDto dto)
    {
        if (dto.CvFile == null || dto.CvFile.Length == 0)
            return BadRequest("No file uploaded.");

        var ext = Path.GetExtension(dto.CvFile.FileName).ToLower();
        if (ext is not (".pdf" or ".docx" or ".txt"))
            return BadRequest("Only PDF, DOCX, and TXT files are accepted.");

        // Save file
        var uploads = Path.Combine(_env.WebRootPath, "uploads");
        Directory.CreateDirectory(uploads);
        var fileName = $"{Guid.NewGuid()}{ext}";
        var filePath = Path.Combine(uploads, fileName);
        await using (var fs = new FileStream(filePath, FileMode.Create))
            await dto.CvFile.CopyToAsync(fs);

        // Extract text
        var cvText = _parser.ExtractText(filePath);

        var candidate = new Candidate
        {
            FullName = dto.FullName,
            Email = dto.Email,
            Phone = dto.Phone ?? "",
            CvFileName = fileName,
            CvText = cvText,
            Status = "Pending"
        };
        _db.Candidates.Add(candidate);
        await _db.SaveChangesAsync();

        await _notify.SendAsync(
            "New Candidate Applied",
            $"{candidate.FullName} uploaded their CV for review.",
            "info",
            $"/admin#candidate-{candidate.Id}");

        return Ok(new { candidate.Id, candidate.FullName, candidate.Email, candidate.Status });
    }

    [HttpPut("{id}/status")]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] UpdateStatusDto dto)
    {
        var c = await _db.Candidates.FindAsync(id);
        if (c == null) return NotFound();
        c.Status = dto.Status;
        await _db.SaveChangesAsync();
        return Ok(new { c.Id, c.Status });
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(int id)
    {
        var c = await _db.Candidates.FindAsync(id);
        if (c == null) return NotFound();
        _db.Candidates.Remove(c);
        await _db.SaveChangesAsync();
        return NoContent();
    }
}

public record UploadCvDto(string FullName, string Email, string? Phone, IFormFile? CvFile);
public record UpdateStatusDto(string Status);

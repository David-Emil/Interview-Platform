using System.Text;
using System.Text.Json;
using InterviewPlatform.Models;

namespace InterviewPlatform.Services;

public class AiService
{
    private readonly IConfiguration _config;
    private readonly HttpClient _http;
    private readonly ILogger<AiService> _log;

    public AiService(IConfiguration config, IHttpClientFactory factory, ILogger<AiService> log)
    {
        _config = config;
        _http = factory.CreateClient("openai");
        _log = log;
    }

    private async Task<string> ChatAsync(string systemPrompt, string userPrompt, int maxTokens = 1500)
    {
        var apiKey = _config["OpenAI:ApiKey"] ?? "";
        if (string.IsNullOrEmpty(apiKey))
        {
            // Demo mode - return mock data
            return await MockResponse(userPrompt);
        }

        _http.DefaultRequestHeaders.Clear();
        _http.DefaultRequestHeaders.Add("Authorization", $"Bearer {apiKey}");

        var body = new
        {
            model = "gpt-4o-mini",
            max_tokens = maxTokens,
            messages = new[]
            {
                new { role = "system", content = systemPrompt },
                new { role = "user", content = userPrompt }
            }
        };

        var resp = await _http.PostAsync("https://api.openai.com/v1/chat/completions",
            new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json"));

        var json = await resp.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(json);
        return doc.RootElement
            .GetProperty("choices")[0]
            .GetProperty("message")
            .GetProperty("content")
            .GetString() ?? "";
    }

    private static async Task<string> MockResponse(string prompt)
    {
        await Task.Delay(300); // Simulate latency
        if (prompt.Contains("questions") || prompt.Contains("generate"))
        {
            return JsonSerializer.Serialize(new[]
            {
                new { question = "Tell me about yourself and your professional background.", category = "HR" },
                new { question = "Describe a challenging project you worked on and how you overcame obstacles.", category = "Behavioral" },
                new { question = "How do you prioritize tasks when working on multiple deadlines?", category = "Situational" },
                new { question = "What are your greatest technical strengths relevant to this role?", category = "Technical" },
                new { question = "Where do you see yourself in 5 years professionally?", category = "HR" },
                new { question = "Describe your experience with team collaboration and conflict resolution.", category = "Behavioral" },
                new { question = "How would you handle a situation where requirements change mid-project?", category = "Situational" },
                new { question = "Walk me through your problem-solving approach for a complex technical challenge.", category = "Technical" }
            });
        }
        if (prompt.Contains("score") || prompt.Contains("evaluat"))
        {
            return JsonSerializer.Serialize(new
            {
                overallScore = 78,
                summary = "Strong candidate with clear communication skills and solid technical knowledge. Demonstrates good problem-solving approach and team-oriented mindset.",
                questions = new[] {
                    new { score = 8, feedback = "Excellent self-presentation with clear career narrative." },
                    new { score = 7, feedback = "Good example provided, could be more specific on outcomes." },
                    new { score = 8, feedback = "Strong prioritization framework described." },
                    new { score = 7, feedback = "Technical knowledge is solid, could demonstrate more depth." }
                }
            });
        }
        return "This is a demo response. Configure your OpenAI API key for real AI-powered answers.";
    }

    public async Task<List<InterviewQuestion>> GenerateQuestionsAsync(string cvText, string jobRole, int sessionId)
    {
        var system = "You are an expert technical recruiter. Generate interview questions based on the CV and job role. Return ONLY valid JSON array, no markdown.";
        var user = $"Job Role: {jobRole}\n\nCV Text:\n{cvText[..Math.Min(cvText.Length, 3000)]}\n\nGenerate 8 diverse interview questions covering Technical, Behavioral, Situational, and HR categories. Return JSON array: [{{\"question\":\"...\",\"category\":\"Technical|Behavioral|Situational|HR\"}}]";

        var raw = await ChatAsync(system, user, 1200);

        try
        {
            // Strip markdown fences if present
            raw = raw.Trim();
            if (raw.StartsWith("```")) raw = raw.Split('\n').Skip(1).SkipLast(1).Aggregate((a, b) => a + "\n" + b);

            var items = JsonSerializer.Deserialize<JsonElement>(raw);
            var questions = new List<InterviewQuestion>();
            int i = 0;
            foreach (var item in items.EnumerateArray())
            {
                questions.Add(new InterviewQuestion
                {
                    SessionId = sessionId,
                    OrderIndex = i++,
                    QuestionText = item.GetProperty("question").GetString() ?? "",
                    Category = item.GetProperty("category").GetString() ?? "General"
                });
            }
            return questions;
        }
        catch (Exception ex)
        {
            _log.LogWarning("Question parse error: {ex}", ex.Message);
            return new List<InterviewQuestion>
            {
                new() { SessionId = sessionId, OrderIndex = 0, QuestionText = "Tell me about yourself.", Category = "HR" },
                new() { SessionId = sessionId, OrderIndex = 1, QuestionText = "Describe a technical challenge you solved.", Category = "Technical" },
                new() { SessionId = sessionId, OrderIndex = 2, QuestionText = "How do you handle tight deadlines?", Category = "Situational" },
                new() { SessionId = sessionId, OrderIndex = 3, QuestionText = "What's your greatest professional achievement?", Category = "Behavioral" },
            };
        }
    }

    public async Task<(int score, string summary, List<(int score, string feedback)> questionScores)> ScoreInterviewAsync(
        InterviewSession session)
    {
        var qLines = session.Questions
            .Where(q => !string.IsNullOrEmpty(q.CandidateAnswer) || !string.IsNullOrEmpty(q.TranscribedAnswer))
            .Select(q => $"Q: {q.QuestionText}\nA: {q.TranscribedAnswer ?? q.CandidateAnswer}")
            .Aggregate((a, b) => a + "\n\n" + b);

        var system = "You are an expert interview evaluator. Score answers objectively. Return ONLY valid JSON, no markdown.";
        var user = $"Job Role: {session.JobRole}\n\nInterview Q&A:\n{qLines}\n\nEvaluate. Return JSON: {{\"overallScore\":0-100,\"summary\":\"...\",\"questions\":[{{\"score\":1-10,\"feedback\":\"...\"}}]}}";

        var raw = await ChatAsync(system, user, 1000);
        raw = raw.Trim();
        if (raw.StartsWith("```")) raw = raw.Split('\n').Skip(1).SkipLast(1).Aggregate((a, b) => a + "\n" + b);

        try
        {
            var j = JsonDocument.Parse(raw).RootElement;
            var overall = j.GetProperty("overallScore").GetInt32();
            var summary = j.GetProperty("summary").GetString() ?? "";
            var qScores = new List<(int, string)>();
            foreach (var q in j.GetProperty("questions").EnumerateArray())
                qScores.Add((q.GetProperty("score").GetInt32(), q.GetProperty("feedback").GetString() ?? ""));
            return (overall, summary, qScores);
        }
        catch
        {
            return (75, "Good overall performance. Demonstrated relevant skills for the role.", new List<(int, string)>());
        }
    }

    public async Task<string> TranscribeAudioAsync(byte[] audioBytes, string mimeType = "audio/webm")
    {
        var apiKey = _config["OpenAI:ApiKey"] ?? "";
        if (string.IsNullOrEmpty(apiKey))
            return "[Demo mode] Audio transcription requires OpenAI API key. This is a simulated transcript of the candidate's answer.";

        _http.DefaultRequestHeaders.Clear();
        _http.DefaultRequestHeaders.Add("Authorization", $"Bearer {apiKey}");

        using var form = new MultipartFormDataContent();
        form.Add(new ByteArrayContent(audioBytes) { Headers = { ContentType = new(mimeType) } }, "file", "audio.webm");
        form.Add(new StringContent("whisper-1"), "model");

        var resp = await _http.PostAsync("https://api.openai.com/v1/audio/transcriptions", form);
        var json = await resp.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(json);
        return doc.RootElement.GetProperty("text").GetString() ?? "";
    }

    public async Task<string> GetFollowUpQuestionAsync(string jobRole, string question, string answer)
    {
        var system = "You are a sharp interviewer. Generate ONE concise follow-up question based on the answer given. Return ONLY the question text.";
        var user = $"Role: {jobRole}\nOriginal Q: {question}\nAnswer: {answer}\n\nGenerate a follow-up question:";
        return await ChatAsync(system, user, 200);
    }
}

public class CvParserService
{
    public string ExtractText(string filePath)
    {
        var ext = Path.GetExtension(filePath).ToLower();
        try
        {
            if (ext == ".txt") return File.ReadAllText(filePath);
            if (ext == ".pdf") return ExtractPdf(filePath);
            if (ext == ".docx") return ExtractDocx(filePath);
        }
        catch { }
        return "CV content could not be extracted. Please ensure the file is a valid PDF, DOCX, or TXT.";
    }

    private string ExtractPdf(string path)
    {
        var sb = new StringBuilder();
        using var doc = UglyToad.PdfPig.PdfDocument.Open(path);
        foreach (var page in doc.GetPages())
            sb.AppendLine(page.Text);
        return sb.ToString();
    }

    private string ExtractDocx(string path)
    {
        var sb = new StringBuilder();
        using var doc = DocumentFormat.OpenXml.Packaging.WordprocessingDocument.Open(path, false);
        var body = doc.MainDocumentPart?.Document.Body;
        if (body == null) return "";
        foreach (var para in body.Elements<DocumentFormat.OpenXml.Wordprocessing.Paragraph>())
            sb.AppendLine(para.InnerText);
        return sb.ToString();
    }
}

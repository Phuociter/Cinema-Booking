namespace MovieBooking.Data.Entities;

public class Snack : ISoftDeletable
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public Guid? CategoryId { get; set; }
    public SnackCategory? Category { get; set; }
    public string? ImageUrl { get; set; }
    public string? Description { get; set; }
    public DateTime? DeletedAt { get; set; }

    public ICollection<CinemaSnack> CinemaSnacks { get; set; } = new List<CinemaSnack>();
}

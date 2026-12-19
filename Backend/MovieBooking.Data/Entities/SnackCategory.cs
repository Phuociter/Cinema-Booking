namespace MovieBooking.Data.Entities;

public class SnackCategory : ISoftDeletable
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int DisplayOrder { get; set; }
    public DateTime? DeletedAt { get; set; }

    public ICollection<Snack> Snacks { get; set; } = new List<Snack>();
}

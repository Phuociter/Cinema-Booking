namespace MovieBooking.Service.DTOs;

public class SeatDto
{
    public Guid Id { get; set; }
    public Guid AuditoriumId { get; set; }
    public string Row { get; set; } = string.Empty;
    public int Number { get; set; }
    public Guid SeatTypeId { get; set; }
    public string SeatType { get; set; } = string.Empty;
    public string ColorCode { get; set; } = "#FFFFFF";
}

public class SeatTypeDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string ColorCode { get; set; } = "#FFFFFF";
    public decimal ExtraPrice { get; set; }
}
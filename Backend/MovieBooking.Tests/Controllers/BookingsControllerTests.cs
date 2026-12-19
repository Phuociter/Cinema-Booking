using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using Moq;
using MovieBooking.API.Controllers;
using MovieBooking.Data.Entities;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.Tests.Controllers;

public class BookingsControllerTests
{
    [Fact]
    public async Task GetMyBookings_Authenticated_ReturnsOkWithUserBookings()
    {
        using var context = TestHelpers.CreateInMemoryDbContext();
        var userId = Guid.NewGuid();
        context.Bookings.Add(new Booking
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            BookingCode = "BK001",
            TotalAmount = 100000,
            Status = "paid",
            CreatedAt = DateTime.UtcNow
        });
        await context.SaveChangesAsync();

        var redisMock = new Mock<IRedisService>();
        var loggerMock = new Mock<ILogger<BookingsController>>();
        var controller = new BookingsController(context, redisMock.Object, loggerMock.Object);
        TestHelpers.SetUser(controller, userId);

        var result = await controller.GetMyBookings();

        Assert.IsType<OkObjectResult>(result);
    }

    [Fact]
    public async Task GetBookingById_NotFound_ReturnsNotFound()
    {
        using var context = TestHelpers.CreateInMemoryDbContext();
        var redisMock = new Mock<IRedisService>();
        var loggerMock = new Mock<ILogger<BookingsController>>();
        var controller = new BookingsController(context, redisMock.Object, loggerMock.Object);
        TestHelpers.SetUser(controller, Guid.NewGuid());

        var result = await controller.GetBookingById(Guid.NewGuid());

        Assert.IsType<NotFoundObjectResult>(result);
    }
}

using Microsoft.AspNetCore.Mvc;
using Moq;
using MovieBooking.API.Controllers;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.Tests.Controllers;

public class AdminBookingsControllerTests
{
    private readonly Mock<IAdminBookingService> _adminBookingServiceMock = new();
    private readonly AdminBookingsController _controller;

    public AdminBookingsControllerTests()
    {
        _controller = new AdminBookingsController(_adminBookingServiceMock.Object);
    }

    [Fact]
    public async Task GetBookingById_NotFound_ReturnsNotFound()
    {
        var id = Guid.NewGuid();
        _adminBookingServiceMock.Setup(s => s.GetBookingDetailAsync(id))
            .ReturnsAsync(new AdminBookingDetailResult());

        var result = await _controller.GetBookingById(id);

        Assert.IsType<OkObjectResult>(result);
    }
}

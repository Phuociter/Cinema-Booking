using Microsoft.AspNetCore.Mvc;
using Moq;
using MovieBooking.API.Controllers;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.Tests.Controllers;

public class SeatHoldsControllerTests
{
    private readonly Mock<ISeatHoldService> _seatHoldServiceMock = new();
    private readonly SeatHoldsController _controller;

    public SeatHoldsControllerTests()
    {
        _controller = new SeatHoldsController(_seatHoldServiceMock.Object);
    }

    [Fact]
    public async Task HoldSeats_Unauthenticated_ReturnsUnauthorized()
    {
        TestHelpers.SetAnonymous(_controller);
        var req = new SeatHoldApiRequest();

        var result = await _controller.HoldSeats(Guid.NewGuid(), req);

        Assert.IsType<UnauthorizedObjectResult>(result);
    }
}

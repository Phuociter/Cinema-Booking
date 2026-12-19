using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Moq;
using MovieBooking.API.Controllers;

namespace MovieBooking.Tests.Controllers;

public class PaymentsControllerTests
{
    [Fact]
    public async Task GetPaymentStatus_BookingNotFound_ReturnsNotFound()
    {
        using var context = TestHelpers.CreateInMemoryDbContext();
        var httpFactoryMock = new Mock<IHttpClientFactory>();
        var configMock = new Mock<IConfiguration>();
        var loggerMock = new Mock<ILogger<PaymentsController>>();
        var controller = new PaymentsController(context, httpFactoryMock.Object, configMock.Object, loggerMock.Object);
        TestHelpers.SetUser(controller, Guid.NewGuid());

        var result = await controller.GetPaymentStatus(Guid.NewGuid());

        Assert.IsType<NotFoundObjectResult>(result);
    }
}

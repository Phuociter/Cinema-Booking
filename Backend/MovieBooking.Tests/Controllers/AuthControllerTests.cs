using Microsoft.AspNetCore.Mvc;
using Moq;
using MovieBooking.API.Controllers;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Interfaces;

namespace MovieBooking.Tests.Controllers;

public class AuthControllerTests
{
    private readonly Mock<IAuthService> _authServiceMock = new();
    private readonly AuthController _controller;

    public AuthControllerTests()
    {
        _controller = new AuthController(_authServiceMock.Object);
    }

    [Fact]
    public async Task Register_Valid_ReturnsStatusCodeFromService()
    {
        var req = new RegisterRequest { Email = "test@example.com", Password = "Password123!", FullName = "Tester" };
        var res = new AuthOperationResult(200, new { token = "jwt" });
        _authServiceMock.Setup(s => s.RegisterAsync(req, It.IsAny<CancellationToken>())).ReturnsAsync(res);

        var result = await _controller.Register(req, CancellationToken.None);

        var obj = Assert.IsType<ObjectResult>(result);
        Assert.Equal(200, obj.StatusCode);
    }

    [Fact]
    public async Task Login_InvalidCredentials_Returns401()
    {
        var req = new LoginRequest { Email = "test@example.com", Password = "wrong" };
        var res = new AuthOperationResult(401, new { message = "Invalid" });
        _authServiceMock.Setup(s => s.LoginAsync(req, It.IsAny<CancellationToken>())).ReturnsAsync(res);

        var result = await _controller.Login(req, CancellationToken.None);

        var obj = Assert.IsType<ObjectResult>(result);
        Assert.Equal(401, obj.StatusCode);
    }

    [Fact]
    public async Task Me_Authenticated_ReturnsOk()
    {
        var userId = Guid.NewGuid();
        TestHelpers.SetUser(_controller, userId);
        var res = new AuthOperationResult(200, new { id = userId });
        _authServiceMock.Setup(s => s.GetCurrentUserAsync(userId.ToString(), It.IsAny<CancellationToken>())).ReturnsAsync(res);

        var result = await _controller.Me(CancellationToken.None);

        var obj = Assert.IsType<ObjectResult>(result);
        Assert.Equal(200, obj.StatusCode);
    }
}

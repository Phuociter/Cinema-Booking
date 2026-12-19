using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MovieBooking.Service.DTOs;
using MovieBooking.Service.Interfaces;
using System;
using System.Threading.Tasks;

namespace MovieBooking.API.Controllers
{
    [ApiController]
    public class SnacksController : ControllerBase
    {
        private readonly ISnackService _snackService;

        // Controller giờ chỉ inject ISnackService chuẩn 3-Layer
        public SnacksController(ISnackService snackService)
        {
            _snackService = snackService;
        }

        // ==========================================
        // 0. DANH MỤC BẮP NƯỚC (PUBLIC)
        // ==========================================

        [HttpGet("api/snack-categories")]
        public async Task<IActionResult> GetAllSnackCategories()
        {
            var categories = await _snackService.GetAllSnackCategoriesAsync();
            return Ok(categories);
        }

        // ==========================================
        // 1. QUẢN LÝ DANH MỤC MASTER (ADMIN)
        // ==========================================

        [HttpGet("api/snacks")]
        public async Task<IActionResult> GetAllSnacks()
        {
            var snacks = await _snackService.GetAllSnacksAsync();
            return Ok(snacks);
        }

        [HttpPost("api/snacks")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> CreateSnack([FromBody] SnackDto snackDto)
        {
            try
            {
                var created = await _snackService.CreateSnackAsync(snackDto);
                return CreatedAtAction(nameof(GetAllSnacks), new { id = created.Id }, created);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPut("api/snacks/{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> UpdateSnack(Guid id, [FromBody] SnackDto snackDto)
        {
            try
            {
                var success = await _snackService.UpdateSnackAsync(id, snackDto);
                if (!success) return NotFound(new { message = "Không tìm thấy món hoặc món đã bị xóa." });
                return Ok(new { message = "Cập nhật thành công." });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpDelete("api/snacks/{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> DeleteSnack(Guid id)
        {
            var success = await _snackService.DeleteSnackAsync(id);
            if (!success) return NotFound(new { message = "Không tìm thấy món." });
            return Ok(new { message = "Đã xóa món thành công." });
        }


        // ==========================================
        // 2. QUẢN LÝ THỰC ĐƠN TẠI TỪNG CỤM RẠP
        // ==========================================

        [HttpGet("api/cinemas/{cinemaId}/snacks")]
        public async Task<IActionResult> GetSnacksByCinema(Guid cinemaId, [FromQuery] bool onlyAvailable = false)
        {
            // onlyAvailable = true (Dành cho Khách đặt vé) / false (Dành cho Admin quản lý)
            var snacks = await _snackService.GetSnacksByCinemaAsync(cinemaId, onlyAvailable);
            return Ok(snacks);
        }

        [HttpPost("api/cinemas/{cinemaId}/snacks")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> AddSnackToCinema(Guid cinemaId, [FromBody] AddCinemaSnackRequest request)
        {
            var success = await _snackService.AddSnackToCinemaAsync(cinemaId, request.SnackId, request.Price);
            if (!success) return BadRequest(new { message = "Món này đã tồn tại trong rạp hoặc dữ liệu không hợp lệ." });
            return Ok(new { message = "Thêm món vào rạp thành công." });
        }

        [HttpPut("api/cinemas/{cinemaId}/snacks/{snackId}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> UpdateCinemaSnack(Guid cinemaId, Guid snackId, [FromBody] UpdateCinemaSnackRequest request)
        {
            // API này gánh luôn 2 nhiệm vụ: Sửa giá VÀ Ẩn/Hiện món (thay cho chức năng Xóa cứng cũ)
            var success = await _snackService.UpdateCinemaSnackAsync(cinemaId, snackId, request.Price, request.IsAvailable);
            if (!success) return NotFound(new { message = "Không tìm thấy món này tại rạp." });
            return Ok(new { message = "Cập nhật thông tin và trạng thái thành công." });
        }

        // ==========================================
        // YÊU CẦU TASK: ĐÃ LOẠI BỎ HTTP DELETE
        // Tuyệt đối không xóa cứng dữ liệu để tránh làm đứt gãy lịch sử hóa đơn đặt vé.
        // Chức năng xóa đã được thay bằng cập nhật trạng thái IsAvailable = false ở hàm HttpPut phía trên.
        // ==========================================
    }

    // ==========================================
    // CÁC LỚP MODEL HỖ TRỢ NHẬN DATA TỪ FRONTEND
    // ==========================================
    public class AddCinemaSnackRequest
    {
        public Guid SnackId { get; set; }
        public decimal Price { get; set; }
    }

    public class UpdateCinemaSnackRequest
    {
        public decimal Price { get; set; }
        public bool IsAvailable { get; set; }
    }
}
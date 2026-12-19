using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MovieBooking.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddCitiesSnackCategoriesUserFavorites : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "category_id",
                table: "snacks",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "city_id",
                table: "cinemas",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "cities",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    code = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false, defaultValueSql: "now()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_cities", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "snack_categories",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    description = table.Column<string>(type: "text", nullable: true),
                    display_order = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    deleted_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_snack_categories", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "user_favorites",
                columns: table => new
                {
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    movie_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false, defaultValueSql: "now()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_user_favorites", x => new { x.user_id, x.movie_id });
                    table.ForeignKey(
                        name: "FK_user_favorites_movies_movie_id",
                        column: x => x.movie_id,
                        principalTable: "movies",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_user_favorites_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_snacks_category_id",
                table: "snacks",
                column: "category_id");

            migrationBuilder.CreateIndex(
                name: "IX_cinemas_city_id",
                table: "cinemas",
                column: "city_id");

            migrationBuilder.CreateIndex(
                name: "IX_cities_code",
                table: "cities",
                column: "code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_cities_name",
                table: "cities",
                column: "name",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_snack_categories_deleted_at",
                table: "snack_categories",
                column: "deleted_at");

            migrationBuilder.CreateIndex(
                name: "IX_snack_categories_name",
                table: "snack_categories",
                column: "name",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_user_favorites_movie_id",
                table: "user_favorites",
                column: "movie_id");

            migrationBuilder.AddForeignKey(
                name: "FK_cinemas_cities_city_id",
                table: "cinemas",
                column: "city_id",
                principalTable: "cities",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_snacks_snack_categories_category_id",
                table: "snacks",
                column: "category_id",
                principalTable: "snack_categories",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_cinemas_cities_city_id",
                table: "cinemas");

            migrationBuilder.DropForeignKey(
                name: "FK_snacks_snack_categories_category_id",
                table: "snacks");

            migrationBuilder.DropTable(
                name: "cities");

            migrationBuilder.DropTable(
                name: "snack_categories");

            migrationBuilder.DropTable(
                name: "user_favorites");

            migrationBuilder.DropIndex(
                name: "IX_snacks_category_id",
                table: "snacks");

            migrationBuilder.DropIndex(
                name: "IX_cinemas_city_id",
                table: "cinemas");

            migrationBuilder.DropColumn(
                name: "category_id",
                table: "snacks");

            migrationBuilder.DropColumn(
                name: "city_id",
                table: "cinemas");
        }
    }
}

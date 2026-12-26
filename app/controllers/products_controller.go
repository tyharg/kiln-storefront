package controllers

import (
	"github.com/tyharg/kiln"
	"github.com/tyharg/kiln-storefront/app/services"
	"strconv"
)

type ProductsController struct{ Catalog *services.Catalog }

func (c *ProductsController) Index(ctx *kiln.Context, in services.Search) ([]services.Piece, error) {
	return c.Catalog.List(ctx, in)
}
func (c *ProductsController) Show(ctx *kiln.Context, _ kiln.Empty) (services.Piece, error) {
	return c.Catalog.Show(ctx, ctx.Request.PathValue("id"))
}

// Policy: admin
func (c *ProductsController) Create(ctx *kiln.Context, in services.Piece) (services.Piece, error) {
	return c.Catalog.Save(ctx, 0, in)
}

// Policy: admin
func (c *ProductsController) Update(ctx *kiln.Context, in services.Piece) (services.Piece, error) {
	id, e := strconv.Atoi(ctx.Request.PathValue("id"))
	if e != nil || id < 1 {
		return services.Piece{}, kiln.Fail(400, "Invalid id")
	}
	return c.Catalog.Save(ctx, id, in)
}

// Policy: admin
func (c *ProductsController) Delete(ctx *kiln.Context, _ kiln.Empty) (kiln.Empty, error) {
	id, _ := strconv.Atoi(ctx.Request.PathValue("id"))
	return kiln.Empty{}, c.Catalog.Archive(ctx, id)
}

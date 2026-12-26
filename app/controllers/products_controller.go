package controllers

import (
	"github.com/tyharg/kiln"
	"github.com/tyharg/kiln-storefront/app/services"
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
	return c.Catalog.Create(ctx, in)
}

// Policy: admin
func (c *ProductsController) Update(ctx *kiln.Context, in services.ProductPatch) (services.Piece, error) {
	id, e := ctx.PositiveID("id")
	if e != nil {
		return services.Piece{}, e
	}
	return c.Catalog.Update(ctx, id, in)
}

// Policy: admin
func (c *ProductsController) Delete(ctx *kiln.Context, _ kiln.Empty) (kiln.Empty, error) {
	id, e := ctx.PositiveID("id")
	if e != nil {
		return kiln.Empty{}, e
	}
	return kiln.Empty{}, c.Catalog.Archive(ctx, id)
}

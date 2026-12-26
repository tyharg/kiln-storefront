package controllers

import (
	"github.com/tyharg/kiln"
	"github.com/tyharg/kiln-storefront/app/services"
)

type RecommendationsController struct{ Catalog *services.Catalog }

func (c *RecommendationsController) Show(ctx *kiln.Context, _ kiln.Empty) ([]services.Piece, error) {
	return c.Catalog.Related(ctx, ctx.Request.PathValue("id"))
}

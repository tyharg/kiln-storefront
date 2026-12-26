package controllers

import (
	"github.com/tyharg/kiln"
	"github.com/tyharg/kiln-storefront/app/services"
)

type OrdersController struct{ Orders *services.Orders }

// Policy: user
func (c *OrdersController) Index(ctx *kiln.Context, _ kiln.Empty) ([]services.Receipt, error) {
	return c.Orders.History(ctx, ctx.User.ID)
}

// Policy: user
func (c *OrdersController) Create(ctx *kiln.Context, in services.Checkout) (services.Receipt, error) {
	return c.Orders.Place(ctx, ctx.User.ID, in.Key)
}

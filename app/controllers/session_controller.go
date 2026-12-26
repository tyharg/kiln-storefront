package controllers

import (
	"github.com/tyharg/kiln"
	"github.com/tyharg/kiln-storefront/app/services"
	"net/http"
)

type SessionController struct {
	Accounts *services.Accounts
	Orders   *services.Orders
}

func (c *SessionController) Index(ctx *kiln.Context, _ kiln.Empty) (kiln.Identity, error) {
	return ctx.User, nil
}
func (c *SessionController) Create(ctx *kiln.Context, in services.Login) (kiln.Identity, error) {
	u, e := c.Accounts.Verify(ctx, in)
	if e != nil {
		return u, e
	}
	if cookie, e := ctx.Request.Cookie("guest"); e == nil && cookie.Value != "" {
		if e := c.Orders.MergeGuest(ctx, cookie.Value, u.ID); e != nil {
			return kiln.Identity{}, e
		}
		http.SetCookie(ctx.Writer, &http.Cookie{Name: "guest", Path: "/", MaxAge: -1})
	}
	return u, ctx.Login(u)
}
func (c *SessionController) Patch(ctx *kiln.Context, _ kiln.Empty) (kiln.Empty, error) {
	return kiln.Empty{}, ctx.Logout()
}

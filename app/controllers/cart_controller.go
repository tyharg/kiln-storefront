package controllers

import (
	"crypto/rand"
	"github.com/tyharg/kiln"
	"github.com/tyharg/kiln-storefront/app/services"
	"net/http"
	"os"
)

type CartController struct{ Orders *services.Orders }

func guest(ctx *kiln.Context, create bool) string {
	if ctx.User.ID != "" {
		return ctx.User.ID
	}
	if cookie, e := ctx.Request.Cookie("guest"); e == nil {
		return "guest:" + cookie.Value
	}
	if !create {
		return "guest:empty"
	}
	key := rand.Text()
	http.SetCookie(ctx.Writer, &http.Cookie{Name: "guest", Value: key, Path: "/", HttpOnly: true, Secure: os.Getenv("KILN_ENV") == "production", SameSite: http.SameSiteLaxMode, MaxAge: 604800})
	return "guest:" + key
}
func (c *CartController) Index(ctx *kiln.Context, _ kiln.Empty) (services.Cart, error) {
	return c.Orders.Bag(ctx, guest(ctx, false))
}
func (c *CartController) Create(ctx *kiln.Context, in services.Change) (services.Cart, error) {
	return c.Orders.Change(ctx, guest(ctx, true), in)
}

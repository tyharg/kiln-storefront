package services

import (
	"context"
	"github.com/tyharg/kiln"
	"github.com/tyharg/kiln-storefront/ent"
	"github.com/tyharg/kiln-storefront/ent/account"
	"golang.org/x/crypto/bcrypt"
	"strings"
	"time"
)

type Accounts struct {
	DB  *ent.Client
	App *kiln.App
}
type Login struct {
	Email    string `json:"email" validate:"required,max=150"`
	Password string `json:"password" validate:"required,max=72"`
}

func (s *Accounts) Verify(ctx context.Context, in Login) (kiln.Identity, error) {
	email := strings.ToLower(strings.TrimSpace(in.Email))
	if err := s.App.Limit(ctx, "login:"+email, 20, time.Minute); err != nil {
		return kiln.Identity{}, err
	}
	u, e := s.DB.Account.Query().Where(account.Email(email)).Only(ctx)
	if e != nil && !ent.IsNotFound(e) {
		return kiln.Identity{}, e
	}
	if e != nil || bcrypt.CompareHashAndPassword([]byte(u.Password), []byte(in.Password)) != nil {
		return kiln.Identity{}, kiln.Fail(401, "Check your email and password")
	}
	return kiln.Identity{ID: email, Role: u.Role}, nil
}

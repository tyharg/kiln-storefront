package services

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"github.com/tyharg/kiln"
	"go.mongodb.org/mongo-driver/v2/bson"
	"golang.org/x/crypto/bcrypt"
	"os"
)

func Configure(a *kiln.App) {
	a.Jobs["order.placed"] = func(ctx context.Context, eventID int64, data json.RawMessage) error {
		var id int
		if e := json.Unmarshal(data, &id); e != nil {
			return e
		}
		_, err := a.DB.ExecContext(ctx, "UPDATE purchases SET confirmed=true WHERE id=$1", id)
		return err
	}
}
func Seed(ctx context.Context, a *kiln.App) error {
	if os.Getenv("KILN_ENV") == "production" {
		return errors.New("demo seed is disabled in production")
	}
	catalog := []Piece{
		{0, "Loop Mug", "loop-mug", "Tableware", "A generous handle and a deep cobalt glaze. The rim is brushed by hand, leaving a fine line of warm, exposed clay.", 4200, 18, 0},
		{0, "Ember Vase", "ember-vase", "Vessels", "A low, rounded vessel in burnished red clay. A narrow neck holds a single stem or a handful of dried grasses.", 8600, 9, 1},
		{0, "Salt Bowl", "salt-bowl", "Tableware", "An ivory glaze settles into the flecks of the stoneware. A raised foot and an open profile make this a generous bowl for pasta.", 5400, 21, 2},
		{0, "Grove Pitcher", "grove-pitcher", "Vessels", "An olive-green pouring jug with a pulled handle and a bare clay foot. A soft lip guides the water to a clean pour.", 9800, 7, 3},
		{0, "Reed Tumbler", "reed-tumbler", "Tableware", "Vertical flutes catch the light through a honey glaze. Thrown in a low shape that fits comfortably in one hand.", 3400, 14, 4},
		{0, "Orbit Vessel", "orbit-vessel", "Vessels", "A sculptural ring of dark, iron-rich stoneware. The satin-black surface picks up a quiet sheen along its curves.", 12800, 5, 5}}
	if err := kiln.Transaction(ctx, a.DB, func(tx *sql.Tx) error {
		for _, p := range catalog {
			if _, err := tx.ExecContext(ctx, `INSERT INTO products(name,slug,category,description,price,stock,image,active)VALUES($1,$2,$3,$4,$5,$6,$7,true) ON CONFLICT(slug) DO NOTHING`, p.Name, p.Slug, p.Category, p.Description, p.Price, p.Stock, p.Image); err != nil {
				return err
			}
		}
		for _, role := range []string{"buyer", "admin"} {
			hash, e := bcrypt.GenerateFromPassword([]byte("pottery-demo"), bcrypt.DefaultCost)
			if e != nil {
				return e
			}
			if _, e = tx.ExecContext(ctx, `INSERT INTO accounts(email,password,role)VALUES($1,$2,$3) ON CONFLICT(email) DO NOTHING`, role+"@kiln.test", string(hash), role); e != nil {
				return e
			}
		}
		return nil
	}); err != nil {
		return err
	}
	if a.Mongo == nil {
		return nil
	}
	d := kiln.Collection[Pairing](a.Mongo, "pairings")
	if e := d.Index(ctx, bson.D{{Key: "slug", Value: 1}}, true); e != nil {
		return e
	}
	for i, p := range catalog {
		if e := d.Save(ctx, bson.D{{Key: "slug", Value: p.Slug}}, Pairing{p.Slug, []string{catalog[(i+1)%6].Slug, catalog[(i+2)%6].Slug, catalog[(i+3)%6].Slug}}); e != nil {
			return e
		}
	}
	return nil
}

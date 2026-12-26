package services

import (
	"context"
	"github.com/tyharg/kiln"
	"github.com/tyharg/kiln-storefront/ent"
	"github.com/tyharg/kiln-storefront/ent/product"
	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"regexp"
)

type Catalog struct {
	DB  *ent.Client
	App *kiln.App
}
type Piece struct {
	ID          int    `json:"id"`
	Name        string `json:"name" validate:"required,max=80"`
	Slug        string `json:"slug" validate:"required,max=80"`
	Category    string `json:"category" validate:"required,max=40"`
	Description string `json:"description" validate:"required,max=900"`
	Price       int    `json:"price" validate:"min=1,max=10000000"`
	Stock       int    `json:"stock" validate:"min=0,max=10000"`
	Image       int    `json:"image" validate:"min=0,max=5"`
}

func (p *Piece) Validate() error {
	if !regexp.MustCompile(`^[a-z0-9-]+$`).MatchString(p.Slug) {
		return kiln.Fail(422, "Use lowercase letters, numbers and hyphens")
	}
	return nil
}

type Search struct {
	Q        string `query:"q" validate:"max=100"`
	Category string `query:"category"`
}

func piece(p *ent.Product, e error) (Piece, error) {
	if ent.IsNotFound(e) {
		return Piece{}, kiln.Fail(404, "Piece not found")
	}
	if ent.IsConstraintError(e) {
		return Piece{}, kiln.Fail(409, "That slug is taken")
	}
	if e != nil {
		return Piece{}, e
	}
	return Piece{p.ID, p.Name, p.Slug, p.Category, p.Description, p.Price, p.Stock, p.Image}, nil
}
func pieces(rows []*ent.Product, e error) ([]Piece, error) {
	result := []Piece{}
	for _, r := range rows {
		v, _ := piece(r, nil)
		result = append(result, v)
	}
	return result, e
}
func (s *Catalog) List(ctx context.Context, in Search) ([]Piece, error) {
	q := s.DB.Product.Query().Where(product.Active(true))
	if in.Q != "" {
		q = q.Where(product.NameContainsFold(in.Q))
	}
	if in.Category != "" {
		q = q.Where(product.Category(in.Category))
	}
	return pieces(q.Order(product.ByID()).Limit(100).All(ctx))
}
func (s *Catalog) Show(ctx context.Context, slug string) (Piece, error) {
	return piece(s.DB.Product.Query().Where(product.Active(true), product.Slug(slug)).Only(ctx))
}
func (s *Catalog) Save(ctx context.Context, id int, v Piece) (Piece, error) {
	if id == 0 {
		return piece(s.DB.Product.Create().SetName(v.Name).SetPrice(v.Price).SetSlug(v.Slug).SetStock(v.Stock).SetImage(v.Image).SetCategory(v.Category).SetDescription(v.Description).Save(ctx))
	}
	return piece(s.DB.Product.UpdateOneID(id).SetName(v.Name).SetPrice(v.Price).SetSlug(v.Slug).SetStock(v.Stock).SetImage(v.Image).SetCategory(v.Category).SetDescription(v.Description).Save(ctx))
}
func (s *Catalog) Archive(ctx context.Context, id int) error {
	return s.DB.Product.UpdateOneID(id).SetActive(false).Exec(ctx)
}

type Pairing struct {
	Slug    string   `bson:"slug"`
	Related []string `bson:"related"`
}

func (s *Catalog) Related(ctx context.Context, slug string) ([]Piece, error) {
	if s.App.Mongo == nil {
		return []Piece{}, nil
	}
	d := kiln.Collection[Pairing](s.App.Mongo, "pairings")
	rows, e := kiln.Aggregate[Pairing](ctx, d.Collection, mongo.Pipeline{bson.D{{Key: "$match", Value: bson.M{"slug": slug}}}})
	if e != nil || len(rows) == 0 {
		return []Piece{}, e
	}
	return pieces(s.DB.Product.Query().Where(product.Active(true), product.SlugIn(rows[0].Related...)).Order(product.ByID()).All(ctx))
}

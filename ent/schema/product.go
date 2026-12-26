package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
)

type Product struct{ ent.Schema }

func (Product) Fields() []ent.Field {
	return []ent.Field{
		field.String("name").NotEmpty(), field.String("slug").Unique(), field.String("category"), field.String("description"), field.Int("price").Positive(), field.Int("stock").NonNegative(), field.Int("image").Range(0, 5), field.Bool("active").Default(true),
	}
}
func (Product) Edges() []ent.Edge { return []ent.Edge{edge.To("items", Item.Type)} }
